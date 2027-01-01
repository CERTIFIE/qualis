---
title: Analizar un repositorio
description: Prepara un repositorio, ejecuta qualis analyze y lee los resultados en la terminal y en la carpeta .qualis.
source: 2b5c5e9d44dca54e
---
Esta página lleva un repositorio desde su primer análisis hasta unos resultados que puedes usar. Todas las opciones están en [Línea de comandos](cli.html).

## Preparar el repositorio

Qualis funciona sin configuración: encuentra los lenguajes por la extensión de los archivos y omite los archivos ignorados por git. Aun así, conviene dar una vez un pequeño paso en la raíz del repositorio: crea un archivo de configuración, para cambiar más adelante el quality gate, los archivos analizados, las reglas o los [plugins](add-plugins.html):

```bash
qualis init
```

Escribe `qualis.config.json` con el quality gate predeterminado, las ubicaciones habituales de los informes de cobertura y de pruebas y la salida SARIF, y nunca sobrescribe un archivo existente. En un repositorio git también añade la carpeta de resultados, `.qualis/`, al `.gitignore`, porque cada análisis la reescribe. Si no usas `qualis init`, añade tú esa línea. Cada ajuste se describe en [Configuración](configuration.html).

Si Qualis es una [dependencia de desarrollo](installation.html#or-add-it-to-a-project) del proyecto, añade también un script:

```json title="package.json"
{
  "scripts": {
    "analyze": "qualis analyze"
  }
}
```

Las opciones se añaden al final del script: `pnpm analyze --issues`, o con npm `npm run analyze -- --issues`.

## Ejecutar el análisis

Ejecuta `qualis analyze` en la raíz del repositorio, o indica la carpeta:

```bash
cd ~/projects/my-app
qualis analyze
```

Qualis encuentra los lenguajes por la extensión de los archivos (TypeScript, JavaScript, C# y Ruby con los plugins incluidos), omite los archivos ignorados por git y analiza el resto. La primera ejecución no necesita configuración.

## Leer el resumen

El comando muestra primero el quality gate y después las calificaciones, la cobertura, las duplicaciones y la complejidad:

```text title="Terminal"
my-app  1 files, 12 lines of code, 813 ms

Quality gate "Qualis default": PASSED
  – issues (new code) = no data  fails when > 0
  – coverage (new code) = no data  fails when < 80
  ✓ failedFiles (overall) = 0  fails when > 0

Overall code
  Security        D  1 vulnerabilities
  Reliability     C  1 bugs
  Maintainability A  0 code smells, debt 0min (0%)
  Coverage        –  no coverage report
  Duplications     0.0%  0 blocks, 0 lines

Complexity
  Cyclomatic      5 total, 2.5 avg/function, max 4
  Cognitive       7 total, 3.5 avg/function, max 7
  Most complex functions:
      4  total  src/app.ts:1

Report: .qualis/report.json
Report: .qualis/history/20261105T204734603Z.json
```

- Una condición del gate muestra **✓** cuando se cumple, **✗** cuando no y **–** cuando no hay datos. Las condiciones sobre el código nuevo no tienen datos en la rama predeterminada, donde nada es nuevo, ni sin git; consulta [Código nuevo](new-code.html).
- Las calificaciones van de la A (la mejor) a la E. [Calificaciones y deuda técnica](ratings.html) explica cómo se calculan.
- La última lista es la de las [variables de entorno](environment-variables.html) que lee el código, con las que añade el código nuevo: asegúrate de que todas tengan un valor antes de desplegar.
- El código de salida comunica el resultado a los scripts: `0` el gate se superó, `1` no se superó, `2` el análisis no pudo ejecutarse.

## Ver las incidencias

Añade `--issues` para mostrar todas las incidencias, una por línea, con su posición, gravedad, mensaje y regla:

```bash
qualis analyze --issues
```

```text title="Terminal"
src/app.ts:11:18  critical Do not hard-code the value of "password"; load it from the environment or a secret store.  typescript:no-hardcoded-credentials
src/app.ts:12:32  major    Await this promise or handle its rejection with .catch().  typescript:no-floating-promises
```

Cada regla está documentada, con la fuente oficial de la que procede, en [Reglas](rules/index.html). Para enumerar las reglas activas de tu proyecto, ejecuta `qualis rules`. Para silenciar una incidencia en su sitio, o desactivar una regla, consulta [Configuración](configuration.html).

## Los resultados en .qualis

Cada análisis escribe en la carpeta `.qualis/` del repositorio:

| Archivo | Contenido |
|---|---|
| `.qualis/report.json` | El último análisis: quality gate, medidas, archivos, incidencias, reglas, duplicaciones, pruebas. |
| `.qualis/history/<timestamp>.json` | Una copia de cada análisis reciente, incluido el último; se conservan los 20 más nuevos (`--history`). |
| `.qualis/report.sarif` | SARIF 2.1.0, cuando `sarif` está entre los formatos (`--format json,sarif`, o la configuración que escribe `qualis init`). |

Qué hacer con ellos:

- **Crea tus propias páginas o herramientas.** `report.json` sigue un [JSON Schema publicado](report-format.html), con tipos de TypeScript en `@qualis/schema`; `qualis validate` comprueba un archivo con él.
- **Explóralos en Qualis UI.** [Instala Qualis UI](ui-install.html) y [conecta el repositorio](web-ui.html): lee `.qualis/` en cada visita, así que cada análisis nuevo aparece solo.
- **Muéstralos en el code scanning.** Sube `report.sarif` a GitHub o Azure DevOps (consulta [Integración en la CI](ci.html)).

## Añadir la cobertura y los resultados de las pruebas

Qualis no ejecuta tus pruebas: lee los informes que escribe el programa que las ejecuta. Lanza primero las pruebas con cobertura y después analiza:

```bash tab=Node.js
npx vitest run --coverage --coverage.reporter=lcov --reporter=junit --outputFile=reports/junit.xml
qualis analyze --coverage coverage/lcov.info --tests reports/junit.xml
```

```bash tab=.NET
dotnet test --logger trx --collect "XPlat Code Coverage;Format=opencover"
qualis analyze --coverage "**/coverage.opencover.xml" --tests "**/*.trx"
```

Los informes de cobertura pueden ser LCOV, Cobertura, OpenCover, JaCoCo, Clover o perfiles de cobertura de Go; los de pruebas, JUnit XML o TRX. `--coverage` y `--tests` se pueden repetir y aceptan patrones glob; ponlos en `qualis.config.json` para no repetirlos. Los archivos fuente que faltan en el informe de cobertura cuentan como no cubiertos: consulta [Cobertura y pruebas](coverage-and-tests.html).

## Comparar con una rama

En una rama de trabajo, Qualis compara el código con la rama de la que partió y aplica las condiciones del gate sobre el código nuevo solo a las líneas modificadas. La referencia se detecta automáticamente; indícala cuando la detección no sea la que quieres:

```bash
qualis analyze --new-code origin/main
```

## Ejecutarlo en la CI

El código de salida detiene la pipeline cuando el gate no se supera. Escribe SARIF para mostrar las incidencias en el code scanning de GitHub o Azure DevOps:

```bash
qualis analyze --format json,sarif
```

[Integración en la CI](ci.html) tiene pipelines completas para GitHub Actions y Azure DevOps.
