---
title: Konfiguration
description: Die Datei qualis.config.json: Dateien, Plugins, Regeln, Berichte, neuer Code, Quality Gate und Ausgabe.
source: cb008c5ea880f786
---
Qualis liest `qualis.config.json` (oder `.qualis.json`) aus dem Stammverzeichnis des Projekts. Jedes Feld ist optional; `qualis init` schreibt eine Ausgangsdatei. Die Datei wird gegen [config.schema.json](schemas/config.schema.json) validiert, und eine ungültige Datei beendet die Analyse mit Exit-Code 2.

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

## Woraus ein Projekt besteht

Qualis sieht sich die Pakete, die Dateien und den Code ohne die Tests an und gibt dem Projekt die passenden Tags. Sie stehen im Bericht, im Terminal und in der [Weboberfläche](web-ui.html); eine Solution hat die Tags aller ihrer Projekte.

| Tag | Wann |
|---|---|
| `frontend` | Seiten und Stile: ein Framework für Seiten wie React oder Blazor, Views (`.cshtml`, `.erb`, `.tsx`…), Stylesheets. |
| `backend` | Ein Server: Express, Fastify, NestJS, ASP.NET Core, Rails und ähnliche, Routen von Next.js, ein `createServer()`. |
| `api` | Ein Backend, das auch fremde Programme aufrufen können, nicht nur die eigenen Seiten. Eines davon genügt: Es liest den API-Schlüssel des Aufrufers, gibt anderen Anwendungen Tokens, empfängt Webhooks oder antwortet den Seiten jeder Website. Eine OpenAPI-Beschreibung zählt nur zusammen mit versionierten Adressen (`/v1/…`), weil viele Server ihre Funktionen für die eigenen Seiten beschreiben. |
| `database` | Ein Treiber oder ein ORM, Migrationen, ein Schema oder `.sql`-Dateien. |

Die Sicherheitsregeln für APIs hängen nicht von den Tags ab: Sie laufen für jeden Server. Wer eine API aufruft, steht nicht immer im Code: Fehlt ein Tag oder ist einer falsch, setze alle von Hand. Die Liste ersetzt, was Qualis findet, und `[]` bedeutet keine:

```json
{ "project": { "tags": ["backend", "api", "database"] } }
```

## Mehrere Projekte

In einem Ordner mit mehreren Projekten (ein Monorepo mit Workspaces, eine .NET-Solution mit mehreren `.csproj`) legt die Datei im Stammverzeichnis fest, wie er analysiert wird. Siehe [Mehrere Projekte in einem Ordner](several-projects.html).

| Feld | Bedeutung |
|---|---|
| `layout` | `"project"`: ein Bericht für den ganzen Ordner. `"solution"`: ein Bericht je erkanntem Projekt. |
| `solution.name` | Name der Solution (Standard: die `.sln`, der Name in der `package.json` des Stammverzeichnisses oder der Ordnername). |
| `solution.projects` | Mitgliedsordner oder Globs relativ zum Stammverzeichnis (`packages/*`, `!packages/docs`); Standard: die erkannten Projekte. Ein Abschnitt `solution` impliziert `"layout": "solution"`. |
| `extends` | `false` in der Datei eines Mitglieds: Die Einstellungen des Stammverzeichnisses werden ignoriert. Sonst verwendet ein Mitglied die Konfiguration des Stammverzeichnisses, überschrieben durch seine eigene. |

## Dateien

| Feld | Standard | Bedeutung |
|---|---|---|
| `include` | `["**/*"]` | Glob-Muster der zu analysierenden Dateien, relativ zum Stammverzeichnis des Projekts. |
| `exclude` | `[]` | Weitere Muster, die übersprungen werden. |
| `respectGitignore` | `true` | In einem git-Arbeitsverzeichnis werden nur Dateien berücksichtigt, die git verfolgt oder nicht ignoriert. |

Diese Muster sind immer ausgeschlossen: `node_modules`, `.git`, `.qualis`, `dist`, `out`, `obj`, `*.min.js`, `*.Designer.cs`, `*.g.cs`, `*.g.i.cs`, `vendor/bundle`, `db/schema.rb`. Dateien über 2 MB werden übersprungen und in den Diagnosen des Berichts aufgeführt. Eine Datei wird nur analysiert, wenn ein Plugin ihre Endung verarbeitet.

Ordner mit den Namen `bin`, `build` und `coverage` können Quellcode enthalten oder das, was die Werkzeuge schreiben; deshalb prüft Qualis jeden einzeln. Der Ordner wird analysiert, wenn git Dateien darin verfolgt oder wenn er weder im Stammordner des Projekts noch neben einem Manifest (`package.json`, `*.csproj`, `Gemfile`…) liegt, wie `src/coverage`. Außerhalb von git gilt nur der zweite Fall. In diesen Ordnern kennzeichnen Source Maps, Assemblys (`*.dll`) und Abdeckungsberichte (`lcov.info`…) eine Ausgabe: Was neben oder unter ihnen liegt, wird übersprungen, auch wenn es im Repository ist. Um eine andere Ausgabe zu überspringen, die in git liegt, etwa ein Bundle ohne Source Maps, nimm sie in `exclude` auf.

### Testcode

`tests.sources` enthält die Glob-Muster für Testcode. Testdateien werden analysiert und im Bericht aufgeführt (`"test": true`), bleiben aber aus den Werten für Umfang, Komplexität, Duplikate und Abdeckung heraus, und ihre Zeilen zählen nicht in der Schuldenquote. Ihr Umfang steht separat in `measures.overall.testCode`.

| Feld | Standard | Bedeutung |
|---|---|---|
| `tests.sources` | `**/*.test.*`, `**/*.spec.*`, `**/*.cy.*`, `**/__tests__/**`, `**/__mocks__/**`, `**/test/**`, `**/tests/**`, `**/e2e/**`, `**/cypress/**`, `**/*.Tests/**`, `**/*.UnitTests/**`, `**/*.IntegrationTests/**`, `**/*Tests.cs`, `**/spec/**/*.rb`, `**/*_spec.rb`, `**/*_test.rb` | Muster für Testcode. Ersetzt die Standardliste; `[]` behandelt jede Datei als Produktivcode. |

Die Standardwerte lassen Ordner wie `testing/` aus, die Testhilfen, aber auch Produktivcode enthalten können (eine Dokumentationsseite, eine ausgelieferte `*.Testing`-Bibliothek). Füge sie hinzu, wenn sie Testcode sind:

```json
{ "tests": { "sources": ["**/*.test.*", "**/tests/**", "packages/indexer/src/testing/**"] } }
```


Jede Regel hat einen **Geltungsbereich**: `main` (Produktivcode), `test` (Testcode) oder `all`. Regeln, die keinen angeben, gelten für allen Code, wenn sie Bugs melden, sonst nur für Produktivcode: Namenskonventionen, Komplexitätslimits und Sicherheits-Hotspots sind in Tests selten sinnvoll, während ein Bug in einem Test den Test falsch macht. Befunde im Testcode zählen in den Summen und Bewertungen wie alle anderen. Der Regelkatalog zeigt den Geltungsbereich jeder Regel; `scope` in der Regelkonfiguration ändert ihn.

## Plugins

`plugins` nennt die zu ladenden Plugins und ersetzt die Standardliste. Siehe [Plugins hinzufügen](add-plugins.html) zu den mitgelieferten Plugins, ihren Optionen und dazu, wie du weitere hinzufügst.

## Regeln

Jeder Schlüssel in `rules` ist eine Regel-ID. Der Wert ist einer von diesen:

| Wert | Wirkung |
|---|---|
| `"off"` | Die Regel ausschalten. |
| `"on"` | Die Regel mit ihrem Standard-Schweregrad einschalten. |
| `"blocker"` … `"info"` | Die Regel mit diesem Schweregrad einschalten. |
| `{ "enabled", "severity", "params", "exclude", "scope" }` | Vollständige Form: `params` setzt die Parameter der Regel, `exclude` nennt Glob-Muster von Dateien, für die sie nicht gilt, `scope` (`main`, `test` oder `all`) den Code, für den sie gilt (siehe [Testcode](#test-code)). |

```json
{
  "rules": {
    "csharp:no-hardcoded-credentials": { "exclude": ["samples/**"] },
    "typescript:no-unsafe-html-sink": { "scope": "all" },
    "typescript:too-many-parameters": { "severity": "minor", "params": { "max": 5 } }
  }
}
```

Unbekannte Regel-IDs und Parameter erscheinen als Warnungen in den Diagnosen des Berichts. Regeln importierter Berichte (`external:<tool>:<rule>`, siehe [Externe Befunde](external-issues.html)) akzeptieren dieselben Einstellungen, außer `params`. Der [Regelkatalog](rules/index.html) führt jede Regel mit ihren Parametern auf.

Einige Regeln sind standardmäßig ausgeschaltet, weil ihr Nutzen vom Projekt abhängt: mehrfach geschriebene Texte (`typescript:repeated-text`, `csharp:repeated-text`, `ruby:repeated-text`), Zahlen ohne Namen (`eslint:no-magic-numbers`, `eslint:ts-no-magic-numbers`, `csharp:magic-number`, `ruby:magic-number`), Ausgaben auf der Konsole (`eslint:no-console`, `csharp:console-output`), die Sicherheitsheader, die ein Server nicht sendet (`typescript:missing-security-headers`, `csharp:missing-security-headers`), und jQuery, wo die Sprache genügt (`typescript:jquery-native-equivalent`). Sie werden mit `"on"` oder mit Parametern eingeschaltet:

```json
{
  "rules": {
    "csharp:magic-number": "on",
    "typescript:repeated-text": { "enabled": true, "params": { "max": 5 } }
  }
}
```

Einige Regeln der Regelpakete **ersetzen** eine gleichwertige Qualis-Regel: Zum Beispiel ersetzt `roslyn:ca5351` die Regel `csharp:no-weak-hash`, und `eslint:no-eval` ersetzt `typescript:no-eval`. Die ersetzte Regel läuft nicht, solange die ersetzende eingeschaltet ist und ihr Paket laufen konnte (ein Roslyn-Paket ohne .NET lässt die C#-Regeln bestehen). Wenn du die ersetzte Regel in `rules` einträgst, bleiben beide. Die Diagnosen des Berichts nennen jede Ersetzung.

### Der Linter des Projekts entscheidet

Ein Team, das einen Linter konfiguriert hat, hat seine Regeln gewählt. Hat das analysierte Projekt eine Konfiguration für ESLint, Oxlint oder .NET-Analysatoren, folgt jede Qualis-Regel, die dasselbe Problem erkennt wie eine ihrer Regeln, der Einstellung des Linters, sofern `rules` sie nicht festlegt:

| Der Linter setzt die gleichwertige Regel auf | Die Qualis-Regel |
|---|---|
| `off` (ESLint `0`, Oxlint `allow`, .NET `none` oder `silent`) | Läuft nicht. |
| `error` (ESLint `2`, Oxlint `deny`, .NET `error`) | Läuft mit `major` oder ihrem eigenen höheren Schweregrad. |
| `warn` (ESLint `1`, .NET `warning`) | Läuft mit `minor` oder ihrem eigenen niedrigeren Schweregrad. |
| .NET `suggestion` | Läuft mit `info`. |
| Nichts | Behält ihre Standardwerte. |

Eine standardmäßig ausgeschaltete Qualis-Regel läuft, wenn der Linter ihre Entsprechung einschaltet. Hat eine Regel mehrere Entsprechungen (`no-unused-vars` und `@typescript-eslint/no-unused-vars`), gilt die höchste Einstellung. Die Seite jeder Regel im [Regelkatalog](rules/index.html) nennt ihre Entsprechungen, und ein Wert in `rules` hat immer Vorrang vor dem Linter.

Qualis sucht diese Dateien im Projektordner:

| Linter | Wird gelesen, ohne Code auszuführen | Wird nur gelesen, wenn das Projekt [vertrauenswürdig](security.html) ist |
|---|---|---|
| ESLint | `.eslintrc.json`, `.eslintrc`, `eslintConfig` in `package.json` (die dort gesetzten `rules`) | `eslint.config.js` (`.mjs`, `.cjs`, `.ts`, `.mts`, `.cts`), `.eslintrc.js`, `.eslintrc.cjs`: Das im Projekt installierte ESLint berechnet ihre Regeln, Presets eingeschlossen |
| Oxlint | `.oxlintrc.json` | `oxlint.config.ts` (und `.js`, `.mjs`…): `oxlint --print-config` des Projekts |
| .NET-Analysatoren | `dotnet_diagnostic.<id>.severity` in `.editorconfig`, dann `.globalconfig` | |

Ist das Projekt nicht vertrauenswürdig oder lässt sich eine Konfiguration nicht lesen, kennt Qualis ihre Einstellungen nicht: Die Qualis-Regeln, die sich damit überschneiden, laufen nicht, und eine Warnung in den Diagnosen des Berichts sagt, wie viele es sind. Führe die Analyse mit `--trust` aus oder importiere den Bericht des Linters selbst mit [`--external`](external-issues.html).

### Einen Befund unterdrücken

Ist ein Befund eine bewusste Ausnahme, schreibe eine Direktive in einen Kommentar, mit dem Grund nach `--`:

```ts
// qualis-ignore-next-line typescript:no-weak-hash -- ETag only, not a security use
const etag = createHash("md5").update(body).digest("hex");

const data = eval(trusted); // qualis-ignore-line typescript:no-eval -- input built above
```

| Direktive | Geltungsbereich |
|---|---|
| `qualis-ignore-line [rule-id …]` | Die Zeile des Kommentars. |
| `qualis-ignore-next-line [rule-id …]` | Die Zeile nach dem Kommentar. |
| `qualis-ignore-file [rule-id …]` | Die ganze Datei. |

Ohne Regel-IDs gilt die Direktive für jede Regel. Gib besser die Regel-ID an, damit neue Probleme auf derselben Zeile weiterhin gemeldet werden.

## Berichte

| Feld | Bedeutung |
|---|---|
| `coverage.reports` | Glob-Muster für Dateien in LCOV, Cobertura XML, OpenCover XML, JaCoCo XML, Clover XML oder Go-Abdeckungsprofile. Siehe [Abdeckung und Tests](coverage-and-tests.html). |
| `coverage.missingFiles` | `"uncovered"` (Standard) zählt Quelldateien, die kein Bericht erwähnt, als nicht abgedeckt, für die in den Berichten vorkommenden Sprachen; `"ignore"` lässt sie aus. |
| `coverage.exclude` | Dateien, von denen neben dem Testcode keine Abdeckung erwartet wird (Standard: `*.d.ts`- und `*.config.*`-Dateien). Ersetzt die Standardliste. |
| `tests.run` | Befehlszeile oder Liste davon, die vor der Analyse im Stammverzeichnis des Projekts in der System-Shell läuft, zum Beispiel `"dotnet test --logger trx"` oder `["npm test", "pytest --junitxml=reports/pytest.xml"]`. Ein fehlschlagender Befehl ist eine Warnung; die Analyse geht weiter. Läuft nur, wenn das Projekt vertrauenswürdig ist (`--trust`, siehe [Sicherheitsmodell](security.html)). Siehe [Die Tests vor der Analyse ausführen](coverage-and-tests.html#run-the-tests-before-the-analysis). |
| `tests.timeoutMinutes` | Zeitlimit jedes `tests.run`-Befehls in Minuten (Standard 60). Ein dann noch laufender Befehl wird mit allen von ihm gestarteten Prozessen beendet und als Warnung gemeldet; die Analyse geht weiter. |
| `tests.reports` | Glob-Muster für JUnit-XML- oder TRX-Dateien von Visual Studio. |
| `externalIssues.reports` | Glob-Muster für Berichte anderer Linter und Analysatoren in SARIF 2.1.0 oder ESLint JSON. Siehe [Externe Befunde](external-issues.html). |
| `externalIssues.types` | Befundtyp je externer Regel-ID (`external:<tool>:<rule>`, `*` passt auf beliebigen Text). Standard: Code Smell, oder Sicherheits-Hotspot für Regeln, die das Werkzeug als Sicherheit kennzeichnet. |
| `externalIssues.dotnetErrorLogs` | Das Fehlerprotokoll des Builds (SARIF) jeder `.csproj` und `.vbproj` für die Dateien dieses Projekts lesen (Standard `true`). Siehe [Fehlerprotokolle von .NET-Builds](external-issues.html#net-build-error-logs). |
| `externalIssues.effortMinutes` | Behebungsaufwand eines externen Befunds in Minuten (Standard 5). |
| `dependencies.enabled` | Die festgeschriebenen Paketversionen auf bekannte Schwachstellen prüfen (Standard `true`). Siehe [Verwundbare Abhängigkeiten](dependencies.html). |
| `dependencies.sources` | Datenbanken für Sicherheitshinweise: beliebige von `osv`, `github`, `nvd` (Standard: alle drei). |
| `dependencies.offline` | Nur den Cache der Sicherheitshinweise verwenden (Standard `false`). |
| `dependencies.cacheDir`, `dependencies.cacheHours` | Cache-Ordner (Standard: der des Benutzers; `null` schaltet ihn aus) und Lebensdauer einer Antwort (Standard 24 Stunden). Bei einem nicht vertrauenswürdigen Projekt wird ein Ordner außerhalb des Projekts durch den Standardordner ersetzt. |
| `dependencies.privatePackages` | `skip` (Standard): Pakete aus einer privaten Registry werden nicht an die Datenbanken gesendet und in einem Hinweis aufgeführt; `check`: auch sie senden. |
| `dependencies.timeoutSeconds` | Zeitlimit jeder Quelle (Standard 120). |
| `dependencies.exclude` | Paketnamen (Globs), die nie an die Quellen gesendet werden. |
| `dependencies.ignore` | Akzeptierte Schwachstellen: `{ "id", "reason", "package"?, "until"? }`. |

Die Befehlszeilenoptionen `--coverage`, `--tests`, `--run-tests` und `--external` ersetzen diese Listen; `--no-run-tests` überspringt `tests.run`.

## Neuer Code

`newCode.reference` setzt die git-Referenz, mit der neuer Code verglichen wird: `"auto"` (Standard), ein Branch, Tag oder Commit wie `"origin/main"`, oder `null`, um die Erkennung auszuschalten. Siehe [Neuer Code](new-code.html).

## Duplikate

| Feld | Standard | Bedeutung |
|---|---|---|
| `duplication.enabled` | `true` | Erkennung von Duplikaten ein- oder ausschalten. |
| `duplication.minTokens` | `100` | Mindestlänge eines duplizierten Blocks in Tokens. |
| `duplication.minLines` | `10` | Mindestzahl der Zeilen, über die sich ein Block erstrecken muss. |
| `duplication.exclude` | `[]` | Dateien, die analysiert, aber nicht auf Duplikate geprüft werden. |

## Quality Gate und Bewertungen

`qualityGate` definiert das Gate (siehe [Quality Gate](quality-gate.html)). `ratings.developmentCostMinutesPerLine` (Standard 30) und `ratings.maintainabilityThresholds` (Standard `[5, 10, 20, 50]`) passen die Wartbarkeitsbewertung an (siehe [Bewertungen und technische Schuld](ratings.html)).

## Schwellen

Alle Schwellen, die Qualis standardmäßig anwendet, und wo du sie änderst. Die Standardwerte entsprechen denen, die die meisten Codeanalyse-Werkzeuge verwenden.

| Schwelle | Standard | Ändern mit |
|---|---|---|
| Kognitive Komplexität einer Funktion | 15 | `rules["typescript:cognitive-complexity"].params.max`, `rules["csharp:cognitive-complexity"].params.max`, `rules["ruby:cognitive-complexity"].params.max` |
| Zyklomatische Komplexität einer Funktion (Regel standardmäßig ausgeschaltet) | 10 | `rules["typescript:function-complexity"].params.max`, `rules["csharp:function-complexity"].params.max`, `rules["ruby:function-complexity"].params.max` |
| Parameter einer Funktion | 7 | `rules["typescript:too-many-parameters"].params.max`, `rules["csharp:too-many-parameters"].params.max`, `rules["ruby:too-many-parameters"].params.max` |
| Codezeilen einer Datei | 1000 | `rules["typescript:file-too-long"].params.max`, `rules["csharp:file-too-long"].params.max`, `rules["ruby:file-too-long"].params.max` |
| Duplizierter Block | 100 Tokens, 10 Zeilen | `duplication.minTokens`, `duplication.minLines` |
| Wartbarkeitsbewertung: Grenzen der Schuldenquote für A, B, C, D | 5, 10, 20, 50 % | `ratings.maintainabilityThresholds` |
| Entwicklungskosten einer Zeile, für die Schuldenquote | 30 Min. | `ratings.developmentCostMinutesPerLine` |
| Quality Gate für neuen Code | 0 neue Befunde, 0 neue Sicherheits-Hotspots, Abdeckung ≥ 80 %, duplizierte Zeilen ≤ 3 % | `qualityGate` |
| Quality Gate für das ganze Projekt | Sicherheitsbewertung C oder besser, 0 fehlgeschlagene Tests, 0 nicht analysierte Dateien | `qualityGate` |

Ein Test des Repositorys gleicht diese Tabelle mit den Standardwerten im Code ab.

## Ausgabe

| Feld | Standard | Bedeutung |
|---|---|---|
| `output.dir` | `.qualis` | Ordner der Berichte, relativ zum Stammverzeichnis des Projekts. |
| `output.formats` | `["json"]` | `json` schreibt `report.json`, `sarif` schreibt `report.sarif`. |
| `output.includeSources` | `false` | Dateiinhalte in `report.json` einbetten, für Anzeigen ohne Zugriff auf die Quellen. |
| `output.history` | `20` | In `<dir>/history` aufbewahrte Analysen, die neueste eingeschlossen; `0` schaltet den Verlauf aus. |
