// /api/v1/resumen: lo que necesita la pantalla de inicio del panel, en una sola petición.
const { db, leerAjuste } = require('../db');
const { aPagina, listarFilas, DIAS_DESACTUALIZADA } = require('../modelo/paginas');
const { aDespliegue } = require('../publicacion/desplegar');
const config = require('../config');

module.exports = function registrar(router) {
  router.get('/api/v1/resumen', ({ usuario }) => {
    const todas = listarFilas().map((f) => aPagina(f));
    const conteo = { borrador: 0, revision: 0, publicada: 0, sinPublicar: 0 };
    for (const p of todas) {
      conteo[p.estado]++;
      if (p.cambiosSinPublicar) conteo.sinPublicar++;
    }
    const porFecha = (a, b) => Date.parse(b.actualizada) - Date.parse(a.actualizada);
    const ultimo = db.prepare('SELECT * FROM despliegues ORDER BY id DESC LIMIT 1').get();

    return {
      conteo,
      enRevision: todas.filter((p) => p.estado === 'revision').sort(porFecha),
      misBorradores: todas.filter((p) => p.estado === 'borrador' && p.autor?.id === usuario.id).sort(porFecha).slice(0, 6),
      sinPublicar: todas.filter((p) => p.cambiosSinPublicar && p.estado !== 'revision').sort(porFecha).slice(0, 6),
      desactualizadas: todas
        .filter((p) => p.desactualizada)
        .sort((a, b) => Date.parse(a.ultimaPublicacion) - Date.parse(b.ultimaPublicacion))
        .slice(0, 6),
      diasDesactualizada: DIAS_DESACTUALIZADA,
      recientes: [...todas].sort(porFecha).slice(0, 6),
      ultimoDespliegue: ultimo ? aDespliegue(ultimo) : null,
      pendienteDespliegue: leerAjuste('pendiente_despliegue') === '1',
      urlSitio: config.urlSitio,
    };
  });
};
