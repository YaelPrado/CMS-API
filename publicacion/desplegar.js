// Despliegue: arma el sitio completo a partir de las copias publicadas de las páginas.
//
// 1. Manda cada página al generador (DEV_DOC + Hugo) y recibe el Markdown compilado.
// 2. Lo convierte en HTML con la plantilla del sitio (navegación, índice, anterior/siguiente).
// 3. Escribe todo en una carpeta temporal y la cambia por la del sitio de una sola vez.
// Si una página falla, se conserva su versión anterior y el error queda en la bitácora.
const fs = require('node:fs');
const path = require('node:path');
const config = require('../config');
const { db, ahora, leerAjuste, guardarAjuste } = require('../db');
const generador = require('./generador');
const plantilla = require('./plantilla');
const Markdown = require('../../../../shared/markdown');

let cola = Promise.resolve();

// Los despliegues van en fila: si llega uno mientras otro corre, espera su turno.
function desplegar({ motivo, por }) {
  const tarea = cola.then(() => ejecutar({ motivo, por }));
  cola = tarea.catch(() => {});
  return tarea;
}

const aDespliegue = (d) => ({
  id: d.id,
  estado: d.estado,
  motivo: d.motivo,
  paginas: d.paginas,
  fallidas: d.fallidas,
  iniciadoPor: d.iniciado_por,
  inicio: d.inicio,
  fin: d.fin,
  duracionMs: d.fin ? Date.parse(d.fin) - Date.parse(d.inicio) : null,
});

function ajustesSitio() {
  return {
    nombre_sitio: leerAjuste('nombre_sitio', 'Documentación'),
    descripcion: leerAjuste('descripcion', ''),
    pie: leerAjuste('pie', ''),
  };
}

const lista = (json) => {
  try {
    return JSON.parse(json || '[]');
  } catch {
    return [];
  }
};

function escribir(archivo, contenido) {
  fs.mkdirSync(path.dirname(archivo), { recursive: true });
  fs.writeFileSync(archivo, contenido, 'utf8');
}

function reemplazarCarpeta(nueva, destino) {
  const anterior = `${destino}.anterior`;
  fs.rmSync(anterior, { recursive: true, force: true });
  try {
    if (fs.existsSync(destino)) fs.renameSync(destino, anterior);
    fs.renameSync(nueva, destino);
    fs.rmSync(anterior, { recursive: true, force: true });
  } catch {
    // En Windows una carpeta abierta no siempre se puede renombrar: se copia encima.
    if (fs.existsSync(anterior) && !fs.existsSync(destino)) fs.renameSync(anterior, destino);
    fs.mkdirSync(destino, { recursive: true });
    for (const nombre of fs.readdirSync(destino)) fs.rmSync(path.join(destino, nombre), { recursive: true, force: true });
    fs.cpSync(nueva, destino, { recursive: true });
    fs.rmSync(nueva, { recursive: true, force: true });
  }
}

async function ejecutar({ motivo, por }) {
  const id = Number(
    db.prepare("INSERT INTO despliegues (estado, motivo, iniciado_por, inicio) VALUES ('en_curso', ?, ?, ?)").run(motivo, por, ahora()).lastInsertRowid
  );
  const bitacora = [];
  const anotar = (msg) => bitacora.push(`[${new Date().toISOString().slice(11, 19)}] ${msg}`);
  let estado = 'exito';
  let compiladasN = 0;
  let fallidas = 0;

  try {
    anotar(`Motivo: ${motivo}. Lo inició ${por}.`);
    const filas = db
      .prepare(
        `SELECT p.*, s.titulo AS s_titulo, s.slug AS s_slug, s.descripcion AS s_descripcion
         FROM paginas p JOIN secciones s ON s.id = p.seccion_id
         WHERE p.pub_contenido IS NOT NULL
         ORDER BY s.orden, s.id, p.orden, p.id`
      )
      .all();
    anotar(`${filas.length} página(s) publicada(s) para compilar.`);
    if (filas.length && !(await generador.disponible(8000))) {
      anotar(`Aviso: el generador (${config.generador.url}) no responde a /health. Se intentará de todos modos.`);
    }

    const temporal = path.join(path.dirname(config.dirSitio), `.sitio-en-construccion-${id}`);
    fs.rmSync(temporal, { recursive: true, force: true });
    fs.mkdirSync(temporal, { recursive: true });

    // 1. Compilar cada página con el generador.
    const resultado = new Map();
    for (const f of filas) {
      const datos = {
        id: f.id,
        titulo: f.pub_titulo,
        slug: f.pub_slug,
        resumen: f.pub_resumen,
        contenido: f.pub_contenido,
        etiquetas: lista(f.pub_etiquetas),
        orden: f.orden,
        actualizada: f.pub_actualizada,
        seccionSlug: f.s_slug,
        seccionTitulo: f.s_titulo,
      };
      const ruta = `${f.s_slug}/${f.pub_slug}`;
      try {
        const r = await generador.compilarPagina(datos);
        resultado.set(f.id, { datos, markdown: r.markdown });
        compiladasN++;
        anotar(`OK     ${ruta} · page_id=${r.pageId} · motor=${r.motor} · sha256=${r.sha256.slice(0, 12)}… · integridad=${r.integridad}`);
      } catch (err) {
        fallidas++;
        anotar(`ERROR  ${ruta} · ${err.message}`);
        const previo = path.join(config.dirSitio, f.s_slug, `${f.pub_slug}.html`);
        if (fs.existsSync(previo)) {
          resultado.set(f.id, { datos, previo });
          anotar('       Se conserva la versión anterior de esta página.');
        } else {
          anotar('       No había versión anterior: no aparecerá en el sitio hasta el próximo despliegue.');
        }
      }
    }

    // 2. Armar capítulos y numeración (1, 1.1, 1.2…) con las páginas que sí entran al sitio.
    const capitulos = [];
    const porSlug = new Map();
    const planas = [];
    for (const f of filas) {
      const r = resultado.get(f.id);
      if (!r) continue;
      let cap = porSlug.get(f.s_slug);
      if (!cap) {
        cap = { numero: capitulos.length + 1, titulo: f.s_titulo, slug: f.s_slug, descripcion: f.s_descripcion, url: `/${f.s_slug}/`, paginas: [] };
        capitulos.push(cap);
        porSlug.set(f.s_slug, cap);
      }
      const p = {
        id: f.id,
        titulo: r.datos.titulo,
        resumen: r.datos.resumen,
        etiquetas: r.datos.etiquetas,
        fecha: r.datos.actualizada,
        minutos: Markdown.minutosDeLectura(r.datos.contenido),
        numero: `${cap.numero}.${cap.paginas.length + 1}`,
        url: `/${f.s_slug}/${f.pub_slug}.html`,
        archivo: path.join(f.s_slug, `${f.pub_slug}.html`),
        capitulo: cap,
        ...r,
      };
      cap.paginas.push(p);
      planas.push(p);
    }

    // 3. Escribir el sitio.
    const ajustes = ajustesSitio();
    planas.forEach((p, i) => {
      const destino = path.join(temporal, p.archivo);
      if (p.previo) {
        fs.mkdirSync(path.dirname(destino), { recursive: true });
        fs.copyFileSync(p.previo, destino);
        return;
      }
      const { html, indice } = Markdown.convertir(p.markdown);
      escribir(destino, plantilla.pagina({ ajustes, capitulos, pagina: p, html, indice, anterior: planas[i - 1], siguiente: planas[i + 1] }));
    });
    for (const cap of capitulos) escribir(path.join(temporal, cap.slug, 'index.html'), plantilla.capitulo({ ajustes, capitulos, capitulo: cap }));

    const recientes = [...planas]
      .sort((a, b) => Date.parse(b.fecha) - Date.parse(a.fecha))
      .slice(0, 5)
      .map((p) => ({ titulo: p.titulo, url: p.url, capitulo: p.capitulo.titulo, fecha: p.fecha }));
    escribir(path.join(temporal, 'index.html'), plantilla.portada({ ajustes, capitulos, recientes }));
    escribir(path.join(temporal, '404.html'), plantilla.noEncontrado({ ajustes, capitulos }));
    escribir(
      path.join(temporal, 'buscar.json'),
      JSON.stringify(
        planas.map((p) => ({
          titulo: p.titulo,
          numero: p.numero,
          capitulo: p.capitulo.titulo,
          url: p.url,
          resumen: p.resumen,
          etiquetas: p.etiquetas,
          texto: Markdown.textoPlano(p.datos.contenido).slice(0, 4000),
        }))
      )
    );
    fs.cpSync(config.dirRecursosSitio, path.join(temporal, 'recursos'), { recursive: true });

    reemplazarCarpeta(temporal, config.dirSitio);
    anotar(`Sitio escrito en ${config.dirSitio}: ${planas.length} página(s), ${capitulos.length} capítulo(s).`);

    if (filas.length && compiladasN === 0) estado = 'fallo';
    else if (fallidas) estado = 'parcial';
    if (estado !== 'fallo') guardarAjuste('pendiente_despliegue', '0');
  } catch (err) {
    estado = 'fallo';
    anotar(`ERROR  El despliegue se detuvo: ${err.message}`);
    console.error('[Códice] Despliegue fallido:', err);
  }

  anotar(estado === 'exito' ? 'Listo.' : estado === 'parcial' ? `Terminó con ${fallidas} página(s) con error.` : 'El sitio anterior sigue en línea.');
  db.prepare('UPDATE despliegues SET estado = ?, paginas = ?, fallidas = ?, bitacora = ?, fin = ? WHERE id = ?').run(
    estado,
    compiladasN,
    fallidas,
    bitacora.join('\n'),
    ahora(),
    id
  );
  return aDespliegue(db.prepare('SELECT * FROM despliegues WHERE id = ?').get(id));
}

module.exports = { desplegar, aDespliegue };
