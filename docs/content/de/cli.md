---
title: Befehlszeile
description: Befehle und Optionen der qualis-CLI.
source: 8c6f00d8a4f47b4e
---
`qualis --help` zeigt eine Übersicht der Befehle, `qualis --version` die installierte Version. [Ein Repository analysieren](usage.html) zeigt die Befehle an einem Projekt.

## qualis analyze

```bash
qualis analyze [dir] [options]
```

Analysiert das Projekt in `dir` (Standard: der aktuelle Ordner), schreibt die Berichte und wertet das Quality Gate aus.

Die Ergebnisse gehen immer in den Ordner `.qualis/` des Projekts (oder nach `--output`): `report.json` ist die neueste Analyse, und `history/` enthält eine Kopie mit Zeitstempel jeder neueren Analyse, die neueste eingeschlossen. Diesen Ordner importiert die [Qualis UI](web-ui.html). Lass `.qualis/` in der `.gitignore` des Projekts stehen: `qualis init` trägt es ein.

Hat sich seit der letzten Analyse nichts geändert, wiederholt `analyze` sie nicht: Es weist darauf hin, zeigt das Ergebnis erneut an und endet mit dessen Exit-Code, ohne die Tests auszuführen. Hat die letzte Analyse das Quality Gate nicht bestanden, besteht sie es auch jetzt nicht. Nichts hat sich geändert, wenn Folgendes gleich ist: die Dateien des Repositorys (außerhalb von git: des Ordners), der Commit und die Referenz für neuen Code, die Konfiguration und die Optionen, die Berichte zu Abdeckung, Tests und Lintern, die installierten Pakete, Qualis und seine Plugins. Trotzdem wird neu analysiert, wenn:

- `--force` es verlangt, zum Beispiel weil die Tests von etwas außerhalb des Repositorys abhängen;
- die Analyse in der CI läuft;
- die letzte Analyse Fehler hatte, etwa einen fehlgeschlagenen Testbefehl oder eine Schwachstellendatenbank, die nicht geantwortet hat;
- die Abhängigkeiten vor mehr als [`dependencies.cacheHours`](dependencies.html) Stunden geprüft wurden;
- der Bericht geändert wurde oder von einem anderen Rechner stammt: Qualis merkt sich die eigenen Analysen in `~/.config/qualis/analyses/`, außerhalb des Repositorys.

Enthält `dir` mehrere Projekte (Workspaces, mehrere `.csproj`) und sagt die Konfiguration nicht, wie der Ordner zu analysieren ist, fragt `analyze` im Terminal und endet in der CI mit 2: siehe [Mehrere Projekte in einem Ordner](several-projects.html). Als Solution analysiert erhält jedes Projekt sein eigenes `.qualis/` und das Stammverzeichnis `.qualis/solution.json`.

| Option | Bedeutung |
|---|---|
| `--as project\|solution` | Ein Bericht für den ganzen Ordner oder ein Bericht je Projekt. Überschreibt `layout`/`solution` der Konfiguration für diesen Lauf. |
| `--projects <globs>` | Die Projekte der Solution, Ordner oder Globs durch Kommas getrennt (`packages/*,!packages/docs`). Impliziert `--as solution`. |
| `-c, --config <file>` | Konfigurationsdatei (Standard: `qualis.config.json` in `dir`). |
| `-o, --output <dir>` | Ausgabeordner (Standard: `output.dir`, `.qualis`). |
| `-f, --format <list>` | Durch Kommas getrennte Formate: `json`, `sarif`. |
| `--new-code <ref>` | git-Referenz, mit der neuer Code verglichen wird. |
| `--no-new-code` | Erkennung von neuem Code ausschalten. |
| `--coverage <glob>` | Abdeckungsbericht (LCOV, Cobertura, OpenCover, JaCoCo, Clover oder Go-Abdeckungsprofil). Wiederholbar. |
| `--tests <glob>` | Testbericht (JUnit XML oder TRX). Wiederholbar. |
| `--trust` | Dem analysierten Projekt vertrauen: die `tests.run`-Befehle seiner Konfiguration ausführen, die von ihm mitgebrachten Plugins laden (per Pfad, per Befehl oder im Projekt installiert) und seine ausführbare Linter-Konfiguration lesen. Auch `QUALIS_TRUST=1`. Ohne diese Option fragt Qualis im Terminal zuerst und merkt sich die Antwort; sonst überspringt es diese Befehle, lehnt diese Plugins ab und schaltet die Regeln aus, über die der Linter entscheiden würde. Siehe [Sicherheitsmodell](security.html). |
| `--run-tests <command>` | Befehl, der vor der Analyse in der System-Shell läuft, meist um Test- und Abdeckungsberichte zu erzeugen. Ersetzt `tests.run` der Konfiguration. Wiederholbar. |
| `--no-run-tests` | Die `tests.run`-Befehle nicht ausführen. |
| `--external <glob>` | Zu importierender Bericht eines anderen Linters oder Analysators (SARIF 2.1.0 oder ESLint JSON). Wiederholbar. |
| `--include-sources` | Dateiinhalte in den Bericht einbetten (nur für Anzeigen ohne Zugriff auf den Projektordner nötig). |
| `--no-dependencies` | Die Abhängigkeiten nicht auf bekannte Schwachstellen prüfen. |
| `--offline` | Die Abhängigkeiten nur mit dem Cache der Sicherheitshinweise prüfen, ohne Netzwerkanfragen. |
| `--force` | Erneut analysieren, auch wenn sich seit der letzten Analyse nichts geändert hat. |
| `--history <n>` | In `<output>/history` aufbewahrte Analysen, die neueste eingeschlossen (Standard: `output.history`, 20); `0` schaltet den Verlauf aus. |
| `--issues` | Vor der Zusammenfassung jeden Befund ausgeben, einen je Zeile. |
| `--no-fail` | Auch bei nicht bestandenem Gate mit 0 enden. |
| `--strict` | Bedingungen des Quality Gates ohne Daten lassen das Gate scheitern (`qualityGate.onNoData: "fail"` für jede Bedingung ohne eigene Einstellung). In der CI verwenden. |
| `--strict-plugins` | Die Ergebnisse von Plugins im selben Prozess gegen das Schema validieren (Prozess-Plugins werden immer validiert). |
| `-q, --quiet` | Nur Fehler ausgeben. |
| `-v, --verbose` | Protokolle und Warnungen der Plugins ausgeben. |

Beispiele:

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

Führt die Regeln der konfigurierten Plugins mit Typ, geltendem Schweregrad und der Angabe auf, ob sie eingeschaltet sind. `--json` gibt die vollständigen Regeldefinitionen samt Verweisen aus.

## qualis init

```bash
qualis init [dir] [--as project|solution] [--projects <globs>]
```

Schreibt eine `qualis.config.json` mit dem Standard-Quality-Gate und üblichen Speicherorten für Berichte. Eine vorhandene Datei wird nicht überschrieben. Enthält der Ordner mehrere Projekte, stellt der Befehl im Terminal die [Frage nach Projekt oder Solution](several-projects.html#the-question) und schreibt die Antwort; `--as` und `--projects` beantworten sie auf der Befehlszeile.

In einem Git-Repository trägt der Befehl außerdem `.qualis/` in die `.gitignore` des Ordners ein und legt die Datei an, wenn sie fehlt. Er lässt die Datei unverändert, wenn eine `.gitignore` des Repositorys den Ordner schon ignoriert oder wenn die Datei eine eigene Zeile dazu enthält, etwa `.qualis/history/` oder `!.qualis/`. `qualis analyze` tut dasselbe, wenn es `qualis.config.json` anlegt, um die Antwort zu [mehreren Projekten](several-projects.html) zu speichern.

## qualis validate

```bash
qualis validate                       # the report of the current folder
qualis validate path/to/project       # the report of another folder
qualis validate .qualis/report.json   # a report file
```

Prüft einen Bericht gegen das veröffentlichte Schema und seine Daten gegen den [Fingerabdruck](report-format.html#fingerprint), den er enthält. Nützlich, wenn du eigene Werkzeuge auf dem Bericht aufbaust, und um die Daten zu prüfen, die mit einem Dokument der [Compliance-Nachweise](compliance-evidence.html) geliefert wurden. Der Befehl endet mit `2`, wenn der Bericht ungültig ist oder nach der Analyse geändert wurde.

`--fingerprint <sha256>` vergleicht die Daten zusätzlich mit einem Fingerabdruck aus einer anderen Quelle, etwa dem auf dem Dokument gedruckten: Wer einen Bericht ändert, kann seinen Fingerabdruck neu berechnen, daher beweist nur dieser Vergleich, dass die Daten die des Dokuments sind.

Das Argument ist optional und kann eine Berichtsdatei oder ein Ordner sein (Standard: der aktuelle Ordner). In einem Ordner verwendet Qualis `report.json`, wenn er eine enthält, sonst die `report.json` im Ausgabeordner: `output.dir` der `qualis.config.json` des Ordners (oder der mit `--config` angegebenen Datei), dann `.qualis`. Wird kein Bericht gefunden, sagt der Befehl, wo er gesucht hat, und endet mit `2`.

Im Stammverzeichnis einer [Solution](several-projects.html) (ein Ordner mit `.qualis/solution.json` und ohne eigenen Bericht oder als Solution konfiguriert) prüft `validate` `solution.json` und den neuesten Bericht jedes Projekts und endet mit `2`, wenn einer fehlt oder ungültig ist.

## qualis evidence

```bash
qualis evidence                       # from the report of the current folder
qualis evidence path/to/project       # from the report of another folder
```

Schreibt aus der neuesten Analyse ein Dokument für Kunden oder Prüfer, als HTML und PDF, mit dem Fingerabdruck seiner Daten. Siehe [Compliance-Nachweise](compliance-evidence.html). Der Bericht wird wie bei `qualis validate` gefunden; im Stammverzeichnis einer [Solution](several-projects.html) entsteht ein Dokument pro Projekt.

| Option | |
|---|---|
| `-c, --config <file>` | Konfigurationsdatei, die angibt, wo der Bericht liegt. |
| `-o, --output <dir>` | Zielordner (Standard: `evidence/<start of the fingerprint>/` neben dem Bericht). Nicht bei einer Solution. |
| `-f, --format <list>` | `html`, `pdf` oder beides (Standard: `html,pdf`). |
| `--template <file>` | Deine eigene HTML-Vorlage. |
| `--issues` | Fügt die Liste aller Befunde hinzu. |
| `--estimate` | Fügt die [geschätzten Kosten einer Neuentwicklung](compliance-evidence.html#estimated-rebuilding-cost) hinzu. |
| `--day-rate <usd>` | Tagessatz der Schätzung in Dollar (Standard: `500`). Schließt `--estimate` ein. |

Der Befehl endet mit `0`, wenn die Dokumente geschrieben sind, unabhängig vom Quality Gate, und mit `2`, wenn eines nicht geschrieben werden konnte: kein Bericht, ein nach der Analyse geänderter oder von einer Version ohne Fingerabdruck geschriebener Bericht, kein Browser für das PDF.

## qualis result

```bash
qualis result                 # the latest analysis of the current folder
qualis result path/to/project
qualis result --json
```

Gibt das Ergebnis der neuesten Analyse aus, ohne sie erneut auszuführen: das Quality Gate mit seinen Bedingungen und dieselbe Zusammenfassung wie `qualis analyze`. Den Bericht findet der Befehl wie `qualis validate`. Im Stammverzeichnis einer [Solution](several-projects.html) gibt er die Zusammenfassung der Solution aus dem neuesten Bericht jedes Projekts aus (mit `--json` ein Eintrag je Projekt); er endet mit `1`, wenn das Gate eines Projekts nicht bestanden ist, und mit `2`, wenn ein Projekt keinen Bericht hat.

| Option | Wirkung |
|---|---|
| `-c, --config <file>` | Konfigurationsdatei, aus der `output.dir` gelesen wird. |
| `--issues` | Jeden Befund ausgeben. |
| `--json` | Projekt, Analyse, Quality Gate, Messwerte und Umgebungsvariablen als JSON ausgeben. |
| `--no-fail` | Auch bei nicht bestandenem Quality Gate mit `0` enden. |

Endet mit `1`, wenn das Quality Gate der Analyse nicht bestanden ist. So kann ein CI-Schritt einen Bericht prüfen, den ein früherer Schritt geschrieben hat.

## qualis ui

```bash
qualis ui [dir...] [options]
```

Startet [Qualis UI](ui-install.html#with-npm) mit den Projekten dieser Ordner (Standard: der aktuelle Ordner); die UI liest sie nur. Ausgeführt wird `qualis-ui start` aus dem Paket `{{npm-scope}}/qualis-ui`, das separat installiert wird: `npm install --global {{npm-scope}}/qualis-ui`. Die Optionen sind die von `qualis-ui start`.

## qualis trust

```bash
qualis trust list
qualis trust revoke [dir]
```

`list` zeigt die für dich gespeicherten Antworten auf die Vertrauensfrage mit Datum und Ordner; `revoke` vergisst die Antwort für einen Ordner (Standard: der aktuelle), sodass die nächste Analyse erneut fragt. Siehe [Sicherheitsmodell](security.html#code-from-the-analysed-project-runs-only-when-you-trust-it).

## qualis plugin check

```bash
qualis plugin check <module>
qualis plugin check --command <program> [args...]
```

Für Plugin-Autoren: lädt das Plugin, ein Modul per Pfad oder Paketname oder ein Programm mit seinen Argumenten, führt die Beispiele jeder Regel aus und prüft jedes Ergebnis gegen den Vertrag (siehe [Die Vertragsprüfung](language-plugins.html#3-the-contract-check)). Der Befehl endet mit `0`, wenn das Plugin den Vertrag einhält, mit `1`, wenn nicht, und mit `2` bei falschen Argumenten. Das Plugin wird ausgeführt: Prüfe nur eigenen Code.

## Exit-Codes

`0` Gate bestanden (oder `--no-fail`), `1` Gate nicht bestanden, `2` ein Fehler ist aufgetreten. Bei einer Solution: `1`, wenn das Gate eines Projekts nicht bestanden ist, `2`, wenn ein Projekt nicht analysiert werden konnte oder wenn der Ordner mehrere Projekte enthält und nichts sagt, wie er zu analysieren ist.
