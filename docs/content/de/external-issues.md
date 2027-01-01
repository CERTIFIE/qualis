---
title: Externe Befunde
description: Die Befunde der Linter und Analysatoren importieren, die ein Projekt bereits verwendet (SARIF, ESLint JSON).
source: 7b00874bdf0e0a6b
---
Qualis kann seinen eigenen Ergebnissen die anderer Werkzeuge hinzufügen: das ESLint des Projekts mit eigener Konfiguration und eigenen Plugins, den .NET-Compiler und die .NET-Analysatoren, Semgrep, Ruff, RuboCop, Brakeman, golangci-lint, CodeQL oder jedes Werkzeug, das SARIF schreibt. Qualis führt diese Werkzeuge nicht aus: Es liest die Berichte, die sie erzeugen, wie bei der Abdeckung. Konfiguriere sie mit `externalIssues.reports` (Glob-Muster) oder mit `--external`.

```json
{
  "externalIssues": {
    "reports": ["reports/eslint.json", "**/*.sarif"],
    "types": { "external:eslint:react-hooks/*": "bug" },
    "effortMinutes": 5
  }
}
```

## Formate

| Format | Erzeugt von |
|---|---|
| SARIF 2.1.0 und 1.0 | `eslint -f @microsoft/eslint-formatter-sarif`, `dotnet build -p:ErrorLog=build.sarif`, `semgrep --sarif`, `ruff check --output-format sarif`, `golangci-lint run --out-format sarif`, CodeQL, viele andere |
| ESLint JSON | `eslint -f json -o reports/eslint.json` |

Das Format wird am Inhalt erkannt. Dateipfade können absolut sein, `file://`-URIs, relativ zu einem SARIF-Stamm `originalUriBaseIds` oder relativ zum Stammverzeichnis des Projekts. Führe das Werkzeug auf demselben Stand aus wie die Analyse: Ein Befund auf einer Zeile hinter dem Ende seiner Datei wird mit einer Warnung verworfen.

Diese Ergebnisse überspringt Qualis:

- SARIF-Ergebnisse mit `kind` `pass`, `notApplicable` oder `informational`, mit `baselineState` `absent` oder solche, die im Quelltext unterdrückt oder als unterdrückt akzeptiert sind;
- Befunde in Dateien außerhalb des Projekts oder in Dateien, die kein Sprach-Plugin analysiert (zum Beispiel Python ohne Python-Plugin); die Diagnosen des Berichts zählen sie;
- Parserfehler von ESLint und die Fehler "Definition for rule … was not found" zu `eslint-disable`-Kommentaren, die eine Regel nennen, die die Konfiguration nicht lädt; beide stehen in einer Warnung.

## Fehlerprotokolle von .NET-Builds

Die Compiler für C# und Visual Basic schreiben jede Diagnose eines Builds in eine SARIF-Datei, das Fehlerprotokoll. Es enthält die Compilerwarnungen (`CS…`), die .NET-Analysatoren (`CA…`, `IDE…`) und die Analysator-Pakete des Projekts, etwa StyleCop oder Roslynator, konfiguriert durch die `.editorconfig` des Projekts. Qualis liest das Fehlerprotokoll jeder gefundenen `.csproj` und `.vbproj`, ohne Konfiguration:

```bash
dotnet build -p:ErrorLog=build.sarif
```

1. **Wo.** Qualis sucht zuerst die Eigenschaft `ErrorLog` in der Projektdatei, sonst in deren `Directory.Build.props`, zum Beispiel `<ErrorLog>$(MSBuildProjectDirectory)/build.sarif,version=2.1</ErrorLog>`. Fehlt sie, liest es die `*.sarif`-Dateien im Projektordner; `-p:ErrorLog=build.sarif` auf der Befehlszeile schreibt dorthin, weil ein relativer Pfad vom Ordner jedes Projekts aus aufgelöst wird. `$(MSBuildProjectDirectory)`, `$(MSBuildProjectName)` und `$(MSBuildThisFileDirectory)` werden aufgelöst; jede andere Eigenschaft passt auf beliebigen Text. Bedingungen werden nicht ausgewertet. Ein Protokoll außerhalb des analysierten Ordners, etwa `artifacts/` einer Solution, wenn du eines ihrer Projekte analysierst, wird nur gelesen, wenn das Projekt [vertrauenswürdig](security.html) ist.
2. **Welche Dateien.** Das Fehlerprotokoll eines Projekts zählt nur für die Dateien dieses Projekts, also für die, deren nächste übergeordnete Projektdatei die dieses Projekts ist, wie bei den standardmäßigen `Compile`-Elementen des SDK. Ergebnisse zu Dateien eines anderen Projekts, etwa eines verschachtelten Projekts oder einer verknüpften Datei, werden ignoriert und in den Diagnosen gezählt. Aus der Datei werden nur die Compilerläufe gelesen.
3. **Aktualität.** Wurde eine Quelldatei des Projekts geändert, nachdem das Fehlerprotokoll geschrieben wurde, fordert eine Warnung auf, das Projekt neu zu bauen.

Die Regeln heißen `external:roslyn:<id>`, zum Beispiel `external:roslyn:CA1822`. Auch das Regelpaket `@qualis/plugin-roslyn` führt die empfohlenen CA-Regeln aus; melden beide dieselbe Regel auf derselben Zeile, bleibt nur der Befund des Regelpakets. Setze `externalIssues.dotnetErrorLogs` auf `false`, um keine Fehlerprotokolle mehr zu lesen. Ein Fehlerprotokoll, das auch zu `externalIssues.reports` passt, wird einmal gelesen, beschränkt auf sein Projekt.

## Regeln

Jede Regel eines Werkzeugs wird im Bericht zu einer Regel `external:<tool>:<rule>`, zum Beispiel `external:eslint:react-hooks/exhaustive-deps` oder `external:semgrep-oss:js.eval-injection`. `<tool>` ist der Name des Werkzeugs in Kleinbuchstaben (aus `ESLint` wird `eslint`). Die .NET-Compiler werden zu `roslyn`.

| Eigenschaft | Wert |
|---|---|
| Typ | `code-smell`. Eine Regel, die das Werkzeug als `security` kennzeichnet oder die eine `security-severity` hat, ist ein `security-hotspot` und muss geprüft werden. Mit `externalIssues.types` weist du andere Typen zu: Schlüssel sind Regel-IDs, in denen `*` auf beliebigen Text passt. |
| Schweregrad | Stufe `error` → major, `warning` → minor, `note` → info. Der ESLint-Schweregrad 2 ist ein Fehler, 1 eine Warnung. Es gilt die höchste für die Regel gemeldete Stufe. |
| Aufwand | `externalIssues.effortMinutes` je Befund (Standard 5), gezählt in der technischen Schuld wie bei jedem Code Smell. |
| Geltungsbereich | Wie bei den Regeln von Qualis: Bugs gelten auch für Testcode, andere Typen nur für Produktivcode. |
| Verweise | Die vom Werkzeug angegebene Dokumentationsseite der Regel, falls vorhanden. |

Externe Regeln akzeptieren dieselben Einstellungen in `rules` wie die von Qualis, außer `params`:

```json
{
  "rules": {
    "external:eslint:no-console": "off",
    "external:eslint:react-hooks/exhaustive-deps": { "severity": "major", "exclude": ["src/legacy/**"] }
  }
}
```

Die Befunde externer Regeln zählen in den Bewertungen, im Quality Gate und im neuen Code wie alle anderen. Qualis prüft sie nicht, und ihre Regeln haben keine geprüften Verweise. Wenn du den Typ einer Regel mit `types` änderst, ändert sich, welche Bewertung sie beeinflusst: Eine `vulnerability` senkt die Sicherheitsbewertung.

## Überschneidung mit den Regelpaketen

Das Regelpaket `@qualis/plugin-eslint` führt die empfohlenen ESLint-Regeln mit seiner eigenen Konfiguration aus, nicht mit der des Projekts. Melden ein Qualis-Plugin und ein importierter Bericht dieselbe Regel auf derselben Zeile, zum Beispiel `eslint:no-eval` und `external:eslint:no-eval`, bleibt nur der Befund von Qualis. Willst du dich allein auf das ESLint des Projekts verlassen, entferne `@qualis/plugin-eslint` aus `plugins`.
