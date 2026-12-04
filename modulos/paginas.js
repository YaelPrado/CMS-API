// /api/v1/paginas: escribir, revisar, publicar y recuperar versiones anteriores.
const { db, ahora, transaccion } = require('../db');
const { errores, creado, texto, revisar } = require('../http');
const { aSlug } = require('../../../../shared/markdown');
const { aPagina, obtenerFila, listarFilas } = require('../modelo/paginas');
const { desplegar } = require('../publicacion/desplegar');

const ESTADOS = ['borrador', 'revision', 'publicada'];
const MINUTOS_PARA_AGRUPAR = 10;

function slugLibre(seccionId, base, exceptoId = 0) {
  const raiz = aSlug(base);
  let slug = raiz;
  for (let n = 2; db.prepare('SELECT 1 FROM paginas WHERE seccion_id = ? AND slug = ? AND id != ?').get(seccionId, slug, exceptoId); n++) {
    slug = `${raiz}-${n}`;
  }
  return slug;
}

function existeSeccion(id) {
  return !!db.prepare('SELECT 1 FROM secciones WHERE id = ?').get(Number(id));
}

function normalizarEtiquetas(valor) {
  if (!Array.isArray(valor)) return null;
  const limpias = [...new Set(valor.map((e) => String(e).trim().toLowerCase()).filter(Boolean))];
  return limpias.slice(0, 8).map((e) => e.slice(0, 30));
}

// Guarda una versión. Si la última es de la misma persona y de hace menos de 10 minutos,
// la actualiza en lugar de crear otra, para que el historial no se llene con cada guardado.
function guardarVersion(paginaId, titulo, contenido, autorId, nota = '') {
  const ultima = db.prepare('SELECT * FROM versiones WHERE pagina_id = ? ORDER BY id DESC LIMIT 1').get(paginaId);
  if (ultima && ultima.titulo === titulo && ultima.contenido === contenido && (!nota || ultima.nota === nota)) return;
  const reciente = ultima && ultima.autor_id === autorId && !nota && !ultima.nota && Date.now() - Date.parse(ultima.creada) < MINUTOS_PARA_AGRUPAR * 60_000;
  if (reciente) {
    db.prepare('UPDATE versiones SET titulo = ?, contenido = ?, creada = ? WHERE id = ?').run(titulo, contenido, ahora(), ultima.id);
  } else {
    db.prepare('INSERT INTO versiones (pagina_id, titulo, contenido, nota, autor_id, creada) VALUES (?, ?, ?, ?, ?, ?)').run(
      paginaId,
      titulo,
      contenido,
      nota,
      autorId,
      ahora()
    );
  }
}

const pagina = (id) => ({ pagina: aPagina(obtenerFila(id), { completa: true }) });

module.exports = function registrar(router) {
  router.get('/api/v1/paginas', ({ query, usuario }) => {
    const condiciones = [];
    const params = [];
    const estado = query.get('estado');
    if (estado === 'sin-publicar') {
      condiciones.push('p.pub_contenido IS NOT NULL AND (p.contenido != p.pub_contenido OR p.titulo != p.pub_titulo OR p.resumen != p.pub_resumen OR p.slug != p.pub_slug OR p.etiquetas != p.pub_etiquetas)');
    } else if (estado) {
      if (!ESTADOS.includes(estado)) throw errores.datosInvalidos({ estado: 'Usa borrador, revision, publicada o sin-publicar.' });
      condiciones.push('p.estado = ?');
      params.push(estado);
    }
    const seccion = query.get('seccion');
    if (seccion) {
      condiciones.push('(s.slug = ? OR s.id = ?)');
      params.push(seccion, Number(seccion) || 0);
    }
    if (query.get('autor') === 'yo') {
      condiciones.push('p.autor_id = ?');
      params.push(usuario.id);
    }
    const q = (query.get('q') || '').trim().toLowerCase();
    if (q) {
      condiciones.push("(LOWER(p.titulo) LIKE ? OR LOWER(p.resumen) LIKE ? OR LOWER(p.etiquetas) LIKE ? OR LOWER(p.contenido) LIKE ?)");
      const patron = `%${q.replace(/[%_]/g, '')}%`;
      params.push(patron, patron, patron, patron);
    }
    const filas = listarFilas(condiciones.join(' AND ') || '1 = 1', ...params);
    return { paginas: filas.map((f) => aPagina(f)), total: filas.length };
  });

  router.post('/api/v1/paginas', ({ body, usuario }) => {
    revisar({
      seccionId: !existeSeccion(body.seccionId) ? 'Elige un capítulo.' : null,
      titulo: texto(body.titulo, { nombre: 'el título', min: 3, max: 120 }),
      resumen: texto(body.resumen, { nombre: 'el resumen', max: 200, requerido: false }),
    });
    const seccionId = Number(body.seccionId);
    const titulo = body.titulo.trim();
    const contenido = typeof body.contenido === 'string' ? body.contenido : '';
    const orden = db.prepare('SELECT COALESCE(MAX(orden), 0) + 1 AS n FROM paginas WHERE seccion_id = ?').get(seccionId).n;
    const id = transaccion(() => {
      const nuevo = Number(
        db.prepare(
          `INSERT INTO paginas (seccion_id, titulo, slug, resumen, contenido, etiquetas, orden, autor_id, editado_por, creada, actualizada)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          seccionId,
          titulo,
          slugLibre(seccionId, titulo),
          (body.resumen || '').trim(),
          contenido,
          JSON.stringify(normalizarEtiquetas(body.etiquetas) || []),
          orden,
          usuario.id,
          usuario.id,
          ahora(),
          ahora()
        ).lastInsertRowid
      );
      guardarVersion(nuevo, titulo, contenido, usuario.id, 'Primera versión');
      return nuevo;
    });
    return creado(pagina(id));
  });

  router.get('/api/v1/paginas/:id', ({ params }) => pagina(params.id));

  router.patch('/api/v1/paginas/:id', ({ params, body, usuario }) => {
    const actual = obtenerFila(params.id);
    // Si alguien más guardó desde que abriste la página, no se pisa su trabajo.
    if (body.base && body.base !== actual.actualizada) {
      throw errores.conflicto(
        'EDITADA_POR_OTRA_PERSONA',
        `${actual.editor_nombre || 'Otra persona'} guardó cambios en esta página mientras la editabas. Copia tu texto, recarga y vuelve a aplicarlo.`
      );
    }
    const cambios = {};
    const fallos = {};
    if (body.titulo !== undefined) {
      fallos.titulo = texto(body.titulo, { nombre: 'el título', min: 3, max: 120 });
      cambios.titulo = String(body.titulo).trim();
    }
    if (body.resumen !== undefined) {
      fallos.resumen = texto(body.resumen, { nombre: 'el resumen', max: 200, requerido: false });
      cambios.resumen = String(body.resumen).trim();
    }
    if (body.contenido !== undefined) {
      if (typeof body.contenido !== 'string') fallos.contenido = 'El contenido debe ser texto.';
      else if (body.contenido.length > 200_000) fallos.contenido = 'El contenido admite hasta 200 000 caracteres.';
      cambios.contenido = body.contenido;
    }
    if (body.etiquetas !== undefined) {
      const lista = normalizarEtiquetas(body.etiquetas);
      if (!lista) fallos.etiquetas = 'Las etiquetas deben ser una lista.';
      cambios.etiquetas = JSON.stringify(lista || []);
    }
    let seccionId = actual.seccion_id;
    if (body.seccionId !== undefined && Number(body.seccionId) !== actual.seccion_id) {
      if (!existeSeccion(body.seccionId)) fallos.seccionId = 'Ese capítulo no existe.';
      else {
        seccionId = Number(body.seccionId);
        cambios.seccion_id = seccionId;
        cambios.orden = db.prepare('SELECT COALESCE(MAX(orden), 0) + 1 AS n FROM paginas WHERE seccion_id = ?').get(seccionId).n;
      }
    }
    if (body.slug !== undefined) {
      const slug = aSlug(body.slug);
      if (!String(body.slug).trim()) fallos.slug = 'Escribe la dirección de la página.';
      else if (db.prepare('SELECT 1 FROM paginas WHERE seccion_id = ? AND slug = ? AND id != ?').get(seccionId, slug, actual.id)) {
        fallos.slug = 'Ya hay otra página con esa dirección en el capítulo.';
      }
      cambios.slug = slug;
    } else if (cambios.seccion_id) {
      cambios.slug = slugLibre(seccionId, actual.slug, actual.id);
    }
    revisar(fallos);

    const campos = Object.keys(cambios);
    if (!campos.length) return pagina(actual.id);
    transaccion(() => {
      db.prepare(`UPDATE paginas SET ${campos.map((c) => `${c} = ?`).join(', ')}, editado_por = ?, actualizada = ? WHERE id = ?`).run(
        ...campos.map((c) => cambios[c]),
        usuario.id,
        ahora(),
        actual.id
      );
      if (cambios.titulo !== undefined || cambios.contenido !== undefined) {
        guardarVersion(actual.id, cambios.titulo ?? actual.titulo, cambios.contenido ?? actual.contenido, usuario.id);
      }
    });
    return pagina(actual.id);
  });

  router.delete(
    '/api/v1/paginas/:id',
    async ({ params, usuario }) => {
      const actual = obtenerFila(params.id);
      db.prepare('DELETE FROM paginas WHERE id = ?').run(actual.id);
      if (actual.pub_contenido != null) await desplegar({ motivo: `Se eliminó «${actual.titulo}»`, por: usuario.nombre });
    },
    { rol: 'admin' }
  );

  router.post('/api/v1/paginas/:id/revision', ({ params, body, usuario }) => {
    const actual = obtenerFila(params.id);
    if (!actual.contenido.trim()) throw errores.datosInvalidos({ contenido: 'Escribe algo antes de enviarla a revisión.' });
    db.prepare("UPDATE paginas SET estado = 'revision', nota_revision = ?, editado_por = ?, actualizada = ? WHERE id = ?").run(
      String(body.nota || '').trim().slice(0, 500),
      usuario.id,
      ahora(),
      actual.id
    );
    guardarVersion(actual.id, actual.titulo, actual.contenido, usuario.id, 'Enviada a revisión');
    return pagina(actual.id);
  });

  router.post(
    '/api/v1/paginas/:id/devolver',
    ({ params, body, usuario }) => {
      const actual = obtenerFila(params.id);
      revisar({ nota: texto(body.nota, { nombre: 'qué hay que cambiar', max: 500 }) });
      const estado = actual.pub_contenido != null ? 'publicada' : 'borrador';
      db.prepare('UPDATE paginas SET estado = ?, nota_revision = ?, editado_por = ?, actualizada = ? WHERE id = ?').run(
        estado,
        body.nota.trim(),
        usuario.id,
        ahora(),
        actual.id
      );
      return pagina(actual.id);
    },
    { rol: 'admin' }
  );

  router.post(
    '/api/v1/paginas/:id/publicar',
    async ({ params, usuario }) => {
      const actual = obtenerFila(params.id);
      if (!actual.contenido.trim()) throw errores.datosInvalidos({ contenido: 'Una página vacía no se puede publicar.' });
      const momento = ahora();
      db.prepare(
        `UPDATE paginas SET estado = 'publicada', nota_revision = '', pub_titulo = titulo, pub_slug = slug, pub_resumen = resumen,
           pub_contenido = contenido, pub_etiquetas = etiquetas, publicada_en = COALESCE(publicada_en, ?), pub_actualizada = ?
         WHERE id = ?`
      ).run(momento, momento, actual.id);
      guardarVersion(actual.id, actual.titulo, actual.contenido, usuario.id, 'Publicada');
      const despliegue = await desplegar({ motivo: `Se publicó «${actual.titulo}»`, por: usuario.nombre });
      return { ...pagina(actual.id), despliegue };
    },
    { rol: 'admin' }
  );

  router.post(
    '/api/v1/paginas/:id/despublicar',
    async ({ params, usuario }) => {
      const actual = obtenerFila(params.id);
      db.prepare(
        `UPDATE paginas SET estado = 'borrador', pub_titulo = NULL, pub_slug = NULL, pub_resumen = NULL, pub_contenido = NULL,
           pub_etiquetas = NULL, pub_actualizada = NULL WHERE id = ?`
      ).run(actual.id);
      const despliegue = await desplegar({ motivo: `Se retiró «${actual.titulo}» del sitio`, por: usuario.nombre });
      return { ...pagina(actual.id), despliegue };
    },
    { rol: 'admin' }
  );

  router.get('/api/v1/paginas/:id/versiones', ({ params }) => {
    const actual = obtenerFila(params.id);
    const filas = db
      .prepare(
        `SELECT v.id, v.titulo, v.nota, v.creada, LENGTH(v.contenido) AS caracteres, u.nombre AS autor
         FROM versiones v LEFT JOIN usuarios u ON u.id = v.autor_id
         WHERE v.pagina_id = ? ORDER BY v.id DESC LIMIT 50`
      )
      .all(actual.id);
    return {
      versiones: filas.map((v) => ({ id: v.id, titulo: v.titulo, nota: v.nota, creada: v.creada, caracteres: v.caracteres, autor: v.autor })),
    };
  });

  router.get('/api/v1/paginas/:id/versiones/:version', ({ params }) => {
    const v = db
      .prepare('SELECT v.*, u.nombre AS autor FROM versiones v LEFT JOIN usuarios u ON u.id = v.autor_id WHERE v.id = ? AND v.pagina_id = ?')
      .get(Number(params.version), Number(params.id));
    if (!v) throw errores.noEncontrado('La versión');
    return { version: { id: v.id, titulo: v.titulo, contenido: v.contenido, nota: v.nota, creada: v.creada, autor: v.autor } };
  });

  router.post('/api/v1/paginas/:id/versiones/:version/restaurar', ({ params, usuario }) => {
    const actual = obtenerFila(params.id);
    const v = db.prepare('SELECT * FROM versiones WHERE id = ? AND pagina_id = ?').get(Number(params.version), actual.id);
    if (!v) throw errores.noEncontrado('La versión');
    transaccion(() => {
      db.prepare('UPDATE paginas SET titulo = ?, contenido = ?, editado_por = ?, actualizada = ? WHERE id = ?').run(
        v.titulo,
        v.contenido,
        usuario.id,
        ahora(),
        actual.id
      );
      const fecha = new Date(v.creada).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Mexico_City' });
      guardarVersion(actual.id, v.titulo, v.contenido, usuario.id, `Restaurada desde la versión del ${fecha}`);
    });
    return pagina(actual.id);
  });
};
