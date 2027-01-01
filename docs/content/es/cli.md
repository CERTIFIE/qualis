---
title: Línea de comandos
description: Comandos y opciones de la CLI qualis.
source: 8c6f00d8a4f47b4e
---
Ejecuta `qualis --help` para ver un resumen de los comandos y `qualis --version` para la versión instalada. [Analizar un repositorio](usage.html) muestra los comandos en acción sobre un proyecto.

## qualis analyze

```bash
qualis analyze [dir] [options]
```

Analiza el proyecto de `dir` (predeterminado: la carpeta actual), escribe los informes y evalúa el quality gate.

Los resultados van siempre a la carpeta `.qualis/` del proyecto (o a `--output`): `report.json` es el último análisis y `history/` guarda una copia con fecha y hora de cada análisis reciente, incluido el último. Esta carpeta es la que importa [Qualis UI](web-ui.html). Mantén `.qualis/` en el `.gitignore` del proyecto: `qualis init` lo añade.

Cuando nada ha cambiado desde el último análisis, `analyze` no lo repite: lo indica, muestra de nuevo ese resultado y termina con su código, sin ejecutar las pruebas. Si el último análisis no superó el quality gate, tampoco lo supera ahora. Nada ha cambiado cuando son iguales: los archivos del repositorio (de la carpeta, fuera de git), el commit y la referencia del código nuevo, la configuración y las opciones, los informes de cobertura, de pruebas y de linters, los paquetes instalados, Qualis y sus plugins. El análisis se hace de todos modos cuando:

- lo pide `--force`, por ejemplo porque las pruebas dependen de algo externo al repositorio;
- se ejecuta en la CI;
- el último tuvo errores, como un comando de pruebas que falló o una base de datos de vulnerabilidades que no respondió;
- las dependencias se comprobaron hace más de [`dependencies.cacheHours`](dependencies.html) horas;
- el informe se modificó o viene de otro equipo: Qualis recuerda sus propios análisis en `~/.config/qualis/analyses/`, fuera del repositorio.

Cuando `dir` contiene varios proyectos (workspaces, varios `.csproj`) y la configuración no dice cómo analizarla, `analyze` lo pregunta en un terminal y termina con 2 en la CI: consulta [Varios proyectos en una carpeta](several-projects.html). Si se analiza como solución, cada proyecto recibe su propio `.qualis/` y la raíz recibe `.qualis/solution.json`.

| Opción | Significado |
|---|---|
| `--as project\|solution` | Un informe para toda la carpeta, o un informe por proyecto. Sustituye `layout`/`solution` de la configuración en esta ejecución. |
| `--projects <globs>` | Los proyectos de la solución, carpetas o globs separados por comas (`packages/*,!packages/docs`). Implica `--as solution`. |
| `-c, --config <file>` | Archivo de configuración (predeterminado: `qualis.config.json` en `dir`). |
| `-o, --output <dir>` | Carpeta de salida (predeterminada: `output.dir`, `.qualis`). |
| `-f, --format <list>` | Formatos separados por comas: `json`, `sarif`. |
| `--new-code <ref>` | Referencia de git con la que se compara el código nuevo. |
| `--no-new-code` | Desactiva la detección de código nuevo. |
| `--coverage <glob>` | Informe de cobertura (LCOV, Cobertura, OpenCover, JaCoCo, Clover o perfil de cobertura de Go). Repetible. |
| `--tests <glob>` | Informe de pruebas (JUnit XML o TRX). Repetible. |
| `--trust` | Confía en el proyecto analizado: ejecuta los comandos `tests.run` de su configuración, carga los plugins que proporciona (por ruta, por comando o instalados en el proyecto) y lee su configuración ejecutable de linters. También `QUALIS_TRUST=1`. Sin esta opción, en un terminal Qualis pregunta antes y recuerda la respuesta; en otros casos omite esos comandos, rechaza esos plugins y desactiva las reglas que decidiría el linter. Consulta [Modelo de seguridad](security.html). |
| `--run-tests <command>` | Comando que se ejecuta en el shell del sistema antes del análisis, normalmente para producir los informes de pruebas y cobertura. Sustituye `tests.run` de la configuración. Repetible. |
| `--no-run-tests` | No ejecuta los comandos `tests.run`. |
| `--external <glob>` | Informe de otro linter o analizador que se importa (SARIF 2.1.0 o ESLint JSON). Repetible. |
| `--include-sources` | Incluye el contenido de los archivos en el informe (solo hace falta para visores sin acceso a la carpeta del proyecto). |
| `--no-dependencies` | No comprueba si las dependencias tienen vulnerabilidades conocidas. |
| `--offline` | Comprueba las dependencias solo con la caché de avisos, sin peticiones de red. |
| `--force` | Repite el análisis aunque nada haya cambiado desde el último. |
| `--history <n>` | Análisis que se conservan en `<output>/history`, incluido el último (predeterminado: `output.history`, 20); `0` desactiva el historial. |
| `--issues` | Muestra todas las incidencias, una por línea, antes del resumen. |
| `--no-fail` | Termina con 0 aunque falle el gate. |
| `--strict` | Las condiciones del quality gate sin datos lo hacen fallar (`qualityGate.onNoData: "fail"` para toda condición sin su propio ajuste). Úsalo en la CI. |
| `--strict-plugins` | Valida con el esquema los resultados de los plugins que se ejecutan en el mismo proceso (los de los plugins de proceso se validan siempre). |
| `-q, --quiet` | Muestra solo los errores. |
| `-v, --verbose` | Muestra los registros y advertencias de los plugins. |

Ejemplos:

```bash
qualis analyze                                   # the current folder
qualis analyze ~/projects/my-app --issues        # another folder, every issue printed
qualis analyze --format json,sarif               # also write .qualis/report.sarif
qualis analyze --coverage "**/coverage.opencover.xml" --tests "**/*.trx"
qualis analyze --run-tests "npm test" --tests reports/junit.xml   # run the tests first
qualis analyze --new-code origin/main            # new code since the merge base with origin/main
qualis analyze --no-fail --quiet                 # write the report, never fail the build
qualis analyze --as solution                     # a monorepo: one report per project
qualis analyze --projects "packages/*"           # only the packages, as a solution
```

## qualis rules

```bash
qualis rules [dir] [--json] [--config <file>]
```

Enumera las reglas de los plugins configurados con su tipo, su gravedad efectiva y si están activadas. `--json` muestra las definiciones completas, referencias incluidas.

## qualis init

```bash
qualis init [dir] [--as project|solution] [--projects <globs>]
```

Escribe un `qualis.config.json` con el quality gate predeterminado y las ubicaciones habituales de los informes. No sobrescribe un archivo existente. Cuando la carpeta contiene varios proyectos hace la [pregunta de proyecto o solución](several-projects.html#the-question) en un terminal y escribe la respuesta; `--as` y `--projects` la responden en la línea de comandos.

En un repositorio git también añade `.qualis/` al `.gitignore` de la carpeta, y crea el archivo si no existe. No toca el archivo cuando un `.gitignore` del repositorio ya ignora la carpeta, o cuando el archivo tiene una línea tuya sobre ella, como `.qualis/history/` o `!.qualis/`. `qualis analyze` hace lo mismo cuando crea `qualis.config.json` para guardar la respuesta sobre [varios proyectos](several-projects.html).

## qualis validate

```bash
qualis validate                       # the report of the current folder
qualis validate path/to/project       # the report of another folder
qualis validate .qualis/report.json   # a report file
```

Comprueba un informe con el esquema publicado, y sus datos con la [huella](report-format.html#fingerprint) que contiene. Útil cuando escribes tus propias herramientas a partir del informe, y para verificar los datos entregados con un documento de [evidencias de cumplimiento](compliance-evidence.html). Termina con `2` cuando el informe no es válido o se modificó después del análisis.

`--fingerprint <sha256>` compara además los datos con una huella que tienes de otra fuente, como la impresa en el documento: quien modifica un informe puede volver a calcular su huella, así que solo esa comparación prueba que los datos son los del documento.

El argumento es opcional y puede ser un archivo de informe o una carpeta (predeterminada: la actual). En una carpeta, Qualis usa `report.json` si la carpeta lo contiene; si no, el `report.json` de la carpeta de salida: `output.dir` del `qualis.config.json` de la carpeta (o del archivo indicado con `--config`) y después `.qualis`. Cuando no encuentra ningún informe, el comando dice dónde buscó y termina con `2`.

En la raíz de una [solución](several-projects.html) (una carpeta con `.qualis/solution.json` y sin informe propio, o configurada como solución), `validate` comprueba `solution.json` y el último informe de cada proyecto, y termina con `2` cuando alguno falta o no es válido.

## qualis evidence

```bash
qualis evidence                       # from the report of the current folder
qualis evidence path/to/project       # from the report of another folder
```

Escribe un documento para un cliente o un auditor a partir del último análisis, en HTML y PDF, con la huella de sus datos. Consulta [Evidencias de cumplimiento](compliance-evidence.html). Encuentra el informe como `qualis validate`; en la raíz de una [solución](several-projects.html) escribe un documento por proyecto.

| Opción | |
|---|---|
| `-c, --config <file>` | Archivo de configuración que indica dónde está el informe. |
| `-o, --output <dir>` | Carpeta en la que escribir (predeterminada: `evidence/<start of the fingerprint>/` junto al informe). No para una solución. |
| `-f, --format <list>` | `html`, `pdf` o ambos (predeterminado: `html,pdf`). |
| `--template <file>` | Tu propia plantilla HTML. |
| `--issues` | Añade la lista de todas las incidencias. |
| `--estimate` | Añade el [coste estimado de reconstrucción](compliance-evidence.html#estimated-rebuilding-cost). |
| `--day-rate <usd>` | Tarifa diaria de la estimación, en dólares (predeterminada: `500`). Implica `--estimate`. |

Termina con `0` cuando los documentos se han escrito, sea cual sea el resultado del quality gate, y con `2` cuando alguno no se pudo escribir: no hay informe, el informe se modificó después del análisis o lo escribió una versión sin huellas, o no hay navegador para el PDF.

## qualis result

```bash
qualis result                 # the latest analysis of the current folder
qualis result path/to/project
qualis result --json
```

Muestra el resultado del último análisis sin volver a ejecutarlo: el quality gate con sus condiciones y el mismo resumen que `qualis analyze`. Encuentra el informe igual que `qualis validate`. En la raíz de una [solución](several-projects.html) muestra el resumen de la solución a partir del último informe de cada proyecto (con `--json`, una entrada por proyecto); termina con `1` cuando el gate de un proyecto no se supera y con `2` cuando un proyecto no tiene informe.

| Opción | Efecto |
|---|---|
| `-c, --config <file>` | Archivo de configuración usado para encontrar `output.dir`. |
| `--issues` | Muestra todas las incidencias. |
| `--json` | Muestra el proyecto, el análisis, el quality gate, las medidas y las variables de entorno en JSON. |
| `--no-fail` | Termina con `0` aunque el quality gate no se supere. |

Termina con `1` cuando el quality gate del análisis no se supera, de modo que un paso de la CI puede comprobar un informe escrito por un paso anterior.

## qualis ui

```bash
qualis ui [dir...] [options]
```

Inicia [Qualis UI](ui-install.html#with-npm) con los proyectos de estas carpetas (predeterminada: la carpeta actual); la UI solo las lee. Ejecuta `qualis-ui start` del paquete `{{npm-scope}}/qualis-ui`, que se instala aparte: `npm install --global {{npm-scope}}/qualis-ui`. Las opciones son las de `qualis-ui start`.

## qualis trust

```bash
qualis trust list
qualis trust revoke [dir]
```

`list` muestra las respuestas a la pregunta de confianza que se han recordado para ti, con su fecha y carpeta; `revoke` olvida la respuesta de una carpeta (predeterminada: la actual), de modo que el siguiente análisis vuelve a preguntar. Consulta [Modelo de seguridad](security.html#code-from-the-analysed-project-runs-only-when-you-trust-it).

## qualis plugin check

```bash
qualis plugin check <module>
qualis plugin check --command <program> [args...]
```

Para autores de plugins: carga el plugin, un módulo por su ruta o nombre de paquete o un programa con sus argumentos, ejecuta los ejemplos de cada regla y comprueba cada resultado con el contrato (consulta [La comprobación del contrato](language-plugins.html#3-the-contract-check)). Termina con `0` cuando el plugin cumple el contrato, `1` cuando no lo cumple y `2` si los argumentos son incorrectos. El plugin se ejecuta: comprueba solo tu propio código.

## Códigos de salida

`0` el gate se superó (o `--no-fail`), `1` el gate no se superó, `2` se produjo un error. Para una solución: `1` cuando el gate de algún proyecto no se supera, `2` cuando un proyecto no se pudo analizar, o cuando la carpeta contiene varios proyectos y nada indica cómo analizarla.
