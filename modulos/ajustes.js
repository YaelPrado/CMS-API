// /api/v1/ajustes: nombre, descripción y pie del sitio público.
const { leerAjuste, guardarAjuste } = require('../db');
const { texto, revisar } = require('../http');
const config = require('../config');

const leer = () => ({
  nombreSitio: leerAjuste('nombre_sitio'),
  descripcion: leerAjuste('descripcion'),
  pie: leerAjuste('pie'),
  urlSitio: config.urlSitio,
});

module.exports = function registrar(router) {
  router.get('/api/v1/ajustes', () => ({ ajustes: leer() }));

  router.patch(
    '/api/v1/ajustes',
    ({ body }) => {
      revisar({
        nombreSitio: body.nombreSitio !== undefined ? texto(body.nombreSitio, { nombre: 'el nombre del sitio', min: 2, max: 60 }) : null,
        descripcion: body.descripcion !== undefined ? texto(body.descripcion, { nombre: 'la descripción', max: 240, requerido: false }) : null,
        pie: body.pie !== undefined ? texto(body.pie, { nombre: 'el pie de página', max: 160, requerido: false }) : null,
      });
      if (body.nombreSitio !== undefined) guardarAjuste('nombre_sitio', body.nombreSitio.trim());
      if (body.descripcion !== undefined) guardarAjuste('descripcion', String(body.descripcion).trim());
      if (body.pie !== undefined) guardarAjuste('pie', String(body.pie).trim());
      guardarAjuste('pendiente_despliegue', '1');
      return { ajustes: leer() };
    },
    { rol: 'admin' }
  );
};
