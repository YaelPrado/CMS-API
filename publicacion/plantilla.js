// Plantillas HTML del sitio de documentación: portada, capítulo, página y "no encontrado".
const config = require('../config');
const { escapar: e } = require('../../../../shared/markdown');

const FECHA = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Mexico_City' });
const fecha = (iso) => (iso ? FECHA.format(new Date(iso)) : '');

// metrics-navigation: la baliza registra cada visita. El parche evita que el navegador use
// sendBeacon con credenciales (que el servicio rechaza por CORS) y fuerza el envío con fetch.
function baliza() {
  const { url, sitio, clavePublica } = config.metricas;
  return `<script>(function(){var o=navigator.sendBeacon;if(o){navigator.sendBeacon=function(u){return String(u).indexOf('/v1/collect')>-1?false:o.apply(navigator,arguments)}}})()</script>
  <script defer src="${e(url)}/v1/beacon.js" data-key="${e(clavePublica)}" data-site="${e(sitio)}" data-endpoint="${e(url)}/v1/collect"></script>`;
}

function navegacion(capitulos, actualUrl) {
  return capitulos
    .map(
      (c) => `
      <li class="nav-capitulo">
        <a class="nav-capitulo-titulo" href="${c.url}"${c.url === actualUrl ? ' aria-current="page"' : ''}><span class="num">${c.numero}</span>${e(c.titulo)}</a>
        <ul>${c.paginas
          .map((p) => `<li><a href="${p.url}"${p.url === actualUrl ? ' aria-current="page"' : ''}><span class="num">${p.numero}</span>${e(p.titulo)}</a></li>`)
          .join('')}</ul>
      </li>`
    )
    .join('');
}

function marco({ ajustes, capitulos, titulo, descripcion, actualUrl, cuerpo, conNavegacion = true, claseCuerpo = '' }) {
  const tituloCompleto = titulo ? `${titulo} · ${ajustes.nombre_sitio}` : ajustes.nombre_sitio;
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${e(tituloCompleto)}</title>
  <meta name="description" content="${e(descripcion || ajustes.descripcion)}">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:ital,wght@0,400;0,500;0,600;0,700;1,400&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/recursos/sitio.css">
  <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='6' fill='%232f3fd0'/%3E%3Cpath d='M9 8h9a5 5 0 0 1 5 5v11H14a5 5 0 0 1-5-5z' fill='%23fff'/%3E%3C/svg%3E">
</head>
<body class="${claseCuerpo}">
  <a class="saltar" href="#contenido">Ir al contenido</a>
  <header class="barra">
    ${conNavegacion ? '<button class="boton-menu" type="button" aria-expanded="false" aria-controls="capitulos">Capítulos</button>' : ''}
    <a class="marca" href="/">${e(ajustes.nombre_sitio)}</a>
    <button class="boton-buscar" type="button" data-abrir-busqueda>
      <span>Buscar en los apuntes</span><kbd>Ctrl K</kbd>
    </button>
  </header>
  <div class="disposicion${conNavegacion ? '' : ' sin-navegacion'}">
    ${conNavegacion ? `<nav id="capitulos" class="capitulos" aria-label="Capítulos"><ul>${navegacion(capitulos, actualUrl)}</ul></nav>` : ''}
    ${cuerpo}
  </div>
  <footer class="pie"><p>${e(ajustes.pie)}</p></footer>

  <dialog class="busqueda" aria-label="Buscar">
    <form method="dialog" class="busqueda-caja" role="search">
      <label class="sr" for="q">Buscar</label>
      <input id="q" type="search" placeholder="Busca un tema, un comando o una palabra" autocomplete="off">
      <button class="busqueda-cerrar" value="cerrar" aria-label="Cerrar búsqueda">Esc</button>
    </form>
    <ol class="busqueda-resultados" aria-live="polite"></ol>
  </dialog>
  <script src="/recursos/sitio.js" defer></script>
  ${baliza()}
</body>
</html>`;
}

function portada({ ajustes, capitulos, recientes }) {
  const listaCapitulos = capitulos
    .map(
      (c) => `
      <section class="portada-capitulo">
        <h2><a href="${c.url}"><span class="num">${c.numero}</span>${e(c.titulo)}</a></h2>
        ${c.descripcion ? `<p>${e(c.descripcion)}</p>` : ''}
        <ol>${c.paginas.map((p) => `<li><a href="${p.url}"><span class="num">${p.numero}</span>${e(p.titulo)}</a></li>`).join('')}</ol>
      </section>`
    )
    .join('');
  const listaRecientes = recientes
    .map((p) => `<li><a href="${p.url}">${e(p.titulo)}</a><span>${e(p.capitulo)} · ${fecha(p.fecha)}</span></li>`)
    .join('');
  const cuerpo = `
    <main id="contenido" class="portada">
      <div class="portada-encabezado">
        <h1>${e(ajustes.nombre_sitio)}</h1>
        <p class="entrada">${e(ajustes.descripcion)}</p>
        <button class="portada-buscar" type="button" data-abrir-busqueda>Buscar en ${capitulos.reduce((n, c) => n + c.paginas.length, 0)} páginas</button>
      </div>
      ${capitulos.length ? `<div class="portada-indice">${listaCapitulos}</div>` : '<p class="vacio">Todavía no hay páginas publicadas.</p>'}
      ${recientes.length ? `<section class="portada-recientes"><h2>Cambios recientes</h2><ul>${listaRecientes}</ul></section>` : ''}
    </main>`;
  return marco({ ajustes, capitulos, cuerpo, conNavegacion: false, claseCuerpo: 'es-portada' });
}

function capitulo({ ajustes, capitulos, capitulo: c }) {
  const cuerpo = `
    <main id="contenido" class="articulo">
      <p class="migas"><a href="/">Inicio</a></p>
      <h1><span class="num-titulo">Capítulo ${c.numero}</span>${e(c.titulo)}</h1>
      ${c.descripcion ? `<p class="entrada">${e(c.descripcion)}</p>` : ''}
      <ol class="lista-paginas">${c.paginas
        .map((p) => `<li><a href="${p.url}"><span class="num">${p.numero}</span><strong>${e(p.titulo)}</strong>${p.resumen ? `<span>${e(p.resumen)}</span>` : ''}</a></li>`)
        .join('')}</ol>
    </main>`;
  return marco({ ajustes, capitulos, titulo: c.titulo, descripcion: c.descripcion, actualUrl: c.url, cuerpo });
}

function pagina({ ajustes, capitulos, pagina: p, html, indice, anterior, siguiente }) {
  const tabla = indice.length
    ? `<aside class="en-esta-pagina" aria-label="En esta página"><p>En esta página</p><ul>${indice
        .map((t) => `<li class="nivel-${t.nivel}"><a href="#${t.id}">${e(t.texto)}</a></li>`)
        .join('')}</ul></aside>`
    : '';
  const enlace = (x, rotulo, clase) =>
    x ? `<a class="${clase}" href="${x.url}"><span>${rotulo}</span><strong><span class="num">${x.numero}</span>${e(x.titulo)}</strong></a>` : '<span></span>';
  const cuerpo = `
    <main id="contenido" class="articulo">
      <p class="migas"><a href="/">Inicio</a> <span aria-hidden="true">/</span> <a href="${p.capitulo.url}">${e(p.capitulo.titulo)}</a></p>
      <h1><span class="num-titulo">${p.numero}</span>${e(p.titulo)}</h1>
      ${p.resumen ? `<p class="entrada">${e(p.resumen)}</p>` : ''}
      <p class="datos">Actualizado el ${fecha(p.fecha)} · ${p.minutos} min de lectura${p.etiquetas.length ? ` · ${p.etiquetas.map((t) => `<span class="etiqueta">${e(t)}</span>`).join(' ')}` : ''}</p>
      <article class="md">${html}</article>
      <nav class="anterior-siguiente" aria-label="Páginas vecinas">
        ${enlace(anterior, 'Anterior', 'anterior')}
        ${enlace(siguiente, 'Siguiente', 'siguiente')}
      </nav>
    </main>
    ${tabla}`;
  return marco({ ajustes, capitulos, titulo: p.titulo, descripcion: p.resumen, actualUrl: p.url, cuerpo });
}

function noEncontrado({ ajustes, capitulos }) {
  const cuerpo = `
    <main id="contenido" class="articulo">
      <h1>Esta página no existe</h1>
      <p class="entrada">Puede que la hayan movido o retirado. Búscala o vuelve al índice.</p>
      <p><a class="boton" href="/">Ir al índice</a> <button class="boton secundario" type="button" data-abrir-busqueda>Buscar</button></p>
    </main>`;
  return marco({ ajustes, capitulos, titulo: 'No encontrada', cuerpo });
}

module.exports = { portada, capitulo, pagina, noEncontrado };
