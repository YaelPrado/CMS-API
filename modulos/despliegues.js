// /api/v1/despliegues: historial, bitácora y despliegue manual. /api/v1/servicios: estado del generador y de métricas.
const { db, leerAjuste } = require('../db');
const { errores, creado } = require('../http');
const config = require('../config');
const { desplegar, aDespliegue } = require('../publicacion/desplegar');
const generador = require('../publicacion/generador');

async function metricasDisponibles() {
  try {
    const r = await fetch(`${config.metricas.url}/v1/query`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: '{ __typename }' }),
      signal: AbortSignal.timeout(4000),
    });
    return r.ok;
  } catch {
    return false;
  }
}

module.exports = function registrar(router) {
  router.get('/api/v1/despliegues', () => {
    const filas = db.prepare('SELECT * FROM despliegues ORDER BY id DESC LIMIT 30').all();
    return { despliegues: filas.map(aDespliegue), pendiente: leerAjuste('pendiente_despliegue') === '1', urlSitio: config.urlSitio };
  });

  router.get('/api/v1/despliegues/:id', ({ params }) => {
    const d = db.prepare('SELECT * FROM despliegues WHERE id = ?').get(Number(params.id));
    if (!d) throw errores.noEncontrado('El despliegue');
    return { despliegue: { ...aDespliegue(d), bitacora: d.bitacora } };
  });

  router.post('/api/v1/despliegues', async ({ usuario }) => creado({ despliegue: await desplegar({ motivo: 'Despliegue manual', por: usuario.nombre }) }), {
    rol: 'admin',
  });

  router.get('/api/v1/servicios', async () => {
    const [gen, met] = await Promise.all([generador.disponible(4000), metricasDisponibles()]);
    return {
      generador: { url: config.generador.url, disponible: gen },
      metricas: { url: config.metricas.url, disponible: met },
      sitio: { url: config.urlSitio },
    };
  });
};
