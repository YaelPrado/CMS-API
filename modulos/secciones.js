// /api/v1/secciones: los capítulos de la documentación y el orden de sus páginas.
const { db, ahora, guardarAjuste, transaccion } = require('../db');
const { errores, creado, texto, revisar } = require('../http');
const { aSlug } = require('../../../../shared/markdown');

const aSeccion = (s) => ({
  id: s.id,
  titulo: s.titulo,
  slug: s.slug,
  descripcion: s.descripcion,
  orden: s.orden,
  paginas: s.paginas ?? 0,
  publicadas: s.publicadas ?? 0,
});

function obtener(id) {
  const s = db.prepare('SELECT * FROM secciones WHERE id = ?').get(Number(id));
  if (!s) throw errores.noEncontrado('El capítulo');
  return s;
}

function slugLibre(base, exceptoId = 0) {
  const raiz = aSlug(base);
  let slug = raiz;
  for (let n = 2; db.prepare('SELECT 1 FROM secciones WHERE slug = ? AND id != ?').get(slug, exceptoId); n++) slug = `${raiz}-${n}`;
  return slug;
}

// Cambiar capítulos afecta la navegación del sitio: se avisa en el panel que hay que desplegar.
const marcarPendiente = () => guardarAjuste('pendiente_despliegue', '1');

function validarOrden(ids, existentes) {
  if (!Array.isArray(ids) || ids.length !== existentes.length || ids.some((id) => !existentes.includes(Number(id)))) {
    throw errores.datosInvalidos({ ids: 'Envía todos los ids del grupo, cada uno una vez, en el orden nuevo.' });
  }
}

module.exports = function registrar(router) {
  router.get('/api/v1/secciones', () => {
    const filas = db
      .prepare(
        `SELECT s.*, COUNT(p.id) AS paginas, COUNT(p.pub_contenido) AS publicadas
         FROM secciones s LEFT JOIN paginas p ON p.seccion_id = s.id
         GROUP BY s.id ORDER BY s.orden, s.id`
      )
      .all();
    return { secciones: filas.map(aSeccion) };
  });

  router.post(
    '/api/v1/secciones',
    ({ body }) => {
      revisar({
        titulo: texto(body.titulo, { nombre: 'el nombre del capítulo', min: 2, max: 60 }),
        descripcion: texto(body.descripcion, { nombre: 'la descripción', max: 200, requerido: false }),
      });
      const orden = db.prepare('SELECT COALESCE(MAX(orden), 0) + 1 AS n FROM secciones').get().n;
      const id = Number(
        db.prepare('INSERT INTO secciones (titulo, slug, descripcion, orden, creada) VALUES (?, ?, ?, ?, ?)').run(
          body.titulo.trim(),
          slugLibre(body.titulo),
          (body.descripcion || '').trim(),
          orden,
          ahora()
        ).lastInsertRowid
      );
      marcarPendiente();
      return creado({ seccion: aSeccion(obtener(id)) });
    },
    { rol: 'admin' }
  );

  router.patch(
    '/api/v1/secciones/:id',
    ({ params, body }) => {
      const s = obtener(params.id);
      revisar({
        titulo: body.titulo !== undefined ? texto(body.titulo, { nombre: 'el nombre del capítulo', min: 2, max: 60 }) : null,
        descripcion: body.descripcion !== undefined ? texto(body.descripcion, { nombre: 'la descripción', max: 200, requerido: false }) : null,
        slug: body.slug !== undefined && db.prepare('SELECT 1 FROM secciones WHERE slug = ? AND id != ?').get(aSlug(body.slug), s.id)
          ? 'Ya hay otro capítulo con esa dirección.'
          : null,
      });
      db.prepare('UPDATE secciones SET titulo = ?, descripcion = ?, slug = ? WHERE id = ?').run(
        body.titulo !== undefined ? body.titulo.trim() : s.titulo,
        body.descripcion !== undefined ? String(body.descripcion).trim() : s.descripcion,
        body.slug !== undefined ? aSlug(body.slug) : s.slug,
        s.id
      );
      marcarPendiente();
      return { seccion: aSeccion(obtener(s.id)) };
    },
    { rol: 'admin' }
  );

  router.delete(
    '/api/v1/secciones/:id',
    ({ params }) => {
      const s = obtener(params.id);
      const n = db.prepare('SELECT COUNT(*) AS n FROM paginas WHERE seccion_id = ?').get(s.id).n;
      if (n) throw errores.conflicto('CAPITULO_CON_PAGINAS', `«${s.titulo}» todavía tiene ${n} página(s). Muévelas o elimínalas primero.`);
      db.prepare('DELETE FROM secciones WHERE id = ?').run(s.id);
      marcarPendiente();
    },
    { rol: 'admin' }
  );

  router.put(
    '/api/v1/secciones/orden',
    ({ body }) => {
      const existentes = db.prepare('SELECT id FROM secciones').all().map((r) => r.id);
      validarOrden(body.ids, existentes);
      transaccion(() => body.ids.forEach((id, i) => db.prepare('UPDATE secciones SET orden = ? WHERE id = ?').run(i + 1, Number(id))));
      marcarPendiente();
    },
    { rol: 'admin' }
  );

  router.put('/api/v1/secciones/:id/paginas/orden', ({ params, body }) => {
    const s = obtener(params.id);
    const existentes = db.prepare('SELECT id FROM paginas WHERE seccion_id = ?').all(s.id).map((r) => r.id);
    validarOrden(body.ids, existentes);
    transaccion(() => body.ids.forEach((id, i) => db.prepare('UPDATE paginas SET orden = ? WHERE id = ?').run(i + 1, Number(id))));
    marcarPendiente();
  });
};
