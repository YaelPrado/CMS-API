// Base de datos SQLite (módulo node:sqlite de Node 22). Crea las tablas y, la primera vez,
// la cuenta de administración y el contenido de ejemplo.
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const config = require('./config');
const { cifrarClave, claveAleatoria } = require('./auth/claves');
const { aSlug } = require('../../../shared/markdown');

fs.mkdirSync(config.dirDatos, { recursive: true });
const db = new DatabaseSync(path.join(config.dirDatos, 'codice.db'));
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS usuarios (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre        TEXT NOT NULL,
  correo        TEXT NOT NULL UNIQUE COLLATE NOCASE,
  rol           TEXT NOT NULL CHECK (rol IN ('admin', 'editor')),
  clave_hash    TEXT NOT NULL,
  activo        INTEGER NOT NULL DEFAULT 1,
  creado        TEXT NOT NULL,
  ultimo_acceso TEXT
);

CREATE TABLE IF NOT EXISTS sesiones (
  token_hash TEXT PRIMARY KEY,
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  creada     TEXT NOT NULL,
  expira     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS secciones (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  titulo      TEXT NOT NULL,
  slug        TEXT NOT NULL UNIQUE,
  descripcion TEXT NOT NULL DEFAULT '',
  orden       INTEGER NOT NULL DEFAULT 0,
  creada      TEXT NOT NULL
);

-- Cada página tiene una copia de trabajo (titulo, contenido...) y una copia publicada (pub_*).
-- El sitio solo usa la copia publicada, así editar no cambia nada hasta que se vuelve a publicar.
CREATE TABLE IF NOT EXISTS paginas (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  seccion_id      INTEGER NOT NULL REFERENCES secciones(id),
  titulo          TEXT NOT NULL,
  slug            TEXT NOT NULL,
  resumen         TEXT NOT NULL DEFAULT '',
  contenido       TEXT NOT NULL DEFAULT '',
  etiquetas       TEXT NOT NULL DEFAULT '[]',
  estado          TEXT NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador', 'revision', 'publicada')),
  orden           INTEGER NOT NULL DEFAULT 0,
  nota_revision   TEXT NOT NULL DEFAULT '',
  autor_id        INTEGER REFERENCES usuarios(id),
  editado_por     INTEGER REFERENCES usuarios(id),
  creada          TEXT NOT NULL,
  actualizada     TEXT NOT NULL,
  pub_titulo      TEXT,
  pub_slug        TEXT,
  pub_resumen     TEXT,
  pub_contenido   TEXT,
  pub_etiquetas   TEXT,
  publicada_en    TEXT,
  pub_actualizada TEXT,
  UNIQUE (seccion_id, slug)
);

CREATE TABLE IF NOT EXISTS versiones (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  pagina_id INTEGER NOT NULL REFERENCES paginas(id) ON DELETE CASCADE,
  titulo    TEXT NOT NULL,
  contenido TEXT NOT NULL,
  nota      TEXT NOT NULL DEFAULT '',
  autor_id  INTEGER REFERENCES usuarios(id),
  creada    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS despliegues (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  estado       TEXT NOT NULL CHECK (estado IN ('en_curso', 'exito', 'parcial', 'fallo')),
  motivo       TEXT NOT NULL DEFAULT '',
  paginas      INTEGER NOT NULL DEFAULT 0,
  fallidas     INTEGER NOT NULL DEFAULT 0,
  iniciado_por TEXT NOT NULL,
  bitacora     TEXT NOT NULL DEFAULT '',
  inicio       TEXT NOT NULL,
  fin          TEXT
);

CREATE TABLE IF NOT EXISTS ajustes (
  clave TEXT PRIMARY KEY,
  valor TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_paginas_seccion ON paginas (seccion_id, orden);
CREATE INDEX IF NOT EXISTS idx_versiones_pagina ON versiones (pagina_id, creada);
`);

const ahora = () => new Date().toISOString();

function leerAjuste(clave, porDefecto = '') {
  const fila = db.prepare('SELECT valor FROM ajustes WHERE clave = ?').get(clave);
  return fila ? fila.valor : porDefecto;
}

function guardarAjuste(clave, valor) {
  db.prepare('INSERT INTO ajustes (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor').run(clave, String(valor));
}

function transaccion(fn) {
  db.exec('BEGIN');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function crearCuentaInicial() {
  if (db.prepare('SELECT COUNT(*) AS n FROM usuarios').get().n > 0) return null;
  const correo = process.env.CODICE_ADMIN_CORREO || 'admin@codice.local';
  const nombre = process.env.CODICE_ADMIN_NOMBRE || 'Yael Prado';
  const clave = process.env.CODICE_ADMIN_CLAVE || claveAleatoria();
  db.prepare('INSERT INTO usuarios (nombre, correo, rol, clave_hash, creado) VALUES (?, ?, ?, ?, ?)').run(
    nombre,
    correo,
    'admin',
    cifrarClave(clave),
    ahora()
  );
  console.log('\n[Códice] Cuenta de administración creada');
  console.log(`         Correo: ${correo}`);
  if (process.env.CODICE_ADMIN_CLAVE) console.log('         Contraseña: la que definiste en CODICE_ADMIN_CLAVE');
  else console.log(`         Contraseña: ${clave}   (anótala: no se vuelve a mostrar)`);
  return db.prepare('SELECT id FROM usuarios WHERE correo = ?').get(correo).id;
}

function cargarContenidoInicial(autorId) {
  if (db.prepare('SELECT COUNT(*) AS n FROM secciones').get().n > 0) return;
  const { ajustes, capitulos } = require('./datos/contenido-inicial');
  const autor = autorId || db.prepare("SELECT id FROM usuarios WHERE rol = 'admin' ORDER BY id LIMIT 1").get()?.id || null;

  transaccion(() => {
    for (const [clave, valor] of Object.entries(ajustes)) guardarAjuste(clave, valor);
    capitulos.forEach((cap, i) => {
      const seccionId = Number(
        db.prepare('INSERT INTO secciones (titulo, slug, descripcion, orden, creada) VALUES (?, ?, ?, ?, ?)').run(
          cap.titulo,
          aSlug(cap.titulo),
          cap.descripcion,
          i + 1,
          cap.paginas[0]?.fecha || ahora()
        ).lastInsertRowid
      );
      cap.paginas.forEach((p, j) => {
        const publicada = p.estado === 'publicada';
        const etiquetas = JSON.stringify(p.etiquetas || []);
        const slug = aSlug(p.titulo);
        const paginaId = Number(
          db.prepare(
            `INSERT INTO paginas (seccion_id, titulo, slug, resumen, contenido, etiquetas, estado, orden, autor_id, editado_por,
               creada, actualizada, pub_titulo, pub_slug, pub_resumen, pub_contenido, pub_etiquetas, publicada_en, pub_actualizada)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(
            seccionId,
            p.titulo,
            slug,
            p.resumen,
            p.contenido,
            etiquetas,
            p.estado,
            j + 1,
            autor,
            autor,
            p.fecha,
            p.fecha,
            publicada ? p.titulo : null,
            publicada ? slug : null,
            publicada ? p.resumen : null,
            publicada ? p.contenido : null,
            publicada ? etiquetas : null,
            publicada ? p.fecha : null,
            publicada ? p.fecha : null
          ).lastInsertRowid
        );
        db.prepare('INSERT INTO versiones (pagina_id, titulo, contenido, nota, autor_id, creada) VALUES (?, ?, ?, ?, ?, ?)').run(
          paginaId,
          p.titulo,
          p.contenido,
          'Primera versión',
          autor,
          p.fecha
        );
      });
    });
    guardarAjuste('pendiente_despliegue', '1');
  });
  console.log(`[Códice] Contenido de ejemplo cargado: ${capitulos.length} capítulos.`);
}

function inicializar() {
  const adminId = crearCuentaInicial();
  cargarContenidoInicial(adminId);
}

module.exports = { db, ahora, leerAjuste, guardarAjuste, transaccion, inicializar };
