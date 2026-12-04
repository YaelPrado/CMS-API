// /api/v1/usuarios (solo admin) y /api/v1/cuenta (cada quien la suya).
const { db, ahora } = require('../db');
const { errores, creado, texto, revisar } = require('../http');
const { cifrarClave, verificarClave, claveAleatoria } = require('../auth/claves');
const { cerrarSesionesDe } = require('../auth/sesiones');

const ROLES = ['admin', 'editor'];
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const aUsuario = (u) => ({
  id: u.id,
  nombre: u.nombre,
  correo: u.correo,
  rol: u.rol,
  activo: !!u.activo,
  creado: u.creado,
  ultimoAcceso: u.ultimo_acceso,
  paginas: u.paginas ?? undefined,
});

function obtener(id) {
  const u = db.prepare('SELECT * FROM usuarios WHERE id = ?').get(Number(id));
  if (!u) throw errores.noEncontrado('La persona');
  return u;
}

function adminsActivos() {
  return db.prepare("SELECT COUNT(*) AS n FROM usuarios WHERE rol = 'admin' AND activo = 1").get().n;
}

module.exports = function registrar(router) {
  router.get(
    '/api/v1/usuarios',
    () => {
      const filas = db
        .prepare(
          `SELECT u.*, (SELECT COUNT(*) FROM paginas p WHERE p.autor_id = u.id) AS paginas
           FROM usuarios u ORDER BY u.activo DESC, u.rol, u.nombre`
        )
        .all();
      return { usuarios: filas.map(aUsuario) };
    },
    { rol: 'admin' }
  );

  router.post(
    '/api/v1/usuarios',
    ({ body }) => {
      const correo = String(body.correo || '').trim();
      revisar({
        nombre: texto(body.nombre, { nombre: 'el nombre', min: 2, max: 80 }),
        correo: !CORREO.test(correo) ? 'Escribe un correo válido.' : null,
        rol: !ROLES.includes(body.rol) ? 'Elige un rol: admin o editor.' : null,
        clave: body.clave && String(body.clave).length < 10 ? 'La contraseña debe tener al menos 10 caracteres.' : null,
      });
      if (db.prepare('SELECT 1 FROM usuarios WHERE correo = ?').get(correo)) {
        throw errores.datosInvalidos({ correo: 'Ya hay una cuenta con ese correo.' });
      }
      const claveTemporal = body.clave ? null : claveAleatoria();
      const id = Number(
        db.prepare('INSERT INTO usuarios (nombre, correo, rol, clave_hash, creado) VALUES (?, ?, ?, ?, ?)').run(
          body.nombre.trim(),
          correo,
          body.rol,
          cifrarClave(body.clave || claveTemporal),
          ahora()
        ).lastInsertRowid
      );
      return creado({ usuario: aUsuario(obtener(id)), claveTemporal });
    },
    { rol: 'admin' }
  );

  router.patch(
    '/api/v1/usuarios/:id',
    ({ params, body, usuario: yo }) => {
      const u = obtener(params.id);
      const cambios = {};
      if (body.nombre !== undefined) {
        revisar({ nombre: texto(body.nombre, { nombre: 'el nombre', min: 2, max: 80 }) });
        cambios.nombre = body.nombre.trim();
      }
      if (body.rol !== undefined) {
        revisar({ rol: !ROLES.includes(body.rol) ? 'Elige un rol: admin o editor.' : null });
        cambios.rol = body.rol;
      }
      if (body.activo !== undefined) cambios.activo = body.activo ? 1 : 0;

      const pierdeAdmin = u.rol === 'admin' && u.activo && (cambios.rol === 'editor' || cambios.activo === 0);
      if (pierdeAdmin && u.id === yo.id) {
        throw errores.conflicto('NO_A_TI_MISMO', 'No puedes quitarte el rol de admin ni desactivar tu propia cuenta.');
      }
      if (pierdeAdmin && adminsActivos() <= 1) {
        throw errores.conflicto('ULTIMO_ADMIN', 'Debe quedar al menos una persona con rol de admin.');
      }
      const campos = Object.keys(cambios);
      if (campos.length) {
        db.prepare(`UPDATE usuarios SET ${campos.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`).run(...campos.map((c) => cambios[c]), u.id);
      }
      if (cambios.activo === 0) cerrarSesionesDe(u.id);
      return { usuario: aUsuario(obtener(u.id)) };
    },
    { rol: 'admin' }
  );

  router.post(
    '/api/v1/usuarios/:id/clave-temporal',
    ({ params }) => {
      const u = obtener(params.id);
      const claveTemporal = claveAleatoria();
      db.prepare('UPDATE usuarios SET clave_hash = ? WHERE id = ?').run(cifrarClave(claveTemporal), u.id);
      cerrarSesionesDe(u.id);
      return { claveTemporal };
    },
    { rol: 'admin' }
  );

  // Mi cuenta: cambiar nombre o contraseña.
  router.patch('/api/v1/cuenta', ({ body, usuario: yo }) => {
    const actual = obtener(yo.id);
    if (body.nombre !== undefined) {
      revisar({ nombre: texto(body.nombre, { nombre: 'tu nombre', min: 2, max: 80 }) });
      db.prepare('UPDATE usuarios SET nombre = ? WHERE id = ?').run(body.nombre.trim(), yo.id);
    }
    if (body.claveNueva !== undefined) {
      revisar({
        claveActual: !verificarClave(body.claveActual || '', actual.clave_hash) ? 'La contraseña actual no es correcta.' : null,
        claveNueva: String(body.claveNueva).length < 10 ? 'La contraseña nueva debe tener al menos 10 caracteres.' : null,
      });
      db.prepare('UPDATE usuarios SET clave_hash = ? WHERE id = ?').run(cifrarClave(body.claveNueva), yo.id);
      cerrarSesionesDe(yo.id, yo.tokenHash);
    }
    const u = obtener(yo.id);
    return { usuario: { id: u.id, nombre: u.nombre, correo: u.correo, rol: u.rol } };
  });
};
