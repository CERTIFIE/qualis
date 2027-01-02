---
title: Configuración
description: El archivo qualis.config.json: archivos, plugins, reglas, informes, código nuevo, quality gate y salida.
source: cb008c5ea880f786
---
Qualis lee `qualis.config.json` (o `.qualis.json`) de la raíz del proyecto. Todos los campos son opcionales; `qualis init` escribe un archivo inicial. El archivo se valida con [config.schema.json](schemas/config.schema.json), y un archivo no válido detiene el análisis con código de salida 2.

```json title="qualis.config.json"
{
  "$schema": "{{site-url}}schemas/config.schema.json",
  "project": { "key": "shop", "name": "Shop" },
  "exclude": ["**/generated/**"],
  "coverage": { "reports": ["coverage/lcov.info"] },
  "tests": { "run": "npm test", "reports": ["reports/junit.xml"] },
  "newCode": { "reference": "auto" },
  "rules": {
    "typescript:strict-equality": "off",
    "typescript:cognitive-complexity": { "params": { "max": 20 } }
  },
  "output": { "dir": ".qualis", "formats": ["json", "sarif"] }
}
```

## De qué está hecho un proyecto

Qualis mira los paquetes, los archivos y el código, sin las pruebas, y da al proyecto las etiquetas que le corresponden. Están en el informe, en el terminal y en la [interfaz web](web-ui.html); una solución tiene las de todos sus proyectos.

| Etiqueta | Cuándo |
|---|---|
| `frontend` | Páginas y estilos: un framework para páginas como React o Blazor, vistas (`.cshtml`, `.erb`, `.tsx`…), hojas de estilo. |
| `backend` | Un servidor: Express, Fastify, NestJS, ASP.NET Core, Rails y similares, rutas de Next.js, un `createServer()`. |
| `api` | Un backend que también pueden llamar programas de terceros, y no solo sus propias páginas. Basta una de estas cosas: lee la clave de API de quien llama, da tokens a otras aplicaciones, recibe webhooks o responde a las páginas de cualquier sitio. Una descripción OpenAPI cuenta solo junto con direcciones con versión (`/v1/…`), porque muchos servidores describen sus funciones para sus propias páginas. |
| `database` | Un controlador o un ORM, migraciones, un esquema o archivos `.sql`. |

Las reglas de seguridad sobre las API no dependen de las etiquetas: se aplican a todos los servidores. Quién llama a una API no siempre está escrito en el código: cuando falta una etiqueta o es incorrecta, establécelas todas a mano. La lista sustituye lo que encuentra Qualis, y `[]` significa ninguna:

```json
{ "project": { "tags": ["backend", "api", "database"] } }
```

## Varios proyectos

En una carpeta que contiene varios proyectos (un monorepo con workspaces, una solución .NET con varios `.csproj`), el archivo de la raíz dice cómo analizarla. Consulta [Varios proyectos en una carpeta](several-projects.html).

| Campo | Significado |
|---|---|
| `layout` | `"project"`: un informe para toda la carpeta. `"solution"`: un informe por cada proyecto detectado. |
| `solution.name` | Nombre de la solución (predeterminado: el `.sln`, el nombre del `package.json` de la raíz o el nombre de la carpeta). |
| `solution.projects` | Carpetas miembro o globs relativos a la raíz (`packages/*`, `!packages/docs`); predeterminado: los proyectos detectados. Una sección `solution` implica `"layout": "solution"`. |
| `extends` | `false` en el archivo de un miembro: ignora los ajustes de la raíz. Si no, un miembro usa la configuración de la raíz, con la suya por encima. |

## Archivos

| Campo | Predeterminado | Significado |
|---|---|---|
| `include` | `["**/*"]` | Patrones glob de los archivos que se analizan, relativos a la raíz del proyecto. |
| `exclude` | `[]` | Patrones adicionales que se omiten. |
| `respectGitignore` | `true` | Dentro de un árbol de trabajo de git solo se consideran los archivos que git sigue o no ignora. |

Estos patrones se excluyen siempre: `node_modules`, `.git`, `.qualis`, `dist`, `out`, `obj`, `*.min.js`, `*.Designer.cs`, `*.g.cs`, `*.g.i.cs`, `vendor/bundle`, `db/schema.rb`. Los archivos de más de 2 MB se omiten y se enumeran en los diagnósticos del informe. Un archivo solo se analiza si un plugin gestiona su extensión.

Las carpetas llamadas `bin`, `build` y `coverage` pueden contener código fuente o lo que escriben las herramientas, así que Qualis examina cada una. Analiza la carpeta cuando git rastrea archivos en ella, o cuando no está en la raíz del proyecto ni junto a un manifiesto (`package.json`, `*.csproj`, `Gemfile`…), como `src/coverage`. Fuera de git solo vale el segundo caso. En estas carpetas, los source maps, los ensamblados (`*.dll`) y los informes de cobertura (`lcov.info`…) indican una salida: lo que está junto a ellos o por debajo se omite, también cuando está en el repositorio. Para omitir otra salida que guardes en git, como un bundle sin source maps, añádela a `exclude`.

### Código de pruebas

`tests.sources` enumera los patrones glob del código de pruebas. Los archivos de pruebas se analizan y aparecen en el informe (`"test": true`), pero quedan fuera de las medidas de tamaño, complejidad, duplicación y cobertura, y sus líneas no cuentan en la ratio de deuda. Su tamaño se indica aparte en `measures.overall.testCode`.

| Campo | Predeterminado | Significado |
|---|---|---|
| `tests.sources` | `**/*.test.*`, `**/*.spec.*`, `**/*.cy.*`, `**/__tests__/**`, `**/__mocks__/**`, `**/test/**`, `**/tests/**`, `**/e2e/**`, `**/cypress/**`, `**/*.Tests/**`, `**/*.UnitTests/**`, `**/*.IntegrationTests/**`, `**/*Tests.cs`, `**/spec/**/*.rb`, `**/*_spec.rb`, `**/*_test.rb` | Patrones del código de pruebas. Sustituye la lista predeterminada; `[]` trata todos los archivos como código de producción. |

Los valores predeterminados dejan fuera carpetas como `testing/`, que pueden contener utilidades de pruebas pero también código de producción (una página de documentación, una biblioteca `*.Testing` que se distribuye a los usuarios). Añádelas cuando sean código de pruebas:

```json
{ "tests": { "sources": ["**/*.test.*", "**/tests/**", "packages/indexer/src/testing/**"] } }
```


Cada regla tiene un **ámbito**: `main` (código de producción), `test` (código de pruebas) o `all`. Las reglas que no declaran ninguno se aplican a todo el código cuando detectan bugs, y solo al código de producción en los demás casos: las convenciones de nombres, los límites de complejidad y los hotspots de seguridad rara vez tienen sentido en las pruebas, mientras que un bug en una prueba hace que la prueba sea incorrecta. Las incidencias del código de pruebas cuentan en los totales y las calificaciones como cualquier otra. El catálogo de reglas muestra el ámbito de cada una; `scope` en la configuración de la regla lo cambia.

## Plugins

`plugins` enumera los plugins que se cargan y sustituye la lista predeterminada. Consulta [Añadir plugins](add-plugins.html) para ver los plugins incluidos, sus opciones y cómo añadir otros.

## Reglas

Cada clave de `rules` es el id de una regla. El valor es uno de estos:

| Valor | Efecto |
|---|---|
| `"off"` | Desactiva la regla. |
| `"on"` | Activa la regla con su gravedad predeterminada. |
| `"blocker"` … `"info"` | Activa la regla con esta gravedad. |
| `{ "enabled", "severity", "params", "exclude", "scope" }` | Forma completa: `params` define los parámetros de la regla, `exclude` enumera los patrones glob de los archivos a los que no se aplica y `scope` (`main`, `test` o `all`) el código al que se aplica (consulta [Código de pruebas](#test-code)). |

```json
{
  "rules": {
    "csharp:no-hardcoded-credentials": { "exclude": ["samples/**"] },
    "typescript:no-unsafe-html-sink": { "scope": "all" },
    "typescript:too-many-parameters": { "severity": "minor", "params": { "max": 5 } }
  }
}
```

Los id de reglas y los parámetros desconocidos se indican como advertencias en los diagnósticos del informe. Las reglas de los informes importados (`external:<tool>:<rule>`, consulta [Incidencias externas](external-issues.html)) aceptan los mismos ajustes, excepto `params`. El [catálogo de reglas](rules/index.html) enumera cada regla con sus parámetros.

Algunas reglas están desactivadas de forma predeterminada, porque su utilidad depende del proyecto: los textos escritos muchas veces (`typescript:repeated-text`, `csharp:repeated-text`, `ruby:repeated-text`), los números sin nombre (`eslint:no-magic-numbers`, `eslint:ts-no-magic-numbers`, `csharp:magic-number`, `ruby:magic-number`), la salida por la consola (`eslint:no-console`, `csharp:console-output`), las cabeceras de seguridad que un servidor no envía (`typescript:missing-security-headers`, `csharp:missing-security-headers`) y jQuery donde basta el lenguaje (`typescript:jquery-native-equivalent`). Se activan con `"on"`, o con parámetros:

```json
{
  "rules": {
    "csharp:magic-number": "on",
    "typescript:repeated-text": { "enabled": true, "params": { "max": 5 } }
  }
}
```

Algunas reglas de los paquetes de reglas **sustituyen** a una regla equivalente de Qualis: por ejemplo, `roslyn:ca5351` sustituye a `csharp:no-weak-hash`, y `eslint:no-eval` sustituye a `typescript:no-eval`. La regla sustituida no se ejecuta mientras la que la sustituye esté activada y su paquete se haya podido ejecutar (un paquete Roslyn sin .NET deja en su sitio las reglas de C#). Escribir la regla sustituida en `rules` conserva ambas. Los diagnósticos del informe enumeran cada sustitución.

### Decide el linter del proyecto

Un equipo que configuró un linter eligió sus reglas. Cuando el proyecto analizado tiene una configuración de ESLint, Oxlint o de los analizadores de .NET, cada regla de Qualis que detecta el mismo problema que una de ellas sigue el ajuste del linter, salvo que `rules` la defina:

| El linter define la regla equivalente como | La regla de Qualis |
|---|---|
| `off` (ESLint `0`, Oxlint `allow`, .NET `none` o `silent`) | No se ejecuta. |
| `error` (ESLint `2`, Oxlint `deny`, .NET `error`) | Se ejecuta, con gravedad `major` o la suya propia si es mayor. |
| `warn` (ESLint `1`, .NET `warning`) | Se ejecuta, con gravedad `minor` o la suya propia si es menor. |
| .NET `suggestion` | Se ejecuta, con gravedad `info`. |
| Nada | Conserva sus valores predeterminados. |

Una regla de Qualis desactivada de forma predeterminada se ejecuta cuando el linter activa su equivalente. Cuando una regla tiene varias equivalentes (`no-unused-vars` y `@typescript-eslint/no-unused-vars`), prevalece el ajuste más alto. La página de cada regla en el [catálogo de reglas](rules/index.html) enumera sus equivalentes, y un valor en `rules` prevalece siempre sobre el linter.

Qualis busca estos archivos en la carpeta del proyecto:

| Linter | Se lee sin ejecutar código | Se lee solo cuando el proyecto es [de confianza](security.html) |
|---|---|---|
| ESLint | `.eslintrc.json`, `.eslintrc`, `eslintConfig` en `package.json` (las `rules` que definen) | `eslint.config.js` (`.mjs`, `.cjs`, `.ts`, `.mts`, `.cts`), `.eslintrc.js`, `.eslintrc.cjs`: el ESLint instalado en el proyecto calcula sus reglas, presets incluidos |
| Oxlint | `.oxlintrc.json` | `oxlint.config.ts` (y `.js`, `.mjs`…): `oxlint --print-config` del proyecto |
| Analizadores de .NET | `dotnet_diagnostic.<id>.severity` en `.editorconfig`, luego `.globalconfig` | |

Cuando el proyecto no es de confianza, o una configuración no se puede leer, Qualis no conoce sus ajustes: las reglas de Qualis que se solapan con ella no se ejecutan, y una advertencia en los diagnósticos del informe dice cuántas. Ejecuta con `--trust` o importa el informe del propio linter con [`--external`](external-issues.html).

### Suprimir una incidencia

Cuando una incidencia es una excepción deliberada, escribe una directiva en un comentario, con el motivo después de `--`:

```ts
// qualis-ignore-next-line typescript:no-weak-hash -- ETag only, not a security use
const etag = createHash("md5").update(body).digest("hex");

const data = eval(trusted); // qualis-ignore-line typescript:no-eval -- input built above
```

| Directiva | Ámbito |
|---|---|
| `qualis-ignore-line [rule-id …]` | La línea del comentario. |
| `qualis-ignore-next-line [rule-id …]` | La línea posterior al comentario. |
| `qualis-ignore-file [rule-id …]` | Todo el archivo. |

Sin id de reglas, la directiva se aplica a todas. Es preferible indicar el id de la regla, para que se siga informando de los problemas nuevos en la misma línea.

## Informes

| Campo | Significado |
|---|---|
| `coverage.reports` | Patrones glob de archivos LCOV, Cobertura XML, OpenCover XML, JaCoCo XML, Clover XML o perfiles de cobertura de Go. Consulta [Cobertura y pruebas](coverage-and-tests.html). |
| `coverage.missingFiles` | `"uncovered"` (predeterminado) cuenta como no cubiertos los archivos fuente que ningún informe menciona, en los lenguajes presentes en los informes; `"ignore"` los deja fuera. |
| `coverage.exclude` | Archivos de los que no se espera cobertura, además del código de pruebas (predeterminado: archivos `*.d.ts` y `*.config.*`). Sustituye la lista predeterminada. |
| `tests.run` | Línea de comandos, o lista de ellas, que se ejecuta en el shell del sistema desde la raíz del proyecto antes del análisis, por ejemplo `"dotnet test --logger trx"` o `["npm test", "pytest --junitxml=reports/pytest.xml"]`. Un comando que falla es una advertencia; el análisis continúa. Solo se ejecuta cuando el proyecto es de confianza (`--trust`, consulta [Modelo de seguridad](security.html)). Consulta [Ejecutar las pruebas antes del análisis](coverage-and-tests.html#run-the-tests-before-the-analysis). |
| `tests.timeoutMinutes` | Límite de tiempo de cada comando de `tests.run`, en minutos (60 de forma predeterminada). Un comando que siga en ejecución entonces se detiene junto con todos los procesos que inició y se indica como advertencia; el análisis continúa. |
| `tests.reports` | Patrones glob de archivos JUnit XML o TRX de Visual Studio. |
| `externalIssues.reports` | Patrones glob de informes SARIF 2.1.0 o ESLint JSON de otros linters y analizadores. Consulta [Incidencias externas](external-issues.html). |
| `externalIssues.types` | Tipo de incidencia por id de regla externa (`external:<tool>:<rule>`, `*` coincide con cualquier texto). Predeterminado: code smell, u hotspot de seguridad para las reglas que la herramienta etiqueta como de seguridad. |
| `externalIssues.dotnetErrorLogs` | Lee el registro de errores de compilación (SARIF) de cada `.csproj` y `.vbproj` para los archivos de ese proyecto (`true` de forma predeterminada). Consulta [Registros de errores de compilación de .NET](external-issues.html#net-build-error-logs). |
| `externalIssues.effortMinutes` | Esfuerzo de corrección de una incidencia externa, en minutos (5 de forma predeterminada). |
| `dependencies.enabled` | Comprueba si las versiones fijadas de los paquetes tienen vulnerabilidades conocidas (`true` de forma predeterminada). Consulta [Dependencias vulnerables](dependencies.html). |
| `dependencies.sources` | Bases de datos de avisos: cualquiera de `osv`, `github`, `nvd` (las tres de forma predeterminada). |
| `dependencies.offline` | Usa solo la caché de avisos (`false` de forma predeterminada). |
| `dependencies.cacheDir`, `dependencies.cacheHours` | Carpeta de caché (la del usuario de forma predeterminada; `null` la desactiva) y duración de una respuesta (24 horas de forma predeterminada). En un proyecto que no es de confianza, una carpeta fuera del proyecto se sustituye por la predeterminada. |
| `dependencies.privatePackages` | `skip` (predeterminado): los paquetes de un registro privado no se envían a las bases de datos de avisos y se enumeran en una nota; `check`: se envían también. |
| `dependencies.timeoutSeconds` | Límite de tiempo de cada fuente (120 de forma predeterminada). |
| `dependencies.exclude` | Nombres de paquetes (globs) que nunca se envían a las fuentes. |
| `dependencies.ignore` | Vulnerabilidades aceptadas: `{ "id", "reason", "package"?, "until"? }`. |

Las opciones de línea de comandos `--coverage`, `--tests`, `--run-tests` y `--external` sustituyen estas listas; `--no-run-tests` omite `tests.run`.

## Código nuevo

`newCode.reference` define la referencia de git con la que se compara el código nuevo: `"auto"` (predeterminado), una rama, etiqueta o commit como `"origin/main"`, o `null` para desactivar la detección. Consulta [Código nuevo](new-code.html).

## Duplicaciones

| Campo | Predeterminado | Significado |
|---|---|---|
| `duplication.enabled` | `true` | Activa o desactiva la detección de duplicaciones. |
| `duplication.minTokens` | `100` | Longitud mínima de un bloque duplicado, en tokens. |
| `duplication.minLines` | `10` | Número mínimo de líneas que debe abarcar un bloque. |
| `duplication.exclude` | `[]` | Archivos que se analizan, pero en los que no se buscan duplicaciones. |

## Quality gate y calificaciones

`qualityGate` define el gate (consulta [Quality gate](quality-gate.html)). `ratings.developmentCostMinutesPerLine` (30 de forma predeterminada) y `ratings.maintainabilityThresholds` (`[5, 10, 20, 50]` de forma predeterminada) ajustan la calificación de mantenibilidad (consulta [Calificaciones y deuda técnica](ratings.html)).

## Umbrales

Todos los umbrales que Qualis aplica de forma predeterminada y dónde cambiarlos. Los valores siguen los que usan la mayoría de las herramientas de análisis de código.

| Umbral | Predeterminado | Se cambia con |
|---|---|---|
| Complejidad cognitiva de una función | 15 | `rules["typescript:cognitive-complexity"].params.max`, `rules["csharp:cognitive-complexity"].params.max`, `rules["ruby:cognitive-complexity"].params.max` |
| Complejidad ciclomática de una función (regla desactivada de forma predeterminada) | 10 | `rules["typescript:function-complexity"].params.max`, `rules["csharp:function-complexity"].params.max`, `rules["ruby:function-complexity"].params.max` |
| Parámetros de una función | 7 | `rules["typescript:too-many-parameters"].params.max`, `rules["csharp:too-many-parameters"].params.max`, `rules["ruby:too-many-parameters"].params.max` |
| Líneas de código de un archivo | 1000 | `rules["typescript:file-too-long"].params.max`, `rules["csharp:file-too-long"].params.max`, `rules["ruby:file-too-long"].params.max` |
| Bloque duplicado | 100 tokens, 10 líneas | `duplication.minTokens`, `duplication.minLines` |
| Calificación de mantenibilidad: límites de la ratio de deuda de A, B, C, D | 5, 10, 20, 50 % | `ratings.maintainabilityThresholds` |
| Coste de desarrollo de una línea, para la ratio de deuda | 30 min | `ratings.developmentCostMinutesPerLine` |
| Quality gate sobre código nuevo | 0 incidencias nuevas, 0 hotspots de seguridad nuevos, cobertura ≥ 80 %, líneas duplicadas ≤ 3 % | `qualityGate` |
| Quality gate sobre todo el proyecto | calificación de seguridad C o mejor, 0 pruebas fallidas, 0 archivos no analizados | `qualityGate` |

Una prueba del repositorio comprueba esta tabla con los valores predeterminados del código.

## Salida

| Campo | Predeterminado | Significado |
|---|---|---|
| `output.dir` | `.qualis` | Carpeta de los informes, relativa a la raíz del proyecto. |
| `output.formats` | `["json"]` | `json` escribe `report.json`, `sarif` escribe `report.sarif`. |
| `output.includeSources` | `false` | Incluye el contenido de los archivos en `report.json`, para los visores que no tienen acceso al código fuente. |
| `output.history` | `20` | Análisis que se conservan en `<dir>/history`, incluido el último; `0` desactiva el historial. |
