// /api/v1/publico: el contenido publicado, sin sesión. Sirve para que otra app (móvil, otro sitio)
// lea la documentación directamente de la API.
const { db } = require('../db');
const { errores } = require('../http');
const Markdown = require('../../../../shared/markdown');

const lista = (json) => {
  try {
    return JSON.parse(json || '[]');
  } catch {
    return [];
  }
};

module.exports = function registrar(router) {
  router.get(
    '/api/v1/publico/capitulos',
    () => {
      const filas = db
        .prepare(
          `SELECT s.id AS sid, s.titulo AS stitulo, s.slug AS sslug, s.descripcion, p.pub_titulo, p.pub_slug, p.pub_resumen, p.pub_actualizada
           FROM secciones s JOIN paginas p ON p.seccion_id = s.id AND p.pub_contenido IS NOT NULL
           ORDER BY s.orden, s.id, p.orden, p.id`
        )
        .all();
      const capitulos = [];
      for (const f of filas) {
        let c = capitulos[capitulos.length - 1];
        if (!c || c.slug !== f.sslug) {
          c = { titulo: f.stitulo, slug: f.sslug, descripcion: f.descripcion, paginas: [] };
          capitulos.push(c);
        }
        c.paginas.push({ titulo: f.pub_titulo, slug: f.pub_slug, resumen: f.pub_resumen, actualizada: f.pub_actualizada });
      }
      return { capitulos };
    },
    { publica: true }
  );

  router.get(
    '/api/v1/publico/capitulos/:capitulo/paginas/:pagina',
    ({ params, query }) => {
      const f = db
        .prepare(
          `SELECT p.*, s.titulo AS stitulo FROM paginas p JOIN secciones s ON s.id = p.seccion_id
           WHERE s.slug = ? AND p.pub_slug = ? AND p.pub_contenido IS NOT NULL`
        )
        .get(params.capitulo, params.pagina);
      if (!f) throw errores.noEncontrado('La página publicada');
      const formato = query.get('formato') === 'html' ? 'html' : 'markdown';
      const conversion = formato === 'html' ? Markdown.convertir(f.pub_contenido) : null;
      return {
        pagina: {
          capitulo: f.stitulo,
          titulo: f.pub_titulo,
          slug: f.pub_slug,
          resumen: f.pub_resumen,
          etiquetas: lista(f.pub_etiquetas),
          actualizada: f.pub_actualizada,
          minutosLectura: Markdown.minutosDeLectura(f.pub_contenido),
          ...(conversion ? { html: conversion.html, indice: conversion.indice } : { markdown: f.pub_contenido }),
        },
      };
    },
    { publica: true }
  );
};
