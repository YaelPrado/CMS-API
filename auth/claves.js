// Contraseñas con scrypt y sal aleatoria. Formato guardado: scrypt$<sal>$<hash>
const crypto = require('node:crypto');

function cifrarClave(clave) {
  const sal = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(clave), sal, 64).toString('hex');
  return `scrypt$${sal}$${hash}`;
}

function verificarClave(clave, guardada) {
  const [tipo, sal, hash] = String(guardada || '').split('$');
  if (tipo !== 'scrypt' || !sal || !hash) return false;
  const calculado = crypto.scryptSync(String(clave), sal, 64);
  const esperado = Buffer.from(hash, 'hex');
  return esperado.length === calculado.length && crypto.timingSafeEqual(esperado, calculado);
}

function claveAleatoria() {
  return crypto.randomBytes(9).toString('base64url');
}

module.exports = { cifrarClave, verificarClave, claveAleatoria };
