// /api/v1/metricas: la API consulta metrics-navigation por GraphQL y responde con datos listos para el panel.
const { db } = require('../db');
const { ApiError, errores } = require('../http');
const config = require('../config');

const PERIODOS = { 7: 'DIA', 30: 'DIA', 90: 'DIA' };

const CONSULTA = `
  query Trafico($sitioSlug: String!, $desde: DateTime!, $hasta: DateTime!, $grano: Grano!) {
    trafico(sitioSlug: $sitioSlug, desde: $desde, hasta: $hasta, grano: $grano) {
      pageviews sesiones visitantesUnicosEstimados
      porRuta { clave valor }
      porReferrer { clave valor }
      serie { cubo pageviews }
    }
  }`;

function titulosPorRuta() {
  const mapa = new Map([['/', 'Portada'], ['/index.html', 'Portada']]);
  const filas = db
    .prepare('SELECT p.pub_titulo, p.pub_slug, s.slug, s.titulo AS cap FROM paginas p JOIN secciones s ON s.id = p.seccion_id WHERE p.pub_contenido IS NOT NULL')
    .all();
  for (const f of filas) mapa.set(`/${f.slug}/${f.pub_slug}.html`, f.pub_titulo);
  for (const s of db.prepare('SELECT slug, titulo FROM secciones').all()) {
    mapa.set(`/${s.slug}/`, `Capítulo: ${s.titulo}`);
    mapa.set(`/${s.slug}/index.html`, `Capítulo: ${s.titulo}`);
  }
  return mapa;
}

function desglose(filas, total, rotulo = (x) => x) {
  return (filas || [])
    .map((f) => ({ clave: f.clave, rotulo: rotulo(f.clave), visitas: f.valor, porcentaje: total ? Math.round((f.valor / total) * 1000) / 10 : 0 }))
    .sort((a, b) => b.visitas - a.visitas);
}

module.exports = function registrar(router) {
  router.get('/api/v1/metricas', async ({ query }) => {
    const dias = Number(query.get('dias') || 30);
    if (!PERIODOS[dias]) throw errores.datosInvalidos({ dias: 'Usa 7, 30 o 90 días.' });
    const hasta = new Date();
    const desde = new Date(hasta.getTime() - dias * 86_400_000);

    let resp;
    try {
      resp = await fetch(`${config.metricas.url}/v1/query`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: CONSULTA,
          variables: { sitioSlug: config.metricas.sitio, desde: desde.toISOString(), hasta: hasta.toISOString(), grano: PERIODOS[dias] },
        }),
        signal: AbortSignal.timeout(config.metricas.esperaMs),
      });
    } catch {
      throw new ApiError(502, 'METRICAS_NO_DISPONIBLES', `No se pudo conectar con el servicio de métricas (${config.metricas.url}). ¿Está encendido?`);
    }
    const datos = await resp.json().catch(() => null);
    if (!resp.ok || !datos || datos.errors?.length) {
      throw new ApiError(502, 'METRICAS_CON_ERROR', datos?.errors?.[0]?.message || `El servicio de métricas respondió HTTP ${resp.status}.`);
    }

    const t = datos.data.trafico;
    const total = t.pageviews || 0;
    const titulos = titulosPorRuta();
    return {
      dias,
      sitio: config.metricas.sitio,
      resumen: { visitas: total, sesiones: t.sesiones || 0, visitantes: t.visitantesUnicosEstimados || 0 },
      serie: (t.serie || []).map((p) => ({ dia: p.cubo, visitas: p.pageviews })),
      paginas: desglose(t.porRuta, total, (ruta) => titulos.get(ruta) || ruta),
      origenes: desglose(t.porReferrer, total, (r) => (!r || r === '(directo)' ? 'Entrada directa' : r)),
    };
  });
};
