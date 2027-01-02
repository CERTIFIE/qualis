---
title: Mehrere Projekte in einem Ordner
description: Monorepos, Workspaces und .NET-Solutions: einen Ordner als ein Projekt analysieren oder als Solution mit einem Bericht je Projekt.
source: be722da6a807164b
---
Der Ordner, in dem `qualis analyze` läuft, ist das Projekt, und sein `.qualis/` enthält die Analyse von allem darunter. Enthält dieser Ordner erkennbar mehrere Projekte, etwa ein Monorepo mit Workspaces oder eine .NET-Solution mit mehreren `.csproj`, entscheidet Qualis nicht allein, ob es ein Projekt oder eine Solution ist: Es fragt einmal und speichert die Antwort in `qualis.config.json`. So kommt die Frage nicht wieder, und die CI macht dasselbe wie der Entwicklungsrechner.

## Wie Qualis die Projekte findet

Bevor ein Plugin läuft, sieht sich Qualis die Manifeste unterhalb des Ordners an, bis zu 4 Ebenen tief. Von git ignorierte Dateien, versteckte Ordner sowie `node_modules`, `bin`, `obj`, `dist`, `build`, `out`, `coverage`, `target` und `vendor` werden übersprungen. Ein Unterordner ist ein Projekt, wenn er Folgendes hat:

| Merkmal | Hinweise |
|---|---|
| Eine Workspace-Deklaration im Stammverzeichnis: `pnpm-workspace.yaml` oder `workspaces` in der `package.json` des Stammverzeichnisses (npm, Yarn, Bun) | Die JavaScript-Projekte sind genau die Workspace-Pakete. |
| Eine `package.json` mit einem `name` | Ohne Workspace-Deklarationen. Manifeste in den Ordnern `test`, `tests`, `__tests__` und `fixtures` sind Testdaten, keine Projekte. |
| A `.csproj` | Jede `.csproj` ist ein Projekt; eine `.sln` oder `.slnx` gruppiert sie nicht, sie liefert nur den Standardnamen der Solution. Testprojekte (`*.Tests.csproj`, `*.Test.csproj`, `<IsTestProject>true</IsTestProject>`) werden aufgeführt, aber nicht standardmäßig ausgewählt: Ihre Test- und Abdeckungsberichte gehören zu den Projekten, die sie testen. |
| Eine `qualis.config.json` oder ein `.qualis/report.json` | Jemand hat ihn bereits einzeln konfiguriert oder analysiert. |

Das Stammverzeichnis selbst gehört nie dazu, und ein Projekt in einem anderen Projekt ist Teil davon. Qualis fragt, wenn es **mindestens zwei Projekte** findet, die keine Testprojekte sind; ein Ordner mit einem Projekt wird wie bisher analysiert.

## Die Frage

In einem Terminal zeigen `qualis analyze` (und `qualis init`), was sie gefunden haben, und fragen:

```text
$ qualis analyze
This folder contains 5 projects:
  packages/core               package.json       @gitcat/core
  packages/desktop            package.json       @gitcat/desktop
  packages/mcp-server         package.json       @gitcat/mcp-server
  packages/vscode-extension   package.json       @gitcat/vscode-extension
  packages/website            package.json       @gitcat/website

How should Qualis analyse it?
  1) As one project: one report for the whole folder
  2) As a solution: one report per project, grouped as a solution
  3) As a solution, choosing the projects
Choice [1-3]: 2
Solution name [gitcat]:
Save this in qualis.config.json? [Y/n] y
```

Die Antwort wird in der `qualis.config.json` des Stammverzeichnisses gespeichert (die angelegt wird, wenn es keine gibt):

```json title="qualis.config.json"
{ "layout": "project" }
```

oder

```json title="qualis.config.json"
{
  "solution": {
    "name": "gitcat",
    "projects": ["packages/*"]
  }
}
```

`projects` nimmt Ordner und Globs relativ zum Stammverzeichnis (`packages/*`; ein führendes `!` schließt aus), sodass neue Pakete ohne Bearbeitung dazukommen. Werden alle Workspace-Pakete gewählt, speichert Qualis die Workspace-Muster selbst. Ohne `projects` oder mit `"layout": "solution"` sind die Mitglieder die Projekte, die Qualis bei jedem Lauf erkennt. Speicherst du nicht, gilt die Wahl nur für diesen Lauf, und der nächste fragt erneut.

## In der CI

Eine Pipeline kann nicht antworten. Müsste gefragt werden und gibt es kein Terminal (oder ist `CI` gesetzt), **endet `qualis analyze` mit 2, ohne zu analysieren**:

```text
error: this folder contains 5 projects (packages/core, packages/desktop, …).
Decide how to analyse it, either in qualis.config.json ("layout": "project", or a "solution" section)
or on the command line: qualis analyze --as project | --as solution [--projects <glob,...>]
Run `qualis init` in a terminal to choose interactively.
```

Ein stillschweigender Standard würde dazu führen, dass die CI ein anderes Ergebnis liefert als der Entwicklungsrechner. Committe die gespeicherte Wahl oder übergib sie auf der Befehlszeile: `--as project`, `--as solution` und `--projects <glob,...>` (impliziert `--as solution`) überschreiben auch eine gespeicherte Wahl für einen Lauf.

## Was die Analyse einer Solution schreibt

- Jedes Projekt wird wie ein normales Projekt aus seinem eigenen Ordner analysiert: mit eigener `.qualis/report.json` und eigenem `history/`, eigenem Projektschlüssel und eigenem Namen (aus seiner Konfiguration, sonst der Name seines Pakets oder seiner `.csproj`). Globs für Abdeckungs- und Testberichte werden **im Ordner jedes Projekts** gesucht. `coverage/lcov.info` ist also die Abdeckung des Projekts, in dem sie liegt, und ein Projekt ohne Bericht hat keine Abdeckung, statt die der anderen zu verwässern.
- Das Stammverzeichnis erhält `.qualis/solution.json`, einen kleinen Index ([solution.schema.json](schemas/solution.schema.json)): den Namen der Solution und für jedes Mitglied Ordner, Schlüssel, Name, neuesten Bericht und [Tags](configuration.html#what-a-project-is-made-of), dazu die Tags der ganzen Solution. Die zusammengefassten Metriken werden aus dem neuesten Bericht jedes Mitglieds berechnet.
- Das Terminal zeigt die Zusammenfassung der Solution: eine Zeile je Projekt mit Gate, Bewertungen, Abdeckung und Befunden, die schlechteste Bewertung jeder Art und die nach abzudeckenden Zeilen gewichtete Abdeckung mit der Zahl der Projekte, die eine haben. Der Exit-Code ist `1`, wenn das Quality Gate eines Projekts nicht bestanden ist, und `2`, wenn ein Projekt nicht analysiert werden konnte.
- Die [Qualis UI](web-ui.html) importiert einen Ordner mit `.qualis/solution.json` als Solution mit diesem Namen und diesen Projekten.

Wenn du `qualis analyze` im Ordner eines Mitglieds ausführst, wird nur dieses Projekt analysiert, mit denselben Einstellungen wie in der Solution, und sein Bericht wird aktualisiert: Die Solution behält nie veraltete Zahlen.

## Konfiguration der Projekte

Ein Projekt einer Solution verwendet die Konfiguration des Stammverzeichnisses, **überschrieben** durch seine eigene `qualis.config.json`, falls vorhanden, so wie `extends` bei ESLint oder tsconfig:

- `rules` werden je Regel-ID zusammengeführt: Ein Projekt kann eine Regel ausschalten oder anpassen, ohne die anderen zu wiederholen;
- `qualityGate` wird als Ganzes ersetzt: Ein Gate ist eine einzige Entscheidung, und zusammengeführte Bedingungen ergäben ein Gate, das niemand geschrieben hat;
- die übrigen Abschnitte (`coverage`, `tests`, `externalIssues`, `duplication`, `newCode`, `ratings`, `output`) werden je Schlüssel zusammengeführt; Arrays (`exclude`, Globs für Berichte, `plugins`) werden ersetzt, nicht aneinandergehängt, damit ein Projekt einen Eintrag entfernen kann;
- Glob-Muster (`include`, `exclude`, Globs für Berichte, Testquellen) werden innerhalb des Projekts abgeglichen, egal aus welcher Datei sie stammen; lokale Plugin-Pfade der Datei im Stammverzeichnis bleiben relativ zu diesem;
- `project`, `layout` und `solution` beschreiben den Stammordner und werden nicht vererbt;
- `"extends": false` in der Datei eines Projekts ignoriert die Einstellungen des Stammverzeichnisses vollständig.
