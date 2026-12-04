// Contenido de ejemplo para la primera vez que se inicia Códice (base de datos vacía).
// Cada capítulo tiene sus páginas en orden. `estado` y las fechas muestran todos los casos del panel.

module.exports = {
  ajustes: {
    nombre_sitio: 'Apuntes de Yael',
    descripcion: 'Guías cortas de programación que escribo mientras aprendo: Git, JavaScript, bases de datos y APIs.',
    pie: 'Escrito por Yael Alejandro Prado Lara · Ingeniería en Software',
  },

  capitulos: [
    {
      titulo: 'Primeros pasos',
      descripcion: 'Lo mínimo para empezar un proyecto sin pelearte con tu computadora.',
      paginas: [
        {
          titulo: 'Preparar el entorno de desarrollo',
          resumen: 'Qué instalar antes de escribir la primera línea y cómo comprobar que todo funciona.',
          etiquetas: ['entorno', 'node', 'vscode'],
          estado: 'publicada',
          fecha: '2026-06-02T16:10:00.000Z',
          contenido: `Antes de empezar cualquier proyecto conviene tener las mismas herramientas en todas tus computadoras. Así, cuando algo falla, sabes que el problema está en tu código y no en tu instalación.

## Lo que necesitas

| Herramienta | Para qué sirve | Cómo comprobarla |
| --- | --- | --- |
| Git | Guardar el historial de cambios | \`git --version\` |
| Node.js 22 | Ejecutar JavaScript fuera del navegador | \`node --version\` |
| Python 3.11 | Servicios y scripts | \`python --version\` |
| VS Code | Editor de código | Ábrelo desde la terminal con \`code .\` |

## Comprobar la instalación

Abre una terminal nueva y ejecuta los comandos de la tabla. Cada uno debe responder con un número de versión.

\`\`\`bash
git --version
node --version
python --version
\`\`\`

> [!CONSEJO]
> Si un comando dice que no se reconoce, cierra la terminal y ábrela otra vez. Windows solo lee las rutas nuevas al abrir una terminal.

## Extensiones que sí uso

- **ESLint**: marca errores mientras escribes.
- **Prettier**: deja el formato igual en todo el proyecto.
- **GitLens**: muestra quién cambió cada línea y cuándo.`,
        },
        {
          titulo: 'Git en diez comandos',
          resumen: 'Los comandos que uso todos los días, en el orden en que los necesitas.',
          etiquetas: ['git', 'terminal'],
          estado: 'publicada',
          fecha: '2026-11-18T20:30:00.000Z',
          contenido: `Con estos diez comandos cubres casi todo el trabajo diario. Están en el orden en que los vas a necesitar en un proyecto nuevo.

## Empezar

1. \`git init\` crea el repositorio en la carpeta actual.
2. \`git clone <url>\` descarga un repositorio que ya existe.

## Guardar cambios

3. \`git status\` muestra qué archivos cambiaron.
4. \`git add .\` prepara todos los cambios para guardarlos.
5. \`git commit -m "mensaje"\` guarda los cambios preparados con una descripción.

## Trabajar con ramas

6. \`git switch -c nombre\` crea una rama y te cambia a ella.
7. \`git merge nombre\` trae los cambios de otra rama a la actual.

## Sincronizar con GitHub

8. \`git push\` sube tus commits.
9. \`git pull\` baja los commits de los demás.
10. \`git log --oneline\` muestra el historial en una línea por commit.

> [!IMPORTANTE]
> Haz \`git pull\` antes de empezar a trabajar. Te ahorra la mayoría de los conflictos.

## Un buen mensaje de commit

Un mensaje útil dice **qué cambió y por qué**, no qué archivos tocaste.

\`\`\`text
Corrige el cálculo del total cuando el carrito está vacío
\`\`\``,
        },
      ],
    },
    {
      titulo: 'JavaScript',
      descripcion: 'Partes del lenguaje que me costó entender y cómo las explico ahora.',
      paginas: [
        {
          titulo: 'Promesas y async/await',
          resumen: 'Cómo esperar resultados que tardan sin bloquear el programa.',
          etiquetas: ['javascript', 'asincronía'],
          estado: 'publicada',
          fecha: '2026-10-07T18:00:00.000Z',
          contenido: `Una **promesa** representa un valor que todavía no existe, como la respuesta de un servidor. Puede terminar bien (se cumple) o mal (se rechaza).

## Con then y catch

\`\`\`js
fetch('/api/v1/secciones')
  .then((respuesta) => respuesta.json())
  .then((datos) => console.log(datos))
  .catch((error) => console.error('No se pudo cargar', error));
\`\`\`

## Con async y await

\`await\` pausa la función hasta que la promesa termina, y el código se lee de arriba hacia abajo.

\`\`\`js
async function cargarSecciones() {
  try {
    const respuesta = await fetch('/api/v1/secciones');
    return await respuesta.json();
  } catch (error) {
    console.error('No se pudo cargar', error);
    return [];
  }
}
\`\`\`

> [!CUIDADO]
> \`await\` solo funciona dentro de una función \`async\` o en el nivel superior de un módulo.

## Varias promesas a la vez

Si las tareas no dependen entre sí, lánzalas juntas con \`Promise.all\`. Tarda lo que tarde la más lenta, no la suma de todas.

\`\`\`js
const [usuarios, paginas] = await Promise.all([
  fetch('/api/v1/usuarios').then((r) => r.json()),
  fetch('/api/v1/paginas').then((r) => r.json()),
]);
\`\`\``,
        },
        {
          titulo: 'Módulos: import y require',
          resumen: 'La diferencia entre módulos ES y CommonJS, y cuándo usar cada uno.',
          etiquetas: ['javascript', 'node', 'módulos'],
          estado: 'revision',
          fecha: '2026-11-29T15:45:00.000Z',
          contenido: `En Node.js conviven dos formas de dividir el código en archivos.

## CommonJS

Es la forma clásica de Node. Se usa \`require\` y \`module.exports\`.

\`\`\`js
const fs = require('node:fs');
module.exports = { leer };
\`\`\`

## Módulos ES

Es el estándar del lenguaje y el que usan los navegadores. Se usa \`import\` y \`export\`.

\`\`\`js
import fs from 'node:fs';
export function leer() {}
\`\`\`

## Cuál elegir

- En el navegador: siempre módulos ES (\`<script type="module">\`).
- En un proyecto nuevo de Node: módulos ES, con \`"type": "module"\` en el package.json.
- En un proyecto que ya usa \`require\`: sigue con CommonJS para no mezclar.`,
        },
      ],
    },
    {
      titulo: 'Bases de datos',
      descripcion: 'SQL práctico y decisiones de diseño que tomo en mis proyectos.',
      paginas: [
        {
          titulo: 'Consultas SQL que uso a diario',
          resumen: 'Filtrar, ordenar, agrupar y unir tablas con ejemplos cortos.',
          etiquetas: ['sql', 'sqlite'],
          estado: 'publicada',
          fecha: '2026-05-21T17:20:00.000Z',
          contenido: `Los ejemplos usan dos tablas: \`secciones\` y \`paginas\`, donde cada página pertenece a una sección.

## Filtrar y ordenar

\`\`\`sql
SELECT titulo, actualizada
FROM paginas
WHERE estado = 'publicada'
ORDER BY actualizada DESC
LIMIT 5;
\`\`\`

## Contar por grupo

\`\`\`sql
SELECT estado, COUNT(*) AS total
FROM paginas
GROUP BY estado;
\`\`\`

## Unir tablas

\`\`\`sql
SELECT s.titulo AS seccion, p.titulo AS pagina
FROM paginas p
JOIN secciones s ON s.id = p.seccion_id
ORDER BY s.orden, p.orden;
\`\`\`

> [!NOTA]
> Con \`LEFT JOIN\` también aparecen las secciones que todavía no tienen páginas.

## Evitar inyección SQL

Nunca armes la consulta pegando texto del usuario. Usa parámetros:

\`\`\`js
db.prepare('SELECT * FROM paginas WHERE slug = ?').get(slug);
\`\`\``,
        },
        {
          titulo: 'Índices: cuándo sí y cuándo no',
          resumen: 'Qué es un índice, cuándo acelera una consulta y cuándo estorba.',
          etiquetas: ['sql', 'rendimiento'],
          estado: 'borrador',
          fecha: '2026-12-01T22:05:00.000Z',
          contenido: `Un índice es como el índice de un libro: en lugar de leer todas las filas, la base de datos salta directo a las que necesita.

## Cuándo crear uno

- [x] La columna aparece seguido en \`WHERE\` o en \`JOIN\`.
- [x] La tabla tiene miles de filas o más.
- [ ] La columna cambia muy seguido (aquí el índice cuesta más de lo que ayuda).

## Cómo se crea

\`\`\`sql
CREATE INDEX idx_paginas_estado ON paginas (estado);
\`\`\`

Pendiente: medir con \`EXPLAIN QUERY PLAN\` antes y después.`,
        },
      ],
    },
    {
      titulo: 'APIs REST',
      descripcion: 'Cómo diseño y documento las APIs de mis proyectos.',
      paginas: [
        {
          titulo: 'Diseñar rutas REST',
          resumen: 'Nombres de recursos, métodos HTTP y cómo organizar las rutas.',
          etiquetas: ['api', 'rest', 'http'],
          estado: 'publicada',
          fecha: '2026-11-25T19:15:00.000Z',
          contenido: `Una API REST se organiza alrededor de **recursos** (cosas, en plural) y usa el método HTTP para decir qué se hace con ellos.

## Recursos y métodos

| Método | Ruta | Qué hace |
| --- | --- | --- |
| GET | /paginas | Lista las páginas |
| POST | /paginas | Crea una página |
| GET | /paginas/12 | Devuelve la página 12 |
| PATCH | /paginas/12 | Cambia algunos campos |
| DELETE | /paginas/12 | Elimina la página |

## Acciones que no son crear ni editar

Algunas acciones no encajan en los métodos. En ese caso uso un sub-recurso con un verbo:

\`\`\`http
POST /api/v1/paginas/12/publicar
\`\`\`

> [!CONSEJO]
> Pon la versión en la ruta (\`/api/v1\`). Si algún día cambias el formato, la versión anterior sigue funcionando.

## Filtros en la consulta

Los filtros van en la cadena de consulta, no en la ruta: \`/paginas?estado=borrador&q=git\`.`,
        },
        {
          titulo: 'Códigos de estado HTTP',
          resumen: 'Los códigos que devuelvo y qué significa cada uno.',
          etiquetas: ['api', 'http'],
          estado: 'publicada',
          fecha: '2026-11-26T14:40:00.000Z',
          contenido: `El código de estado le dice al cliente qué pasó antes de que lea el cuerpo de la respuesta.

## Los que más uso

| Código | Nombre | Cuándo lo devuelvo |
| --- | --- | --- |
| 200 | OK | La petición salió bien y hay datos |
| 201 | Created | Se creó algo nuevo |
| 204 | No Content | Salió bien y no hay nada que devolver |
| 401 | Unauthorized | Falta iniciar sesión |
| 403 | Forbidden | Hay sesión, pero no permiso |
| 404 | Not Found | El recurso no existe |
| 409 | Conflict | Choca con el estado actual |
| 422 | Unprocessable | Los datos no pasan la validación |
| 502 | Bad Gateway | Falló un servicio del que dependo |

## El cuerpo de un error

Además del código, el cuerpo explica qué pasó y cómo arreglarlo:

\`\`\`json
{
  "error": {
    "codigo": "DATOS_INVALIDOS",
    "mensaje": "Revisa los campos marcados.",
    "campos": { "titulo": "Escribe el título." }
  }
}
\`\`\``,
        },
      ],
    },
  ],
};
