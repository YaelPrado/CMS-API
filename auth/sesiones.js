// Sesiones guardadas en la base: el token viaja al panel y aquí solo se guarda su huella (SHA-256).
// Así cerrar sesión o desactivar a alguien corta su acceso al momento.
const crypto = require('node:crypto');
const { db, ahora } = require('../db');
const config = require('../config');

const huella = (token) => crypto.createHash('sha256').update(token).digest('hex');

function crearSesion(usuarioId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const expira = new Date(Date.now() + config.sesionHoras * 3600_000).toISOString();
  db.prepare('INSERT INTO sesiones (token_hash, usuario_id, creada, expira) VALUES (?, ?, ?, ?)').run(huella(token), usuarioId, ahora(), expira);
  db.prepare('UPDATE usuarios SET ultimo_acceso = ? WHERE id = ?').run(ahora(), usuarioId);
  db.prepare('DELETE FROM sesiones WHERE expira < ?').run(ahora());
  return { token, expira };
}

function tokenDe(req) {
  const m = /^Bearer\s+(.+)$/i.exec(req.headers.authorization || '');
  return m ? m[1].trim() : null;
}

function autenticar(req) {
  const token = tokenDe(req);
  if (!token) return null;
  const fila = db
    .prepare(
      `SELECT u.id, u.nombre, u.correo, u.rol FROM sesiones s
       JOIN usuarios u ON u.id = s.usuario_id
       WHERE s.token_hash = ? AND s.expira > ? AND u.activo = 1`
    )
    .get(huella(token), ahora());
  return fila ? { ...fila, tokenHash: huella(token) } : null;
}

function cerrarSesion(tokenHash) {
  db.prepare('DELETE FROM sesiones WHERE token_hash = ?').run(tokenHash);
}

function cerrarSesionesDe(usuarioId, exceptoHash = '') {
  db.prepare('DELETE FROM sesiones WHERE usuario_id = ? AND token_hash != ?').run(usuarioId, exceptoHash);
}

// Límite de intentos: 5 fallos en 10 minutos por correo + IP.
const intentos = new Map();
const VENTANA_MS = 10 * 60_000;
const MAX_FALLOS = 5;

function claveIntento(correo, ip) {
  return `${String(correo || '').toLowerCase()}|${ip || ''}`;
}

function minutosBloqueado(correo, ip) {
  const r = intentos.get(claveIntento(correo, ip));
  if (!r || Date.now() - r.desde > VENTANA_MS) return 0;
  return r.fallos >= MAX_FALLOS ? Math.ceil((VENTANA_MS - (Date.now() - r.desde)) / 60_000) : 0;
}

function registrarFallo(correo, ip) {
  const k = claveIntento(correo, ip);
  const r = intentos.get(k);
  if (!r || Date.now() - r.desde > VENTANA_MS) intentos.set(k, { fallos: 1, desde: Date.now() });
  else r.fallos++;
}

function limpiarFallos(correo, ip) {
  intentos.delete(claveIntento(correo, ip));
}

module.exports = { crearSesion, autenticar, cerrarSesion, cerrarSesionesDe, minutosBloqueado, registrarFallo, limpiarFallos };
