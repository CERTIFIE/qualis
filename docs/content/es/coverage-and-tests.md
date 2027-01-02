---
title: Cobertura y pruebas
description: Importa la cobertura de código (LCOV, Cobertura, OpenCover, JaCoCo, Clover, Go) y los resultados de las pruebas (JUnit XML, TRX).
source: fc96eb2e6a6ed3fb
---
Qualis lee los informes que produce tu ejecutor de pruebas. Configúralos con `coverage.reports` y `tests.reports` (patrones glob) o con `--coverage` y `--tests`. Qualis también puede ejecutar las pruebas antes del análisis, con los comandos indicados en [`tests.run`](#run-the-tests-before-the-analysis).

## Ejecutar las pruebas antes del análisis

`tests.run` contiene una línea de comandos, o una lista de ellas, que `qualis analyze` ejecuta antes de leer ningún informe. Los comandos no dependen de la herramienta: Qualis pasa cada uno al shell del sistema (`/bin/sh` en Linux y macOS, `cmd.exe` en Windows), exactamente como lo escribirías en un terminal, así que sirve cualquier ejecutor de pruebas y está disponible la sintaxis del shell (`&&`, tuberías, redirecciones, variables).

```json title="qualis.config.json"
{
  "tests": {
    "run": [
      "dotnet test --logger trx --collect \"XPlat Code Coverage\"",
      "npm test -- --coverage"
    ],
    "reports": ["**/*.trx", "reports/junit.xml"]
  },
  "coverage": { "reports": ["**/coverage.cobertura.xml", "coverage/lcov.info"] }
}
```

- Los comandos se ejecutan en la raíz del proyecto (la carpeta analizada), uno tras otro, en el orden de la lista. Para detenerse en el primer fallo, escríbelos como un solo comando unido con `&&`.
- Su salida se muestra en el terminal a medida que se escribe (en stderr, para que stdout contenga solo el resumen), cada una precedida por `$ <command>`. `--quiet` la oculta.
- Un comando que falla, normalmente porque fallaron algunas pruebas, **no** detiene el análisis: Qualis registra una advertencia en `diagnostics` del informe, con el código de salida y las últimas líneas de la salida, ejecuta los comandos siguientes y luego lee los informes que escribieron. Las pruebas fallidas se cuentan a partir de los informes y hacen fallar el quality gate predeterminado (`testFailures`), así que la compilación se detiene igualmente por el motivo correcto y el informe muestra qué pruebas fallaron. Un programa que no se encuentra falla del mismo modo (código de salida 127 con `/bin/sh`).
- Ejecutar primero las pruebas también actualiza lo que el análisis lee además de los informes de pruebas y cobertura: por ejemplo, `dotnet test` compila los proyectos y reescribe sus [registros de errores de compilación](external-issues.html#net-build-error-logs).
- Después de los comandos, Qualis advierte de cada informe de pruebas o cobertura encontrado por la configuración que sea más antiguo que la ejecución: los comandos no lo reescribieron, así que puede ser de una ejecución anterior.

Los comandos proceden del repositorio, así que solo se ejecutan cuando el proyecto es de confianza: `qualis analyze --trust`, `QUALIS_TRUST=1` o un sí cuando Qualis lo pregunta en un terminal. Si no, se omiten con una advertencia (consulta [Modelo de seguridad](security.html)).

`qualis analyze --no-run-tests` omite los comandos, por ejemplo en una canalización en la que un paso anterior ya ejecutó las pruebas; `--run-tests <command>` (repetible) sustituye la lista en una ejecución.

## Cuando no hay datos

Qualis no ejecuta las pruebas salvo que `tests.run` lo indique y el proyecto sea de confianza: sin un informe, las medidas de pruebas y cobertura quedan vacías. El informe dice entonces por qué en `analysis.missingData.tests` y `analysis.missingData.coverage`, y lo muestran el resumen de `qualis analyze` y las tarjetas Pruebas y Cobertura de la UI:

| Motivo | Significado |
|---|---|
| `not-configured` | No hay ningún patrón de informe definido (`tests.reports`, `coverage.reports`). |
| `no-match` | Ningún archivo coincide con los patrones: normalmente no se ejecutaron las pruebas, o se ejecutaron sin informe. |
| `not-trusted` | Se omitió `tests.run` porque el proyecto no es de confianza. |
| `command-failed` | `tests.run` se ejecutó, pero no escribió ningún informe que coincida con los patrones. |
| `unmatched-files` | Los informes de cobertura no mencionan ninguno de los archivos analizados. |
| `no-test-code` | El proyecto no tiene código de pruebas (`tests.sources`) ni informe. |

Cada entrada tiene un `message` y un `fix`. Cuando el proyecto usa Vitest, Jest, Mocha, el ejecutor de pruebas de Node o un proyecto de pruebas .NET, `runner` contiene el comando que ejecuta las pruebas y escribe un informe que Qualis lee, por ejemplo `npx vitest run --reporter=default --reporter=junit --outputFile.junit=junit.xml` (añade `--coverage --coverage.reporter=lcov` para la cobertura) o `dotnet test --logger trx --results-directory TestResults`. Para encontrarlo, Qualis solo lee `package.json` y los archivos de proyecto: no ejecuta nada.

En una solución cada proyecto se analiza en su propia carpeta, así que cada uno necesita sus propios informes: ejecuta las pruebas de cada proyecto (o pon `tests.run` en el `qualis.config.json` del proyecto) y usa patrones como `**/junit.xml` que coincidan dentro de la carpeta del proyecto.

## Cobertura

| Formato | Producido por |
|---|---|
| LCOV (`lcov.info`) | Vitest, Jest, c8, nyc, Istanbul, SimpleCov (simplecov-lcov), muchos otros |
| Cobertura XML | coverlet / `dotnet test --collect "XPlat Code Coverage"`, coverage.py de Python, muchos otros |
| OpenCover XML | coverlet con `Format=opencover`, OpenCover, AltCover |
| JaCoCo XML (`jacoco.xml`) | JaCoCo con Maven (`jacoco:report`) o Gradle (`jacocoTestReport`, con XML activado), Kotlin y otros lenguajes de la JVM |
| Clover XML (`clover.xml`) | PHPUnit (`--coverage-clover`), OpenClover, Istanbul / Jest (reporter `clover`) |
| Perfil de cobertura de Go | `go test -coverprofile=coverage.out ./...` |

El formato se detecta por el contenido. Las rutas del informe se asocian a los archivos analizados respecto a la raíz del proyecto, a la carpeta del informe o a las raíces `<source>` de un archivo Cobertura; los informes producidos en otra carpeta o en un contenedor se asocian por un sufijo de ruta único. Los archivos del informe sin correspondencia se cuentan en una advertencia.

- **JaCoCo** identifica los archivos por paquete y archivo fuente (`com/example/Cart.java`), sin la carpeta de fuentes: Qualis los asocia al único archivo analizado cuya ruta termina así (por ejemplo, `src/main/java/com/example/Cart.java`).
- Los perfiles de **Go** identifican los archivos por ruta de importación (`example.com/shop/internal/cart/cart.go`): Qualis lee la línea `module` de los archivos `go.mod` situados por encima de los archivos `.go` analizados y traslada la ruta a la carpeta de ese módulo, así que también funcionan los repositorios con varios módulos. Sin un `go.mod` que coincida, la ruta se asocia por sufijo. Los archivos fuera de un módulo (`_/abs/path/file.go`) se leen como rutas absolutas.
- Los archivos de **Clover** se asocian por su atributo `path` (absoluto en la mayoría de los informes).

La cobertura solo cuenta para los archivos analizados, así que la de Java, Kotlin, PHP o Go necesita un [plugin](plugins.html) para ese lenguaje.

| Medida | Definición |
|---|---|
| Líneas por cubrir | Líneas que el informe indica como ejecutables (registros `DA` de LCOV, líneas de Cobertura, sequence points de OpenCover, líneas con instrucciones de JaCoCo, líneas `stmt` de Clover, líneas de bloques Go con sentencias). Una línea que solo tiene registros de rama cuenta sus condiciones, no a sí misma: la cobertura V8 de Vitest escribe registros así en las líneas JSX. |
| Cobertura de líneas | Líneas cubiertas ÷ líneas por cubrir × 100. |
| Cobertura de ramas | Condiciones cubiertas ÷ condiciones por cubrir × 100 (de los registros `BRDA` de LCOV, `condition-coverage` de Cobertura, los branch points de OpenCover, los contadores `mb`/`cb` de JaCoCo o las líneas `cond` de Clover). Los perfiles de Go no tienen datos de ramas. |
| Cobertura | (líneas cubiertas + condiciones cubiertas) ÷ (líneas por cubrir + condiciones por cubrir) × 100. |

### Archivos que faltan en los informes

Los ejecutores de pruebas suelen informar solo de los archivos que cargaron las pruebas: una página o un módulo que ninguna prueba importa no aparece, e ignorarlo inflaría la cobertura. Por eso, de forma predeterminada (`coverage.missingFiles: "uncovered"`), Qualis cuenta como **no cubierto** todo archivo fuente analizado que ningún informe menciona. Sus líneas por cubrir son las que una herramienta de cobertura instrumentaría, cuando el plugin de lenguaje las proporciona (`executableLines`); si no, sus líneas de código. Solo se aplica a los lenguajes que aparecen al menos en un informe: un proyecto con cobertura de TypeScript y sin cobertura de .NET no se penaliza por sus archivos C#. En el informe, estos archivos tienen `coverage.notInReports: true`.

> [!NOTE]
> Las líneas por cubrir de un archivo que falta son una estimación. El plugin de C# cuenta las sentencias, las llaves de los cuerpos de los métodos, los cuerpos de expresión y los inicializadores, como coverlet; en un proyecto real el resultado quedó a menos del 6 % de las líneas instrumentadas por coverlet, y las interfaces no cuentan líneas. El plugin de TypeScript cuenta la primera línea de cada sentencia, como Istanbul y Vitest; Node.js y c8 informan de todas las líneas, así que junto a sus informes un archivo que falta pesa menos que uno incluido. El plugin de Ruby marca las líneas que marcaría el módulo `Coverage` de Ruby. Para obtener valores exactos, configura tu ejecutor de pruebas para que informe de todos los archivos fuente (por ejemplo, `coverage.include` de Vitest o `--all` de c8), o define `coverage.missingFiles` como `"ignore"` para dejar fuera esos archivos.

Nunca se espera que el código de pruebas ([`tests.sources`](configuration.html#test-code)) esté cubierto: queda fuera de los informes y de los archivos que faltan. Otros archivos se excluyen con `coverage.exclude`; la lista predeterminada contiene `**/*.d.ts`, `**/*.config.{js,cjs,mjs,ts,cts,mts}`, `**/*.{gemspec,rake,ru}`, `**/config/{application,boot,environment,importmap,puma,routes}.rb`, `**/config/{environments,initializers}/**/*.rb` y `**/db/{migrate/**/*,seeds}.rb`. Definir `coverage.exclude` sustituye esta lista.

Los informes de OpenCover cuentan *sequence points* (sentencias) en lugar de líneas: Qualis asigna a cada línea que abarca un sequence point su número de visitas, y cuenta cada branch point como una condición de su línea. Los archivos generados (por ejemplo, la salida en `obj/` de los generadores de código) no forman parte del análisis, así que quedan fuera de los totales; por eso la cobertura puede diferir ligeramente del resumen escrito en el archivo de OpenCover.

JaCoCo mide instrucciones de bytecode: una línea está cubierta cuando se ejecutó al menos una de sus instrucciones (`ci` > 0), y cada una de sus ramas (`mb` + `cb`) es una condición.

Un perfil de Go es una lista de bloques con un número de sentencias y un número de ejecuciones: cada línea que abarca un bloque recibe su recuento, así que una línea está cubierta cuando se ejecutó cualquier bloque en ella. Los bloques sin sentencias se omiten. Los perfiles combinados de varias ejecuciones pueden repetir bloques; sus recuentos se suman.

Los informes de Clover difieren según la herramienta. OpenClover escribe una línea `cond` por rama con las veces que fue verdadera y falsa: Qualis cuenta dos condiciones, cada una cubierta cuando su recuento es mayor que cero. Istanbul (el `clover.xml` predeterminado de Jest) escribe en una línea `cond` las ramas cubiertas (`truecount`) y no cubiertas (`falsecount`) de la línea, y Qualis las cuenta como tales; se distinguen porque Istanbul escribe también el `count` de la línea. Las líneas `method` señalan declaraciones y no son líneas por cubrir, como en LCOV. Jest escribe `clover.xml` y `lcov.info` de forma predeterminada: importa uno de los dos.

El informe guarda, para cada archivo, las líneas cubiertas, no cubiertas y parcialmente cubiertas, para que los visores puedan colorear el código.

## Pruebas

| Formato | Producido por |
|---|---|
| JUnit XML | Vitest, Jest (jest-junit), Node.js (`--test-reporter=junit`), pytest, Maven Surefire, muchos otros |
| TRX | `dotnet test --logger trx` |

El ejecutor de pruebas de Node escribe las pruebas de primer nivel directamente bajo `<testsuites>`, sin un `<testsuite>`: Qualis las agrupa en una suite por archivo de pruebas (su atributo `file`, relativo al proyecto).

El informe contiene las suites y cada caso de prueba con su estado (`passed`, `failed`, `error`, `skipped`), su duración y el mensaje de fallo, además de los totales y la densidad de éxito: pruebas superadas ÷ pruebas ejecutadas × 100.
