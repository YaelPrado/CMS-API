// Lectura de páginas y su forma en JSON. Lo usan los módulos de páginas, resumen y público.
const { db } = require('../db');
const { errores } = require('../http');
const { minutosDeLectura, textoPlano } = require('../../../../shared/markdown');

const CONSULTA_BASE = `
  SELECT p.*, s.titulo AS seccion_titulo, s.slug AS seccion_slug, s.orden AS seccion_orden,
         a.nombre AS autor_nombre, e.nombre AS editor_nombre
  FROM paginas p
  JOIN secciones s ON s.id = p.seccion_id
  LEFT JOIN usuarios a ON a.id = p.autor_id
  LEFT JOIN usuarios e ON e.id = p.editado_por`;

const DIAS_DESACTUALIZADA = 120;

const etiquetas = (json) => {
  try {
    const v = JSON.parse(json || '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};

function cambiosSinPublicar(f) {
  if (f.pub_contenido == null) return false;
  return (
    f.titulo !== f.pub_titulo ||
    f.slug !== f.pub_slug ||
    f.resumen !== f.pub_resumen ||
    f.contenido !== f.pub_contenido ||
    f.etiquetas !== f.pub_etiquetas
  );
}

// completa = incluye el Markdown; si no, solo un extracto (para listas).
function aPagina(f, { completa = false } = {}) {
  const publicada = f.pub_contenido != null;
  const dias = publicada ? Math.floor((Date.now() - Date.parse(f.pub_actualizada)) / 86_400_000) : null;
  return {
    id: f.id,
    seccion: { id: f.seccion_id, titulo: f.seccion_titulo, slug: f.seccion_slug, orden: f.seccion_orden },
    titulo: f.titulo,
    slug: f.slug,
    resumen: f.resumen,
    etiquetas: etiquetas(f.etiquetas),
    estado: f.estado,
    orden: f.orden,
    notaRevision: f.nota_revision || '',
    autor: f.autor_id ? { id: f.autor_id, nombre: f.autor_nombre } : null,
    editadoPor: f.editado_por ? { id: f.editado_por, nombre: f.editor_nombre } : null,
    creada: f.creada,
    actualizada: f.actualizada,
    publicada,
    publicadaEn: f.publicada_en,
    ultimaPublicacion: f.pub_actualizada,
    urlPublica: publicada ? `/${f.seccion_slug}/${f.pub_slug}.html` : null,
    cambiosSinPublicar: cambiosSinPublicar(f),
    desactualizada: publicada && dias > DIAS_DESACTUALIZADA,
    minutosLectura: minutosDeLectura(f.contenido),
    ...(completa ? { contenido: f.contenido } : { extracto: textoPlano(f.contenido).slice(0, 160) }),
  };
}

function obtenerFila(id) {
  const f = db.prepare(`${CONSULTA_BASE} WHERE p.id = ?`).get(Number(id));
  if (!f) throw errores.noEncontrado('La página');
  return f;
}

function listarFilas(where = '1 = 1', ...params) {
  return db.prepare(`${CONSULTA_BASE} WHERE ${where} ORDER BY s.orden, p.orden, p.id`).all(...params);
}

module.exports = { aPagina, obtenerFila, listarFilas, cambiosSinPublicar, DIAS_DESACTUALIZADA, CONSULTA_BASE };
