// /api/v1/sesiones: iniciar sesión, ver quién eres y cerrar sesión.
const { db } = require('../db');
const { ApiError, creado, texto, revisar } = require('../http');
const { verificarClave } = require('../auth/claves');
const sesiones = require('../auth/sesiones');

const publicoUsuario = (u) => ({ id: u.id, nombre: u.nombre, correo: u.correo, rol: u.rol });

module.exports = function registrar(router) {
  router.post(
    '/api/v1/sesiones',
    ({ req, body }) => {
      revisar({
        correo: texto(body.correo, { nombre: 'tu correo', max: 120 }),
        clave: texto(body.clave, { nombre: 'tu contraseña', max: 200 }),
      });
      const correo = body.correo.trim();
      const ip = req.socket.remoteAddress;
      const minutos = sesiones.minutosBloqueado(correo, ip);
      if (minutos) {
        throw new ApiError(429, 'DEMASIADOS_INTENTOS', `Demasiados intentos fallidos. Vuelve a intentarlo en ${minutos} min.`);
      }
      const usuario = db.prepare('SELECT * FROM usuarios WHERE correo = ?').get(correo);
      if (!usuario || !verificarClave(body.clave, usuario.clave_hash)) {
        sesiones.registrarFallo(correo, ip);
        throw new ApiError(401, 'CREDENCIALES_INCORRECTAS', 'El correo o la contraseña no coinciden.');
      }
      if (!usuario.activo) {
        throw new ApiError(403, 'CUENTA_DESACTIVADA', 'Tu cuenta está desactivada. Pídele a quien administra que la active.');
      }
      sesiones.limpiarFallos(correo, ip);
      const { token, expira } = sesiones.crearSesion(usuario.id);
      return creado({ token, expira, usuario: publicoUsuario(usuario) });
    },
    { publica: true }
  );

  router.get('/api/v1/sesiones/actual', ({ usuario }) => ({ usuario: publicoUsuario(usuario) }));

  router.delete('/api/v1/sesiones/actual', ({ usuario }) => {
    sesiones.cerrarSesion(usuario.tokenHash);
  });
};

module.exports.publicoUsuario = publicoUsuario;
