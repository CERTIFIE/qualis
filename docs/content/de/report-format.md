---
title: Berichtsformat
description: Der Aufbau von report.json, als JSON Schema veröffentlicht, damit jeder eine Anzeige dafür bauen kann.
source: eadadfd6690f92f7
---
`report.json` ist die einzige Schnittstelle zwischen dem Analysator und den Werkzeugen, die seine Ergebnisse anzeigen. Der Analysator schreibt sie in den Ordner `.qualis/` des Projekts, mit einer Kopie jeder neueren Analyse in `.qualis/history/`. Beschrieben ist sie in [report.schema.json](schemas/report.schema.json) (JSON Schema 2020-12), versioniert mit `schemaVersion` (derzeit `1.2.0`): In Nebenversionen können Felder hinzukommen, nie wegfallen oder sich ändern. `@qualis/schema` exportiert die TypeScript-Typen, und `qualis validate` prüft jede Datei.

Alle Pfade sind relativ zum Stammverzeichnis des Projekts und verwenden normale Schrägstriche. Zeilen und Spalten beginnen bei 1, Spalten sind UTF-16-Codeeinheiten, und `endColumn` ist exklusiv, wie in SARIF.

## Oberste Ebene

| Feld | Inhalt |
|---|---|
| `schemaVersion` | Version des Berichtsformats. |
| `tool` | Version von Qualis und die verwendeten Plugins (ID, Version, Transport, Sprachen). |
| `project` | `key` und `name`; `tags`: woraus das Projekt besteht (`frontend`, `backend`, `api`, `database`), und `tagFiles`: die Datei, die jeden Tag zeigt. |
| `analysis` | ID, Anfangs- und Endzeit, Dauer, git-Revision und Branch, Referenz für neuen Code und Merge-Base; ohne neuen Code sagt `newCodeStatus`, warum (`disabled`, `reference-branch` oder `unavailable`, mit einer Meldung); `parameters`: die Einstellungen, mit denen Bewertungen, Duplikate und Abdeckung berechnet wurden (Entwicklungskosten je Zeile, Schwellen der Wartbarkeit, Schwellen für Duplikate, wie in den Abdeckungsberichten fehlende Dateien zählen, und die Einstellungen der Prüfung der Abhängigkeiten); `phases`: die Zeit je Phase (`commands`, `vcs`, `plugins`, `files`, `external issues`, `duplication`, `coverage`, `tests`, `dependencies`, `measures`), um zu sehen, wo eine langsame Analyse ihre Zeit verbringt. |
| `qualityGate` | Name, `passed` oder `failed` und jede Bedingung mit tatsächlichem Wert und Status; eine Bedingung ohne Daten hat außerdem `reason` und die angewendete `onNoData`-Einstellung. |
| `measures.overall` | Messwerte des Projekts (siehe unten). |
| `measures.newCode` | Messwerte des neuen Codes oder `null` ohne Referenz. |
| `files` | Ein Eintrag je analysierter Datei. |
| `issues` | Jeder Befund. |
| `rules` | Die eingeschalteten Regeln mit vollständiger Dokumentation, geltendem Schweregrad und Parametern. Regeln importierter Berichte haben `plugin: "external"` und ein Objekt `external` (`tool`, `ruleId`, `helpUri`). |
| `duplications` | Gruppen von Duplikaten und ihre Vorkommen. |
| `tests` | Importierte Testsuiten oder `null`. |
| `coverageReports` | Gelesene Abdeckungsberichte. |
| `externalIssueReports` | Gelesene Berichte mit externen Befunden, falls vorhanden. |
| `environment` | Die [Umgebungsvariablen](environment-variables.html), die der Produktivcode braucht: `variables` (`name`, `hasDefault`, `isNew` und `references`, jeweils mit `path` und `line`) und `unnamedReads`, die Stellen, die die Umgebung ohne ausgeschriebenen Namen lesen. Nie ein Wert. Fehlt in Berichten älterer Versionen. |
| `diagnostics` | Warnungen und Fehler der Analyse (nicht parsbare Dateien, unbekannte Regeln, nicht zugeordnete Pfade der Abdeckung…). |
| `fingerprint` | SHA-256 des übrigen Berichts (siehe unten). Fehlt in Berichten älterer Versionen. |

## Fingerabdruck

`fingerprint.value` identifiziert die Daten des Berichts: Ändert sich ein Wert, passt er nicht mehr. Um ihn zu berechnen, entferne das Feld `fingerprint`, schreibe den Rest als kanonisches JSON ([RFC 8785](https://www.rfc-editor.org/rfc/rfc8785): ohne Leerraum, Schlüssel sortiert) und bilde den SHA-256 des UTF-8-Textes. Eine neue Formatierung der Datei ändert ihn nicht.

Er sagt, dass die Daten dieselben sind, nicht, wer sie erzeugt hat oder wann. Wer einen Bericht ändert, kann auch einen neuen Fingerabdruck hineinschreiben; vergleiche ihn deshalb mit einer anderswo aufbewahrten Kopie: `qualis validate report.json --fingerprint <sha256>`.

`analysis.vcs.history` zählt die Commits, die zur analysierten Revision führen (`commits` ohne Merges, `authors`, `authorDays`, `firstDay`, `lastDay`). Es enthält keine Namen oder Adressen und fehlt in einem flachen Klon (shallow).

## Messwerte

`measures.overall` enthält Umfang (`files`, `lines`, `ncloc`, `commentLines`, `commentLinesDensity`, `functions`, `classes`, `statements`), Komplexität (`complexity`, `cognitiveComplexity`, `complexityDensity`), `functionStats` (Mittelwerte, Höchstwerte, Verteilungen von Komplexität und Wartbarkeit), `halstead` (Volumen, Aufwand, erwartete Bugs), `hotspots`, die Anzahl der `issues` nach Schweregrad und Typ, `ratings`, `technicalDebtMinutes`, `debtRatio`, `duplication`, `coverage` und `tests`. `measures.newCode` enthält die Teilmenge, die für geänderte Zeilen sinnvoll ist.

## Dateien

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

`newLines` gibt es nur mit einer Referenz für neuen Code, `coverage` nur, wenn ein Bericht die Datei abdeckt, `source` nur mit `--include-sources`. `sha256` ist der SHA-256 des analysierten Inhalts (UTF-8, ohne Byte Order Mark): Eine Anzeige, die die Datei aus dem Projektordner liest, vergleicht ihn, um zu wissen, ob sich die Datei nach der Analyse geändert hat.

## Befunde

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

`id` ist ein Fingerabdruck, der Zeilenverschiebungen übersteht (siehe [Neuer Code](new-code.html#stable-issues)). Die Regel zu `ruleId` steht in `rules`, mit Beschreibung, Begründung, Beispielen und Verweisen, sodass eine Anzeige jeden Befund ohne weitere Quellen erklären kann.

## SARIF

Mit `--format sarif` schreibt Qualis auch `report.sarif` (SARIF 2.1.0) mit Regeln und Befunden, für das Code Scanning von GitHub, Azure DevOps und Editoren. SARIF enthält weder Messwerte noch Bewertungen noch das Quality Gate: Verwende dafür `report.json`.

## Weitere Schemas

| Schema | Beschreibt |
|---|---|
| [report.schema.json](schemas/report.schema.json) | Den Analysebericht. |
| [config.schema.json](schemas/config.schema.json) | `qualis.config.json`. |
| [plugin-manifest.schema.json](schemas/plugin-manifest.schema.json) | Was ein Plugin deklariert: Sprachen und Regeln. |
| [file-analysis.schema.json](schemas/file-analysis.schema.json) | Was ein Plugin für jede Datei zurückgibt. |
| [plugin-protocol.schema.json](schemas/plugin-protocol.schema.json) | Parameter der Anfragen des stdio-Protokolls. |
| [common.schema.json](schemas/common.schema.json) | Gemeinsame Definitionen. |
