// Cliente del generador de sitios (static-sites-generator, FastAPI).
//
// Cada página publicada se manda como documento DEV_DOC con el motor Hugo. El generador arma las
// fuentes de Hugo (front matter + Markdown) y devuelve el artefacto compilado. De ese artefacto
// Códice toma el Markdown ya procesado y lo convierte en la página final del sitio.
const config = require('../config');

const cabeceras = (extra = {}) => (config.generador.claveApi ? { ...extra, 'X-API-Key': config.generador.claveApi } : extra);

async function pedir(ruta, opciones = {}, esperaMs = config.generador.esperaMs) {
  let resp;
  try {
    resp = await fetch(`${config.generador.url}${ruta}`, { ...opciones, headers: cabeceras(opciones.headers), signal: AbortSignal.timeout(esperaMs) });
  } catch (err) {
    throw new Error(err.name === 'TimeoutError' ? `El generador no respondió en ${Math.round(esperaMs / 1000)} s.` : `No se pudo conectar con el generador (${config.generador.url}).`);
  }
  return resp;
}

async function disponible(esperaMs = 5000) {
  try {
    const r = await pedir('/health', {}, esperaMs);
    return r.ok;
  } catch {
    return false;
  }
}

// Parte el Markdown en bloques del lienzo del generador: títulos, código, imágenes y párrafos.
// Las listas, tablas y avisos viajan como párrafos con su Markdown intacto.
function aBloques(markdown) {
  const lineas = String(markdown || '').replace(/\r\n?/g, '\n').split('\n');
  const bloques = [];
  let buffer = [];
  const agregar = (tipo, contenido) => bloques.push({ block_id: `b${bloques.length + 1}`, block_type: tipo, order_index: bloques.length, content_payload: contenido });
  const vaciar = () => {
    const texto = buffer.join('\n').trim();
    buffer = [];
    if (!texto) return;
    const imagen = /^!\[([^\]]*)\]\(([^)\s]+)\)$/.exec(texto);
    if (imagen) agregar('IMAGE', { caption: imagen[1] || 'Imagen', url: imagen[2] });
    else agregar('PARAGRAPH', { text: texto });
  };

  for (let i = 0; i < lineas.length; i++) {
    const linea = lineas[i];
    const cerca = /^```\s*([\w+#.-]*)\s*$/.exec(linea);
    if (cerca) {
      vaciar();
      const codigo = [];
      for (i++; i < lineas.length && !/^```\s*$/.test(lineas[i]); i++) codigo.push(lineas[i]);
      agregar('CODE', { language: cerca[1] || '', code: codigo.join('\n') });
      continue;
    }
    const titulo = /^(#{1,4})\s+(.+?)\s*$/.exec(linea);
    if (titulo) {
      vaciar();
      agregar('HEADING', { level: titulo[1].length, text: titulo[2] });
      continue;
    }
    if (!linea.trim()) vaciar();
    else buffer.push(linea);
  }
  vaciar();
  return bloques;
}

// Saca el Markdown del artefacto compilado: viene dentro de <pre>, con el front matter de Hugo al inicio.
function extraerMarkdown(html) {
  const inicio = html.indexOf('<pre>');
  const fin = html.lastIndexOf('</pre>');
  if (inicio === -1 || fin <= inicio) throw new Error('El artefacto compilado no tiene el formato esperado.');
  const fuente = html.slice(inicio + 5, fin);
  return fuente.replace(/^\s*---\n[\s\S]*?\n---\n/, '').trim();
}

async function compilarPagina(pagina) {
  const cuerpo = {
    document_id: `codice-${pagina.id}`,
    slug: `${pagina.seccionSlug}--${pagina.slug}`,
    content_type: 'DEV_DOC',
    engine_hint: 'hugo',
    async_mode: false,
    frozen_template: {
      engine: 'hugo',
      template_id: 'codice-documentacion',
      theme: { font_family: "'IBM Plex Sans', system-ui, sans-serif", max_width: '720px' },
      layout_structure: { regions: ['header', 'sidebar', 'main', 'toc', 'footer'] },
    },
    canvas_blocks: [{ block_id: 'titulo', block_type: 'HEADING', order_index: 0, content_payload: { level: 1, text: pagina.titulo } }, ...aBloques(pagina.contenido).map((b) => ({ ...b, order_index: b.order_index + 1 }))],
    metadata_values: {
      title: pagina.titulo,
      section: pagina.seccionTitulo,
      summary: pagina.resumen,
      tags: pagina.etiquetas,
      weight: pagina.orden,
      lastmod: pagina.actualizada,
    },
  };

  const resp = await pedir('/api/v1/pages', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });
  const datos = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const detalle = typeof datos.detail === 'string' ? datos.detail : JSON.stringify(datos.detail || datos);
    throw new Error(`El generador respondió ${resp.status}: ${detalle}`);
  }

  const artefacto = await pedir(datos.output_url);
  if (!artefacto.ok) throw new Error(`No se pudo descargar el artefacto ${datos.page_id} (HTTP ${artefacto.status}).`);
  const markdown = extraerMarkdown(await artefacto.text());

  let integridad = 'SIN_VERIFICAR';
  try {
    const v = await pedir(`/api/v1/pages/${datos.page_id}/verify?auto_repair=true`, {}, 10000);
    if (v.ok) integridad = (await v.json()).status || integridad;
  } catch {
    // La verificación es informativa: no detiene el despliegue.
  }

  // El título ya lo pone la plantilla del sitio; se quita el # inicial que agregó el generador.
  const sinTitulo = markdown.replace(/^#\s+.*\n*/, '');
  return { markdown: sinTitulo, pageId: datos.page_id, buildId: datos.build_id, motor: datos.engine, sha256: datos.checksum_sha256 || '', integridad };
}

module.exports = { compilarPagina, disponible, aBloques, extraerMarkdown };
