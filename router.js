// Enrutador mínimo con parámetros (/api/v1/paginas/:id) y opciones por ruta:
//   publica: true  → no pide sesión
//   rol: 'admin'   → solo administradores

class Router {
  constructor() {
    this.rutas = [];
  }

  agregar(metodo, patron, manejador, opciones = {}) {
    const claves = [];
    const expresion = new RegExp(
      '^' +
        patron.replace(/\/:(\w+)/g, (_, clave) => {
          claves.push(clave);
          return '/([^/]+)';
        }) +
        '/?$'
    );
    this.rutas.push({ metodo, patron, expresion, claves, manejador, opciones });
    return this;
  }

  get(p, m, o) { return this.agregar('GET', p, m, o); }
  post(p, m, o) { return this.agregar('POST', p, m, o); }
  patch(p, m, o) { return this.agregar('PATCH', p, m, o); }
  put(p, m, o) { return this.agregar('PUT', p, m, o); }
  delete(p, m, o) { return this.agregar('DELETE', p, m, o); }

  buscar(metodo, ruta) {
    let existeRuta = false;
    for (const r of this.rutas) {
      const m = r.expresion.exec(ruta);
      if (!m) continue;
      existeRuta = true;
      if (r.metodo !== metodo) continue;
      const params = {};
      r.claves.forEach((clave, i) => (params[clave] = decodeURIComponent(m[i + 1])));
      return { ruta: r, params };
    }
    return existeRuta ? { metodoNoPermitido: true } : null;
  }
}

module.exports = { Router };
