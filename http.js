// Utilidades HTTP: errores con código, lectura del cuerpo JSON y respuestas.

class ApiError extends Error {
  constructor(status, codigo, mensaje, campos) {
    super(mensaje);
    this.status = status;
    this.codigo = codigo;
    this.campos = campos;
  }
}

const errores = {
  noEncontrado: (que) => new ApiError(404, 'NO_ENCONTRADO', `${que} no existe o ya se eliminó.`),
  datosInvalidos: (campos) => new ApiError(422, 'DATOS_INVALIDOS', 'Revisa los campos marcados.', campos),
  conflicto: (codigo, mensaje) => new ApiError(409, codigo, mensaje),
  sinPermiso: (mensaje = 'Esta acción solo la puede hacer quien administra.') => new ApiError(403, 'SIN_PERMISO', mensaje),
};

function leerJson(req, limiteBytes = 1_000_000) {
  return new Promise((resolve, reject) => {
    let tamano = 0;
    const partes = [];
    req.on('data', (parte) => {
      tamano += parte.length;
      if (tamano > limiteBytes) {
        reject(new ApiError(413, 'CUERPO_MUY_GRANDE', 'El contenido supera 1 MB.'));
        req.destroy();
        return;
      }
      partes.push(parte);
    });
    req.on('end', () => {
      const texto = Buffer.concat(partes).toString('utf8').trim();
      if (!texto) return resolve({});
      try {
        const datos = JSON.parse(texto);
        if (!datos || typeof datos !== 'object' || Array.isArray(datos)) throw new Error();
        resolve(datos);
      } catch {
        reject(new ApiError(400, 'JSON_INVALIDO', 'El cuerpo debe ser un objeto JSON válido.'));
      }
    });
    req.on('error', reject);
  });
}

function enviar(res, status, datos, cabeceras = {}) {
  if (status === 204 || datos === undefined) {
    res.writeHead(status === 200 ? 204 : status, cabeceras);
    res.end();
    return;
  }
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...cabeceras });
  res.end(JSON.stringify(datos));
}

// Para que un manejador responda con un código distinto de 200.
const respuesta = (status, datos) => ({ __respuesta: true, status, datos });
const creado = (datos) => respuesta(201, datos);

// Validación sencilla: cada regla devuelve un mensaje si el valor no es válido.
function texto(valor, { nombre, min = 0, max = 200, requerido = true } = {}) {
  const v = typeof valor === 'string' ? valor.trim() : '';
  if (requerido && !v) return `Escribe ${nombre}.`;
  if (v && v.length < min) return `${capitalizar(nombre)} debe tener al menos ${min} caracteres.`;
  if (v.length > max) return `${capitalizar(nombre)} admite hasta ${max} caracteres.`;
  return null;
}

function capitalizar(s) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function revisar(reglas) {
  const campos = {};
  for (const [campo, mensaje] of Object.entries(reglas)) if (mensaje) campos[campo] = mensaje;
  if (Object.keys(campos).length) throw errores.datosInvalidos(campos);
}

module.exports = { ApiError, errores, leerJson, enviar, respuesta, creado, texto, revisar };
