---
title: Incidencias externas
description: Importa las incidencias de los linters y analizadores que un proyecto ya usa (SARIF, ESLint JSON).
source: 7b00874bdf0e0a6b
---
Qualis puede añadir a los suyos los hallazgos de otras herramientas: el ESLint del proyecto con su propia configuración y plugins, el compilador y los analizadores de .NET, Semgrep, Ruff, RuboCop, Brakeman, golangci-lint, CodeQL o cualquier herramienta que escriba SARIF. Qualis no ejecuta estas herramientas: lee los informes que producen, igual que con la cobertura. Configúralos con `externalIssues.reports` (patrones glob) o con `--external`.

```json
{
  "externalIssues": {
    "reports": ["reports/eslint.json", "**/*.sarif"],
    "types": { "external:eslint:react-hooks/*": "bug" },
    "effortMinutes": 5
  }
}
```

## Formatos

| Formato | Producido por |
|---|---|
| SARIF 2.1.0 y 1.0 | `eslint -f @microsoft/eslint-formatter-sarif`, `dotnet build -p:ErrorLog=build.sarif`, `semgrep --sarif`, `ruff check --output-format sarif`, `golangci-lint run --out-format sarif`, CodeQL, muchos otros |
| ESLint JSON | `eslint -f json -o reports/eslint.json` |

El formato se detecta por el contenido. Las rutas de los archivos pueden ser absolutas, URI `file://`, relativas a una raíz SARIF `originalUriBaseIds` o relativas a la raíz del proyecto. Ejecuta la herramienta sobre la misma revisión que el análisis: una incidencia en una línea posterior al final de su archivo se descarta con una advertencia.

Qualis omite estos resultados:

- resultados SARIF con `kind` `pass`, `notApplicable` o `informational`, con `baselineState` `absent`, o suprimidos en el código o aceptados como suprimidos;
- incidencias en archivos fuera del proyecto, o en archivos que ningún plugin de lenguaje analiza (por ejemplo, Python sin un plugin de Python); los diagnósticos del informe las cuentan;
- errores de análisis sintáctico de ESLint, y los errores "Definition for rule … was not found" de los comentarios `eslint-disable` que nombran una regla que la configuración no carga; de ambos se informa en una advertencia.

## Registros de errores de compilación de .NET

Los compiladores de C# y Visual Basic escriben cada diagnóstico de una compilación en un archivo SARIF, el registro de errores. Incluye las advertencias del compilador (`CS…`), los analizadores de .NET (`CA…`, `IDE…`) y los paquetes de analizadores del proyecto, como StyleCop o Roslynator, configurados por el propio `.editorconfig` del proyecto. Qualis lee el registro de errores de cada `.csproj` y `.vbproj` que encuentra, sin configuración:

```bash
dotnet build -p:ErrorLog=build.sarif
```

1. **Dónde.** Qualis busca primero la propiedad `ErrorLog` declarada en el archivo de proyecto o, si no, en su `Directory.Build.props`, por ejemplo `<ErrorLog>$(MSBuildProjectDirectory)/build.sarif,version=2.1</ErrorLog>`. Si no la hay, lee los archivos `*.sarif` de la carpeta del proyecto; `-p:ErrorLog=build.sarif` en la línea de comandos escribe ahí, porque una ruta relativa se resuelve respecto a la carpeta de cada proyecto. `$(MSBuildProjectDirectory)`, `$(MSBuildProjectName)` y `$(MSBuildThisFileDirectory)` se expanden; cualquier otra propiedad coincide con cualquier texto. Las condiciones no se evalúan. Un registro fuera de la carpeta analizada, como `artifacts/` de una solución cuando analizas uno de sus proyectos, solo se lee cuando el proyecto es [de confianza](security.html).
2. **Qué archivos.** El registro de errores de un proyecto solo cuenta para los archivos de ese proyecto, es decir, aquellos cuyo archivo de proyecto más cercano hacia arriba es el de ese proyecto, como con los elementos `Compile` predeterminados del SDK. Los resultados en archivos de otro proyecto, como un proyecto anidado o un archivo vinculado, se ignoran y se cuentan en los diagnósticos. Del archivo solo se leen las ejecuciones del compilador.
3. **Vigencia.** Cuando un archivo fuente del proyecto se modificó después de escribirse el registro de errores, una advertencia pide recompilar el proyecto.

Las reglas se llaman `external:roslyn:<id>`, por ejemplo `external:roslyn:CA1822`. El paquete de reglas `@qualis/plugin-roslyn` también ejecuta las reglas CA recomendadas; cuando ambos informan de la misma regla en la misma línea, solo se conserva la incidencia del paquete. Define `externalIssues.dotnetErrorLogs` como `false` para dejar de leer los registros de errores. Un registro que también coincide con `externalIssues.reports` se lee una sola vez, restringido a su proyecto.

## Reglas

Cada regla de una herramienta se convierte en una regla `external:<tool>:<rule>` del informe, por ejemplo `external:eslint:react-hooks/exhaustive-deps` o `external:semgrep-oss:js.eval-injection`. `<tool>` es el nombre de la herramienta en minúsculas (`ESLint` pasa a ser `eslint`). Los compiladores de .NET pasan a ser `roslyn`.

| Propiedad | Valor |
|---|---|
| Tipo | `code-smell`. Una regla que la herramienta etiqueta como `security`, o que tiene un `security-severity`, es un `security-hotspot`, pendiente de revisión. Usa `externalIssues.types` para asignar otros tipos: las claves son id de reglas, donde `*` coincide con cualquier texto. |
| Gravedad | Nivel `error` → major, `warning` → minor, `note` → info. La gravedad 2 de ESLint es un error y la 1, una advertencia. Se aplica el nivel más alto comunicado para la regla. |
| Esfuerzo | `externalIssues.effortMinutes` por incidencia (5 de forma predeterminada), que cuenta en la deuda técnica como cualquier code smell. |
| Ámbito | Como en las reglas de Qualis: los bugs se aplican también al código de pruebas; los demás tipos, solo al código de producción. |
| Referencias | La página de documentación de la regla que indica la herramienta, si la hay. |

Las reglas externas aceptan los mismos ajustes de `rules` que las de Qualis, excepto `params`:

```json
{
  "rules": {
    "external:eslint:no-console": "off",
    "external:eslint:react-hooks/exhaustive-deps": { "severity": "major", "exclude": ["src/legacy/**"] }
  }
}
```

Las incidencias de reglas externas cuentan en las calificaciones, el quality gate y el código nuevo como cualquier otra. Qualis no las verifica, y sus reglas no tienen referencias verificadas. Cambiar el tipo de una regla con `types` cambia la calificación a la que afecta: una `vulnerability` baja la calificación de seguridad.

## Solapamiento con los paquetes de reglas

El paquete de reglas `@qualis/plugin-eslint` ejecuta las reglas recomendadas de ESLint con su propia configuración, no con la del proyecto. Cuando un plugin de Qualis y un informe importado señalan la misma regla en la misma línea, por ejemplo `eslint:no-eval` y `external:eslint:no-eval`, solo se conserva la incidencia de Qualis. Para depender solo del ESLint del proyecto, quita `@qualis/plugin-eslint` de `plugins`.
