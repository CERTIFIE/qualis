---
title: Instalar Qualis UI
description: Ejecuta Qualis UI desde npm, desde su imagen de contenedor o desde una copia del repositorio, y los ajustes que lee.
source: 1a6f1aa980b71ece
---
Qualis UI es una aplicación web que muestra los resultados del comando `qualis`. Es opcional: la CLI funciona sin ella. Una vez en marcha, [conecta tus repositorios](web-ui.html).

## Con npm

Necesitas **Node.js 20.19** o posterior. Instala el comando `qualis-ui` e inícialo en un repositorio analizado con `qualis analyze`:

```bash
npm install --global {{npm-scope}}/qualis-ui{{npm-tag}}
cd ~/projects/my-app
qualis-ui start
```

Responde en http://127.0.0.1:3000, o en el siguiente puerto libre, con los proyectos de la carpeta: la propia carpeta si contiene `.qualis/`, los proyectos que hay en ella, y una [solución](web-ui.html#solutions) para una carpeta analizada como tal (`.qualis/solution.json` más reciente que su propio informe). Lee las carpetas `.qualis` en cada visita y no escribe nada. Se detiene con Ctrl+C. Con la CLI instalada, `qualis ui` ejecuta el mismo comando.

Instalada en un proyecto (`npm install --save-dev {{npm-scope}}/qualis-ui` y después `npx qualis-ui start` desde cualquier carpeta del proyecto), muestra ese proyecto; instalada de forma global (`npm install --global`, o `npx {{npm-scope}}/qualis-ui start` sin instalarla), la carpeta actual.

| Opción | Significado |
|---|---|
| `[dir...]` | Carpetas cuyos proyectos se muestran (predeterminada: el proyecto en el que está instalada o, si no, la carpeta actual). |
| `-p, --port <n>` | Puerto (predeterminado: 3000, o el siguiente libre). |
| `--host <address>` | Dirección en la que escuchar (predeterminada `127.0.0.1`: solo este ordenador). `0.0.0.0` la hace accesible desde otros ordenadores, que entonces ven estos proyectos y su código. |
| `--browse-root <dir>` | Muestra también todos los proyectos que hay en esta carpeta. |
| `--open` | Abre el navegador. |

Para actualizarla, ejecuta de nuevo el mismo `npm install`.

## Con Docker

Cada versión publica Qualis UI como imagen de contenedor, `{{ui-image}}` (etiqueta `latest` para las versiones oficiales, `beta` para las beta, o la versión exacta `{{version}}`). Monta en `/workspace` la carpeta que contiene tus repositorios: se muestran todos los proyectos analizados que hay en ella.

```bash
docker run -d --name qualis-ui -p 127.0.0.1:3000:3000 \
  -v ~/projects:/workspace:ro \
  {{ui-image}}:latest
```

Abre http://localhost:3000. Basta con acceso de solo lectura a `/workspace`: la UI no escribe nada. El contenedor se ejecuta con un usuario que no es root y responde a las comprobaciones de estado en `/api/health`.

La UI no tiene inicio de sesión: quien llega a ella ve el código y los informes de las carpetas montadas. `-p 127.0.0.1:3000:3000` la publica solo en este ordenador. Dentro del contenedor escucha en todas las interfaces, como necesita Docker; publícala en la red (`-p 3000:3000`) solo si confías en esa red, y añade a `QUALIS_ALLOWED_HOSTS` los nombres de host que la gente escribe.

Para actualizarla, descarga la imagen nueva e inicia de nuevo el contenedor: la UI no guarda ningún estado propio.

```bash
docker pull {{ui-image}}:latest
docker rm -f qualis-ui
# then the same docker run as above
```

## Desde el código fuente

Desde una [copia del repositorio](contributing.html#build-from-source):

```bash
pnpm install
pnpm ui
```

Responde en http://127.0.0.1:3000 (solo este ordenador; `QUALIS_HOST=0.0.0.0` la ofrece a la red) con los proyectos de la propia copia, o de las carpetas indicadas (`pnpm ui ~/projects`). `pnpm ui:dev` ejecuta en su lugar el servidor de desarrollo de Next.js.

Para construir tú la imagen, desde la raíz del repositorio (la imagen copia las páginas de la documentación, así que genéralas antes):

```bash
pnpm docs:build
docker build -f packages/ui/Dockerfile -t qualis-ui .
```

## Ajustes

| Variable | Predeterminado | Significado |
|---|---|---|
| `QUALIS_FOLDERS` | las carpetas de `qualis-ui start` y `pnpm ui` | Carpetas cuyos proyectos se muestran, separadas como en `PATH`. |
| `QUALIS_BROWSE_ROOT` | ninguna (`--browse-root` con `qualis-ui start`), `/workspace` en Docker | Una carpeta de la que se muestran todos los proyectos; los enlaces simbólicos no pueden salir de ella. |
| `QUALIS_SCAN_INTERVAL_MS` | `2000` | Tiempo mínimo entre dos lecturas de las carpetas de proyectos. |
| `QUALIS_DOCS_DIR` | `/app/docs` en Docker, `docs/site/data` del repositorio con `pnpm ui` | Las páginas de la documentación que se muestran en **Docs**. |
| `PORT` | `3000` | Puerto HTTP (`--port` con `qualis-ui start`). |
| `QUALIS_HOST` | `127.0.0.1` con `pnpm ui` | Dirección en la que escucha `pnpm ui` (`--host` con `qualis-ui start`). |
| `QUALIS_ALLOWED_HOSTS` | ninguno | Nombres de host a los que responde la UI además de `localhost` y las direcciones IP, separados por comas (`*`: cualquiera). Defínelo cuando se llega a la UI con un nombre propio, por ejemplo detrás de un proxy inverso. Consulta [Modelo de seguridad](security.html#the-web-ui). |

Siguiente paso: [Usar Qualis UI](web-ui.html).
