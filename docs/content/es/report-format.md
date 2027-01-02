---
title: Formato del informe
description: La estructura de report.json, publicada como JSON Schema para que cualquiera pueda crear un visor.
source: eadadfd6690f92f7
---
`report.json` es la única interfaz entre el analizador y las herramientas que muestran sus resultados. El analizador lo escribe en la carpeta `.qualis/` del proyecto, con una copia de cada análisis reciente en `.qualis/history/`. Lo describe [report.schema.json](schemas/report.schema.json) (JSON Schema 2020-12) y su versión está en `schemaVersion` (actualmente `1.2.0`): las versiones menores pueden añadir campos, nunca eliminarlos ni cambiarlos. `@qualis/schema` exporta los tipos de TypeScript, y `qualis validate` comprueba cualquier archivo.

Todas las rutas son relativas a la raíz del proyecto y usan barras normales. Las líneas y columnas empiezan en 1, las columnas son unidades de código UTF-16 y `endColumn` es exclusiva, como en SARIF.

## Nivel superior

| Campo | Contenido |
|---|---|
| `schemaVersion` | Versión del formato del informe. |
| `tool` | Versión de Qualis y plugins usados (id, versión, transporte, lenguajes). |
| `project` | `key` y `name`; `tags`: de qué está hecho el proyecto (`frontend`, `backend`, `api`, `database`), y `tagFiles`: el archivo que muestra cada una. |
| `analysis` | Id, inicio y fin, duración, revisión y rama de git, referencia del código nuevo y merge base; sin código nuevo, `newCodeStatus` indica por qué (`disabled`, `reference-branch` o `unavailable`, con un mensaje); `parameters`: los ajustes con los que se calcularon las calificaciones, las duplicaciones y la cobertura (coste de desarrollo por línea, umbrales de mantenibilidad, umbrales de duplicación, cómo cuentan los archivos ausentes de los informes de cobertura y los ajustes de la comprobación de dependencias); `phases`: el tiempo empleado en cada fase (`commands`, `vcs`, `plugins`, `files`, `external issues`, `duplication`, `coverage`, `tests`, `dependencies`, `measures`), para ver en qué se va el tiempo de un análisis lento. |
| `qualityGate` | Nombre, `passed` o `failed`, y cada condición con su valor real y su estado; una condición sin datos tiene además `reason` y la política `onNoData` que se aplicó. |
| `measures.overall` | Medidas del proyecto (véase más abajo). |
| `measures.newCode` | Medidas del código nuevo, o `null` sin una referencia. |
| `files` | Una entrada por archivo analizado. |
| `issues` | Todas las incidencias. |
| `rules` | Las reglas activadas con su documentación completa, gravedad efectiva y parámetros. Las reglas de informes importados tienen `plugin: "external"` y un objeto `external` (`tool`, `ruleId`, `helpUri`). |
| `duplications` | Grupos de duplicaciones y sus apariciones. |
| `tests` | Conjuntos de pruebas importados, o `null`. |
| `coverageReports` | Informes de cobertura leídos. |
| `externalIssueReports` | Informes de incidencias externas leídos, si los hay. |
| `environment` | Las [variables de entorno](environment-variables.html) que necesita el código de producción: `variables` (`name`, `hasDefault`, `isNew` y `references`, cada una con `path` y `line`) y `unnamedReads`, los puntos que leen el entorno sin escribir un nombre. Nunca un valor. Ausente en los informes de versiones anteriores. |
| `diagnostics` | Advertencias y errores del análisis (archivos que no se pueden interpretar, reglas desconocidas, rutas de cobertura sin coincidencia…). |
| `fingerprint` | SHA-256 del resto del informe (véase más abajo). Ausente en los informes de versiones anteriores. |

## Huella

`fingerprint.value` identifica los datos del informe: si cambia un valor, ya no coincide. Para calcularla, quita el campo `fingerprint`, escribe el resto como JSON canónico ([RFC 8785](https://www.rfc-editor.org/rfc/rfc8785): sin espacios, claves en orden) y calcula el SHA-256 de su texto UTF-8. Volver a dar formato al archivo no la cambia.

Dice que los datos son los mismos, no quién los produjo ni cuándo. Quien modifica un informe también puede escribir en él una huella nueva, así que compárala con una copia guardada en otro lugar: `qualis validate report.json --fingerprint <sha256>`.

`analysis.vcs.history` cuenta los commits que llevan a la revisión analizada (`commits` sin fusiones, `authors`, `authorDays`, `firstDay`, `lastDay`). No contiene nombres ni direcciones, y falta en un clon superficial (shallow).

## Medidas

`measures.overall` contiene tamaño (`files`, `lines`, `ncloc`, `commentLines`, `commentLinesDensity`, `functions`, `classes`, `statements`), complejidad (`complexity`, `cognitiveComplexity`, `complexityDensity`), `functionStats` (medias, máximos, distribuciones de complejidad y mantenibilidad), `halstead` (volumen, esfuerzo, bugs estimados), `hotspots`, recuentos de `issues` por gravedad y tipo, `ratings`, `technicalDebtMinutes`, `debtRatio`, `duplication`, `coverage` y `tests`. `measures.newCode` contiene el subconjunto que tiene sentido en las líneas cambiadas.

## Archivos

```json title="files[n]"
{
  "path": "src/orders/service.ts",
  "language": "typescript",
  "plugin": "typescript",
  "measures": { "lines": 120, "ncloc": 96, "complexity": 18, "cognitiveComplexity": 11, "issues": 2, "duplicatedLines": 0, "maintainabilityIndex": 41, "...": "…" },
  "functions": [
    { "name": "OrderService.place", "kind": "method", "range": { "startLine": 12, "startColumn": 3, "endLine": 40, "endColumn": 4 },
      "ncloc": 25, "parameters": 2, "complexity": 7, "cognitiveComplexity": 9, "maxNestingDepth": 3, "maintainabilityIndex": 48, "halstead": { "volume": 812.4, "...": "…" } }
  ],
  "newLines": [14, 15, 22],
  "coverage": { "coveredLines": [12, 13], "uncoveredLines": [22], "partialLines": [{ "line": 15, "covered": 1, "total": 2 }] }
}
```

`newLines` está presente solo cuando existe una referencia de código nuevo; `coverage`, solo cuando un informe cubre el archivo; `source`, solo con `--include-sources`. `sha256` es el SHA-256 del contenido analizado (UTF-8, sin marca de orden de bytes): un visor que lee el archivo de la carpeta del proyecto lo compara para saber si el archivo cambió después del análisis.

## Incidencias

```json title="issues[n]"
{
  "id": "4f1c2a9e0b7d36e85a12",
  "ruleId": "typescript:no-sql-injection",
  "type": "vulnerability",
  "characteristic": "security",
  "severity": "critical",
  "message": "Pass this value as a query parameter instead of inserting it into the SQL text.",
  "path": "src/orders/repository.ts",
  "range": { "startLine": 31, "startColumn": 22, "endLine": 31, "endColumn": 70 },
  "effortMinutes": 30,
  "tags": ["injection", "sql", "cwe-89"],
  "isNew": true
}
```

`id` es una huella que se conserva cuando las líneas se desplazan (consulta [Código nuevo](new-code.html#stable-issues)). La regla a la que apunta `ruleId` está en `rules`, con su descripción, justificación, ejemplos y referencias, de modo que un visor puede explicar cada incidencia sin otras fuentes.

## SARIF

Con `--format sarif` Qualis también escribe `report.sarif` (SARIF 2.1.0) con las reglas y las incidencias, para el code scanning de GitHub, Azure DevOps y los editores. SARIF no contiene las medidas, las calificaciones ni el quality gate: para eso usa `report.json`.

## Otros esquemas

| Esquema | Describe |
|---|---|
| [report.schema.json](schemas/report.schema.json) | El informe del análisis. |
| [config.schema.json](schemas/config.schema.json) | `qualis.config.json`. |
| [plugin-manifest.schema.json](schemas/plugin-manifest.schema.json) | Lo que declara un plugin: lenguajes y reglas. |
| [file-analysis.schema.json](schemas/file-analysis.schema.json) | Lo que devuelve un plugin por cada archivo. |
| [plugin-protocol.schema.json](schemas/plugin-protocol.schema.json) | Parámetros de las peticiones del protocolo stdio. |
| [common.schema.json](schemas/common.schema.json) | Definiciones compartidas. |
