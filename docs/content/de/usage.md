---
title: Ein Repository analysieren
description: Richte ein Repository ein, führe qualis analyze aus und lies die Ergebnisse im Terminal und im Ordner .qualis.
source: 2b5c5e9d44dca54e
---
Diese Seite führt ein Repository von der ersten Analyse zu Ergebnissen, die du nutzen kannst. Alle Optionen stehen unter [Befehlszeile](cli.html).

## Das Repository einrichten

Qualis funktioniert ohne Konfiguration: Es erkennt die Sprachen an der Dateiendung und überspringt die von git ignorierten Dateien. Ein kleiner Schritt im Stammverzeichnis des Repositorys lohnt sich trotzdem einmalig: Lege eine Konfigurationsdatei an, um später das Quality Gate, die analysierten Dateien, die Regeln oder die [Plugins](add-plugins.html) zu ändern:

```bash
qualis init
```

Der Befehl schreibt `qualis.config.json` mit dem Standard-Quality-Gate, den üblichen Orten der Abdeckungs- und Testberichte und SARIF-Ausgabe und überschreibt nie eine vorhandene Datei. In einem Git-Repository trägt er außerdem den Ergebnisordner `.qualis/` in die `.gitignore` ein, weil jede Analyse ihn neu schreibt. Wenn du `qualis init` nicht verwendest, trage diese Zeile selbst ein. Jede Einstellung ist unter [Konfiguration](configuration.html) beschrieben.

Ist Qualis eine [Entwicklungsabhängigkeit](installation.html#or-add-it-to-a-project) des Projekts, füge auch ein Skript hinzu:

```json title="package.json"
{
  "scripts": {
    "analyze": "qualis analyze"
  }
}
```

Optionen werden an das Skript angehängt: `pnpm analyze --issues`, oder mit npm `npm run analyze -- --issues`.

## Die Analyse ausführen

Führe `qualis analyze` im Stammverzeichnis des Repositorys aus oder gib den Ordner an:

```bash
cd ~/projects/my-app
qualis analyze
```

Qualis erkennt die Sprachen an der Dateiendung (TypeScript, JavaScript, C# und Ruby mit den mitgelieferten Plugins), überspringt die von git ignorierten Dateien und analysiert den Rest. Für den ersten Lauf ist keine Konfiguration nötig.

## Die Zusammenfassung lesen

Der Befehl gibt zuerst das Quality Gate aus, dann die Bewertungen, die Abdeckung, die Duplikate und die Komplexität:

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

- Eine Bedingung des Gates zeigt **✓**, wenn sie erfüllt ist, **✗**, wenn nicht, und **–**, wenn es keine Daten gibt. Bedingungen für neuen Code haben auf dem Standard-Branch, wo nichts neu ist, oder ohne git keine Daten; siehe [Neuer Code](new-code.html).
- Die Bewertungen reichen von A (am besten) bis E. [Bewertungen und technische Schuld](ratings.html) erklärt, wie sie berechnet werden.
- Die letzte Liste nennt die [Umgebungsvariablen](environment-variables.html), die der Code liest, und welche der neue Code hinzufügt: Stelle vor dem Deployment sicher, dass alle einen Wert haben.
- Der Exit-Code teilt Skripten das Ergebnis mit: `0` Gate bestanden, `1` nicht bestanden, `2` die Analyse konnte nicht laufen.

## Die Befunde ansehen

Mit `--issues` wird jeder Befund ausgegeben, einer pro Zeile, mit Position, Schweregrad, Meldung und Regel:

```bash
qualis analyze --issues
```

```text title="Terminal"
src/app.ts:11:18  critical Do not hard-code the value of "password"; load it from the environment or a secret store.  typescript:no-hardcoded-credentials
src/app.ts:12:32  major    Await this promise or handle its rejection with .catch().  typescript:no-floating-promises
```

Jede Regel ist mit der offiziellen Quelle, aus der sie abgeleitet ist, unter [Regeln](rules/index.html) dokumentiert. `qualis rules` listet die in deinem Projekt aktiven Regeln auf. Wie du einen Befund an Ort und Stelle unterdrückst oder eine Regel abschaltest, steht unter [Konfiguration](configuration.html).

## Die Ergebnisse in .qualis

Jede Analyse schreibt in den Ordner `.qualis/` des Repositorys:

| Datei | Inhalt |
|---|---|
| `.qualis/report.json` | Die neueste Analyse: Quality Gate, Messwerte, Dateien, Befunde, Regeln, Duplikate, Tests. |
| `.qualis/history/<timestamp>.json` | Eine Kopie jeder neueren Analyse, einschließlich der letzten; die neuesten 20 bleiben erhalten (`--history`). |
| `.qualis/report.sarif` | SARIF 2.1.0, wenn `sarif` zu den Formaten gehört (`--format json,sarif` oder die von `qualis init` geschriebene Konfiguration). |

Was du damit tun kannst:

- **Eigene Seiten oder Werkzeuge bauen.** `report.json` folgt einem [veröffentlichten JSON Schema](report-format.html), mit TypeScript-Typen in `@qualis/schema`; `qualis validate` prüft eine Datei dagegen.
- **In Qualis UI durchstöbern.** [Installiere Qualis UI](ui-install.html) und [verbinde das Repository](web-ui.html): Es liest `.qualis/` bei jedem Besuch, neue Analysen erscheinen also von selbst.
- **Im Code-Scanning anzeigen.** Lade `report.sarif` zu GitHub oder Azure DevOps hoch (siehe [CI-Integration](ci.html)).

## Abdeckung und Testergebnisse hinzufügen

Qualis führt deine Tests nicht aus: Es liest die Berichte, die dein Testprogramm schreibt. Führe zuerst die Tests mit Abdeckung aus, dann die Analyse:

```bash tab=Node.js
npx vitest run --coverage --coverage.reporter=lcov --reporter=junit --outputFile=reports/junit.xml
qualis analyze --coverage coverage/lcov.info --tests reports/junit.xml
```

```bash tab=.NET
dotnet test --logger trx --collect "XPlat Code Coverage;Format=opencover"
qualis analyze --coverage "**/coverage.opencover.xml" --tests "**/*.trx"
```

Abdeckungsberichte können LCOV, Cobertura, OpenCover, JaCoCo, Clover oder Go-Abdeckungsprofile sein, Testberichte JUnit XML oder TRX. `--coverage` und `--tests` sind wiederholbar und akzeptieren Glob-Muster; trage sie in `qualis.config.json` ein, um sie nicht zu wiederholen. Quelldateien, die im Abdeckungsbericht fehlen, zählen als nicht abgedeckt: siehe [Abdeckung und Tests](coverage-and-tests.html).

## Mit einem Branch vergleichen

Auf einem Feature-Branch vergleicht Qualis den Code mit dem Branch, von dem er ausging, und wendet die Bedingungen für neuen Code nur auf die geänderten Zeilen an. Die Referenz wird automatisch erkannt; gib sie an, wenn die Erkennung nicht passt:

```bash
qualis analyze --new-code origin/main
```

## In der CI ausführen

Der Exit-Code stoppt die Pipeline, wenn das Gate nicht bestanden ist. Schreibe SARIF, um die Befunde im Code-Scanning von GitHub oder Azure DevOps zu zeigen:

```bash
qualis analyze --format json,sarif
```

[CI-Integration](ci.html) enthält vollständige Pipelines für GitHub Actions und Azure DevOps.
