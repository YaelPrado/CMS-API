// API de Códice. Arranca con `node apps/api/src/server.js` (o con `npm start` junto a lo demás).
const http = require('node:http');
const fs = require('node:fs');
const config = require('./config');
const { db, inicializar, leerAjuste } = require('./db');
const { Router } = require('./router');
const { ApiError, leerJson, enviar } = require('./http');
const { autenticar } = require('./auth/sesiones');
const { desplegar } = require('./publicacion/desplegar');
const generador = require('./publicacion/generador');

inicializar();

const router = new Router();
for (const modulo of ['sesiones', 'usuarios', 'secciones', 'paginas', 'despliegues', 'metricas', 'resumen', 'ajustes', 'publico']) {
  require(`./modulos/${modulo}`)(router);
}
router.get('/salud', () => ({ estado: 'ok', servicio: 'codice-api', version: '1.0.0' }), { publica: true });

function cors(req, res) {
  const origen = req.headers.origin;
  const esPublica = req.url.startsWith('/api/v1/publico/') || req.url.startsWith('/salud');
  if (origen && (config.origenesPermitidos.includes(origen) || esPublica)) {
    res.setHeader('Access-Control-Allow-Origin', origen);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Max-Age', '600');
  }
}

const servidor = http.createServer(async (req, res) => {
  cors(req, res);
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  try {
    const encontrada = router.buscar(req.method, url.pathname);
    if (!encontrada) throw new ApiError(404, 'RUTA_DESCONOCIDA', `No existe la ruta ${req.method} ${url.pathname}.`);
    if (encontrada.metodoNoPermitido) throw new ApiError(405, 'METODO_NO_PERMITIDO', `La ruta ${url.pathname} no acepta ${req.method}.`);

    const { ruta, params } = encontrada;
    const ctx = { req, res, params, query: url.searchParams, body: {}, usuario: null };
    if (!ruta.opciones.publica) {
      ctx.usuario = autenticar(req);
      if (!ctx.usuario) throw new ApiError(401, 'SIN_SESION', 'Tu sesión terminó. Vuelve a entrar.');
      if (ruta.opciones.rol === 'admin' && ctx.usuario.rol !== 'admin') {
        throw new ApiError(403, 'SIN_PERMISO', 'Esta acción solo la puede hacer quien administra.');
      }
    }
    if (['POST', 'PATCH', 'PUT'].includes(req.method)) ctx.body = await leerJson(req);

    const resultado = await ruta.manejador(ctx);
    if (res.writableEnded) return;
    if (resultado === undefined) return enviar(res, 204);
    if (resultado.__respuesta) return enviar(res, resultado.status, resultado.datos);
    enviar(res, 200, resultado);
  } catch (err) {
    if (err instanceof ApiError) {
      enviar(res, err.status, { error: { codigo: err.codigo, mensaje: err.message, ...(err.campos ? { campos: err.campos } : {}) } });
      return;
    }
    console.error(`[Códice] ${req.method} ${url.pathname}:`, err);
    enviar(res, 500, { error: { codigo: 'ERROR_INTERNO', mensaje: 'Algo falló en el servidor. Revisa la consola de la API.' } });
  }
});

// Al arrancar: si el sitio no existe o hay cambios pendientes, se despliega en cuanto el generador responda.
async function desplegarAlIniciar() {
  const faltaSitio = !fs.existsSync(config.dirSitio);
  if (!faltaSitio && leerAjuste('pendiente_despliegue') !== '1') return;
  for (let intento = 0; intento < 30 && !(await generador.disponible(2000)); intento++) {
    await new Promise((r) => setTimeout(r, 2000));
  }
  const d = await desplegar({ motivo: faltaSitio ? 'Primer despliegue' : 'Cambios pendientes al iniciar', por: 'Códice' });
  console.log(`[Códice] Despliegue inicial: ${d.estado} (${d.paginas} páginas).`);
}

servidor.listen(config.puerto, () => {
  console.log(`[Códice] API lista en http://localhost:${config.puerto}`);
  desplegarAlIniciar().catch((err) => console.error('[Códice] No se pudo hacer el despliegue inicial:', err.message));
});

function cerrar() {
  servidor.close();
  db.close();
  process.exit(0);
}
process.on('SIGINT', cerrar);
process.on('SIGTERM', cerrar);
