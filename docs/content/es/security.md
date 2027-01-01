---
title: Modelo de seguridad
description: Qué ejecuta y lee Qualis cuando analiza un repositorio, y cómo analizar código en el que no confías.
source: ff328e2a5ffec498
---
Qualis lee un repositorio para medirlo. Leerlo no debe dar al repositorio el control de la máquina, porque lo habitual es que no puedas confiar en él: una pull request desde un fork, un proyecto descargado para evaluarlo, una dependencia que auditas. Esta página explica qué hace Qualis de forma predeterminada y qué permites con `--trust`.

## El código del proyecto analizado solo se ejecuta cuando confías en él

Cinco cosas de un repositorio son código que Qualis podría ejecutar:

| Qué | Ejemplo en `qualis.config.json` | Sin confianza | Con confianza |
|---|---|---|---|
| Los comandos [`tests.run`](coverage-and-tests.html#run-the-tests-before-the-analysis) | `"tests": { "run": "npm test" }` | No se ejecutan. Una advertencia en `diagnostics` del informe los enumera. | Se ejecutan en el shell del sistema, desde la raíz del proyecto. |
| Plugins indicados por una ruta o un comando | `{ "module": "./tools/plugin.js" }`, `{ "command": "python3", "args": ["tools/plugin.py"] }` | El análisis se detiene con un error que nombra el plugin (código de salida 2). | Se cargan o se inician. |
| Paquetes de plugins instalados en el proyecto | `node_modules/@qualis/plugin-typescript` incluido en el repositorio, o un plugin que solo figura en las dependencias del proyecto | Se ignoran: los nombres de paquetes se resuelven solo desde la instalación de Qualis. Un paquete que solo está en el proyecto detiene el análisis con un error. | Se busca primero en `node_modules` del proyecto, como haría Node.js. |
| Una configuración ejecutable de linter | `eslint.config.js`, `oxlint.config.ts` | No se lee: las reglas de Qualis que coinciden con ella no se ejecutan, y una advertencia lo indica (consulta [Decide el linter del proyecto](configuration.html#the-projects-linter-decides)). | El linter instalado en el proyecto calcula sus reglas. |
| La compilación de un proyecto .NET, para las reglas de Roslyn | `Directory.Build.props`/`.targets`, targets y funciones de propiedad del `.csproj`, fuentes de `nuget.config` y los archivos de compilación de sus paquetes, generadores de código fuente | El paquete de reglas de Roslyn no se inicia: ejecutaría `dotnet restore` y cargaría los proyectos con MSBuild, que ejecuta todo lo anterior. En su lugar se ejecutan las reglas sintácticas de C#, y una advertencia lo indica. | `dotnet restore` y MSBuild cargan los proyectos, y las reglas de Roslyn se ejecutan. |

Los plugins incluidos y cualquier plugin instalado junto a la CLI no necesitan confianza para cargarse, pero un plugin incluido que tendría que compilar el proyecto (Roslyn) solo lo compila cuando el proyecto es de confianza. Un plugin sabe si el proyecto es de confianza cuando se crea (`PluginFactoryContext.trustProject` en `@qualis/plugin-api`), y en caso contrario no debe ejecutar el código del proyecto.

RuboCop y Brakeman, que ejecutan los paquetes para Ruby, solo leen el código del proyecto y no necesitan confianza: se ejecutan fuera de él, sin sus `.rubocop.yml` y `config/brakeman.yml`, que pueden nombrar código que cargar.

Puedes confiar en un proyecto de tres maneras:

- `qualis analyze --trust` (también `qualis rules --trust`);
- la variable de entorno `QUALIS_TRUST=1`, por ejemplo en una canalización que solo compila tus propias ramas;
- en un terminal, Qualis pregunta antes de ejecutar cualquier cosa que nombre la configuración, compilar el proyecto o leer una configuración ejecutable de linter, y la muestra con exactitud, entre comillas y con los caracteres de control como secuencias de escape (`\x1b`), para que el texto no pueda ocultar parte de sí mismo. En una canalización (con `CI` definida) o cuando la entrada no es un terminal nadie puede responder, así que el proyecto no es de confianza. Lo mismo ocurre cuando la entrada termina antes de la respuesta (Ctrl+D): el proyecto no es de confianza y no se recuerda nada.

La respuesta dada en un terminal se recuerda para esa carpeta, por su ruta real, en tu propio `qualis.config.json`: `~/.config/qualis/` (`$XDG_CONFIG_HOME/qualis/` cuando contiene una ruta absoluta, `%APPDATA%\qualis\` en Windows), que solo tú puedes leer. Es válida mientras no cambie lo que se ejecutaría: cuando cambia un comando `tests.run`, un plugin o su código, una compilación o el contenido de una configuración ejecutable de linter, Qualis vuelve a preguntar. `qualis trust list` muestra las respuestas recordadas y `qualis trust revoke [dir]` olvida una. `--trust` y `QUALIS_TRUST=1` dan confianza para una sola ejecución y no recuerdan nada.

El código de un plugin es su carpeta, o su paquete cuando hay un `package.json` por encima, los archivos y carpetas del proyecto que su código nombra con una ruta relativa (`"../shared/x.js"`) y los paquetes que importa, con los de estos. También cuenta la copia de un plugin incluido que tenga el proyecto, porque un proyecto de confianza la carga primero. Mantén cada plugin en una carpeta propia: en la raíz del proyecto cuentan todos los archivos, así que cualquier cambio vuelve a preguntar. Cuando el código no se puede leer entero, Qualis pregunta cada vez e indica que la respuesta no se recuerda: un comando que no nombra ningún archivo (`python3 -m plugin`), un enlace o una importación que sale de la carpeta analizada, o más de 10 000 archivos o 128 MB.

Hay dos cosas que la respuesta recordada no sigue; revísalas cuando actualices un repositorio en el que confiaste:

- **Los scripts detrás de un comando `tests.run`** y los archivos que importa una configuración ejecutable de linter: para `npm test` cuenta el texto del comando, no el script `test` de `package.json` ni las pruebas que ejecuta.
- **El código que un plugin encuentra con un nombre que calcula** fuera de su carpeta: una ruta compuesta durante la ejecución, un paquete que no aparece en un `import` o `require`.

La confianza nunca se lee del repositorio analizado: una clave `trust` en el `qualis.config.json` de un proyecto invalida la configuración, y el análisis se detiene.

Los comandos que pasas tú con `--run-tests <command>` se ejecutan siempre: vienen de ti, no del repositorio. `--no-run-tests` omite de todos modos todos los comandos.

## Se te avisa siempre

Qualis nunca te protege en silencio: cada vez que rechaza algo del repositorio, lo dice.

- Cada caso anterior, y cada enlace omitido que se describe más abajo, es una **advertencia de seguridad** en `diagnostics` del informe (`"source": "security"`, con el archivo cuando lo hay).
- La CLI muestra estas advertencias en stderr después del análisis, incluso con `--quiet`, y el resumen las cuenta. En GitHub Actions cada una es además una anotación `::warning`, visible en la ejecución y en la pull request.
- Un plugin rechazado detiene el análisis con un error que lo nombra (código de salida 2), también como anotación `::error` en GitHub Actions.
- Una copia de un plugin incluido encontrada en el proyecto (por ejemplo, un `node_modules/@qualis/plugin-typescript` incluido en el repositorio) no se carga y se notifica: la copia de un plugin en un repositorio puede ejecutar cualquier código, así que comprueba de dónde viene.
- Qualis UI muestra las advertencias de seguridad en la parte superior del resumen del proyecto.

## La configuración de git del repositorio no ejecuta nada

Qualis ejecuta `git` para listar los archivos, encontrar el código nuevo y describir la revisión. El `.git/config` de una carpeta forma parte de lo que analizas, no de tu máquina: un archivo comprimido descargado o un árbol de trabajo compartido puede definir `core.fsmonitor`, controladores de filtro (`filter.<name>.clean`, `process`), controladores de diff (`textconv`, `diff.external`), hooks o el transporte de un clon parcial, que git ejecutaría. Cada llamada a git de Qualis, en el análisis y en la UI web, los anula, lee un submódulo solo por su commit, no descarga nada y no toma por repositorio una carpeta del proyecto organizada como una carpeta de git, así que ninguno se ejecuta; cuando un controlador no se puede desactivar (su nombre contiene `=`), git no se usa en esa carpeta. Además, `git` se busca solo en `PATH`, nunca en la carpeta analizada (en Windows, de lo contrario, se ejecutaría un `git.exe` incluido en el proyecto).

## Los archivos de fuera del proyecto nunca se leen ni se escriben

El análisis lee solo archivos normales dentro de la carpeta analizada. Un enlace simbólico se sigue solo cuando su destino también está dentro de la carpeta; un enlace que sale de ella (a `~/.ssh/id_rsa`, a `/proc/self/environ` con los secretos de la canalización) se omite con una advertencia de seguridad, de modo que su contenido no puede llegar al informe, ni siquiera con `--include-sources`. Los informes de cobertura, pruebas y linters que coinciden con la configuración siguen la misma regla, y las rutas de archivo escritas en ellos también deben estar dentro del proyecto.

La escritura sigue la misma regla en un proyecto que no es de confianza. La carpeta de salida de su configuración (`output.dir`), una carpeta `.qualis` o `.qualis/history` incluida en el repositorio como enlace y `dependencies.cacheDir` deben llevar al interior del proyecto:

- una carpeta de salida que lleva fuera detiene el análisis antes de que se escriba nada (código de salida 2): elige tú la carpeta con `--output <dir>`, o pasa `--trust`;
- una carpeta de caché que lleva fuera se sustituye por la predeterminada, con una advertencia de seguridad.

## Qué envía la comprobación de dependencias

La [comprobación de dependencias](dependencies.html) envía los nombres y las versiones de los paquetes a OSV.dev, GitHub Advisory Database y NVD. Los paquetes que vienen de un registro privado nunca se envían: aquellos cuya URL `resolved` en el lockfile no es la del registro público de npm, y aquellos cuyo scope (o la carpeta entera) `.npmrc` o `.yarnrc.yml` dirige a otro registro. Una nota los enumera. Define `dependencies.privatePackages` como `"check"` para enviarlos de todos modos, indica otros nombres en `dependencies.exclude` o desactiva la comprobación con `--no-dependencies`.

- El token de GitHub (`GITHUB_TOKEN`, `GH_TOKEN`, `QUALIS_GITHUB_TOKEN`) se envía solo a la API de GitHub: un enlace de paginación que apunta a otro host no se sigue. Un token que GitHub rechaza se descarta en esa ejecución, con una advertencia, y se usa la API anónima.
- El texto de los avisos se muestra como texto sin formato (se eliminan las secuencias de escape del terminal) y solo se conservan los enlaces `https://`.

## Analizar pull requests en la CI

- Ejecuta el análisis en un trabajo sin secretos y con un token de solo lectura, con `on: pull_request` en GitHub. Nunca hagas checkout del código de la pull request en un workflow `pull_request_target` ni en ningún trabajo que tenga secretos: la compilación y las pruebas de la pull request ejecutan su código, haga lo que haga Qualis.
- Ejecuta las pruebas en un paso propio, con los comandos de tu workflow, y pasa los informes a Qualis (`--tests`, `--coverage`). No confíes en `tests.run` de la configuración de la pull request: un fork puede cambiarla. No definas `--trust` ni `QUALIS_TRUST` en pull requests de forks.
- Instala la CLI desde la canalización (con una versión fijada) y no desde el lockfile de la propia pull request cuando esta pueda venir de un fork: `npm ci` con el lockfile de un fork ya ejecuta código elegido por el fork.
- `--include-sources` copia los archivos analizados en el informe. Publica esos informes solo donde se pueda leer el código fuente.

## La UI web

Qualis UI no tiene inicio de sesión: muestra los proyectos de sus carpetas, y su código, a cualquiera que pueda acceder a ella. No escribe nada. Por eso:

- Escucha en `127.0.0.1` de forma predeterminada (`qualis-ui start`, `pnpm ui`). Escuchar en otra dirección (`--host 0.0.0.0`, `QUALIS_HOST`) da el mismo acceso a toda la red.
- Solo responde a peticiones para `localhost`, una dirección de loopback o IP, o un nombre incluido en `QUALIS_ALLOWED_HOSTS`. Esto impide el DNS rebinding, en el que una página web hace que su propio nombre apunte a tu ordenador para leer la UI.
- Las peticiones que no son de lectura deben venir del propio origen de la UI, así que otra página web no puede enviarlas (cross-site request forgery).
- Solo ejecuta sus propios scripts (una Content-Security-Policy con un nonce por petición). Los documentos de las [evidencias de cumplimiento](compliance-evidence.html) vienen del proyecto, así que se muestran en un marco que no ejecuta ningún script ni carga nada.
- Otro sitio no puede mostrar sus páginas en un marco.
- `pnpm ui` en una copia del repositorio vuelve a compilar la UI cuando sus fuentes son más recientes que la compilación, para no servir una antigua sin estas protecciones.

Detrás de un proxy inverso o con un nombre de host propio (la imagen de Docker en un servidor), define `QUALIS_ALLOWED_HOSTS` con ese nombre y protege la UI con la autenticación del proxy si puede acceder a ella alguien más que tú.

## Límites

Las reglas de seguridad son sintácticas: encuentran llamadas y patrones peligrosos, sin seguir los datos desde donde entran en el programa hasta donde se usan. Una calificación de seguridad A significa que no se encontró ninguno de estos patrones, no que el código sea seguro. Usa también una herramienta SAST específica cuando la seguridad sea importante.

## Informar de una vulnerabilidad

Consulta [SECURITY.md](https://github.com/CERTIFIE/qualis/blob/main/SECURITY.md).
