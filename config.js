// Toda la configuración sale de variables de entorno, con valores pensados para desarrollo local.
const path = require('node:path');

const RAIZ = path.resolve(__dirname, '..', '..', '..');
const num = (valor, porDefecto) => (Number.isFinite(Number(valor)) && valor !== '' && valor != null ? Number(valor) : porDefecto);

const puertoPanel = num(process.env.CODICE_PANEL_PUERTO, 5200);
const puertoSitio = num(process.env.CODICE_SITIO_PUERTO, 5300);

module.exports = {
  raiz: RAIZ,
  puerto: num(process.env.CODICE_API_PUERTO, 5100),
  dirDatos: process.env.CODICE_DATOS || path.join(RAIZ, 'data'),
  dirSitio: process.env.CODICE_SITIO_DIR || path.join(RAIZ, 'data', 'sitio'),
  dirRecursosSitio: path.join(RAIZ, 'apps', 'sitio', 'recursos'),
  urlSitio: process.env.CODICE_SITIO_URL || `http://localhost:${puertoSitio}`,
  origenesPermitidos: (process.env.CODICE_ORIGENES || `http://localhost:${puertoPanel},http://127.0.0.1:${puertoPanel}`)
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),

  sesionHoras: num(process.env.CODICE_SESION_HORAS, 8),

  generador: {
    url: process.env.GENERADOR_URL || 'http://localhost:8001',
    claveApi: process.env.GENERADOR_API_KEY || '',
    esperaMs: num(process.env.GENERADOR_ESPERA_MS, 60000),
  },

  metricas: {
    url: process.env.METRICAS_URL || 'http://localhost:8000',
    sitio: process.env.METRICAS_SITIO || 'codice-docs',
    clavePublica: process.env.METRICAS_CLAVE_PUBLICA || 'pk_live_codice_000000000000000000000000000000',
    esperaMs: num(process.env.METRICAS_ESPERA_MS, 15000),
  },
};
