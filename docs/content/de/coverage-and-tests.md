---
title: Abdeckung und Tests
description: Codeabdeckung (LCOV, Cobertura, OpenCover, JaCoCo, Clover, Go) und Testergebnisse (JUnit XML, TRX) importieren.
source: fc96eb2e6a6ed3fb
---
Qualis liest die Berichte, die dein Test-Runner erzeugt. Konfiguriere sie mit `coverage.reports` und `tests.reports` (Glob-Muster) oder mit `--coverage` und `--tests`. Qualis kann die Tests vor der Analyse auch selbst ausführen, mit den Befehlen aus [`tests.run`](#run-the-tests-before-the-analysis).

## Die Tests vor der Analyse ausführen

`tests.run` enthält eine Befehlszeile oder eine Liste davon, die `qualis analyze` ausführt, bevor es einen Bericht liest. Die Befehle sind werkzeugunabhängig: Qualis übergibt jeden an die System-Shell (`/bin/sh` unter Linux und macOS, `cmd.exe` unter Windows), genau so, wie du ihn im Terminal eingeben würdest. Jeder Test-Runner funktioniert also, und die Syntax der Shell (`&&`, Pipes, Umleitungen, Variablen) steht zur Verfügung.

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

- Die Befehle laufen im Stammverzeichnis des Projekts (dem analysierten Ordner), nacheinander in der angegebenen Reihenfolge. Um beim ersten Fehler anzuhalten, schreibe sie als einen mit `&&` verbundenen Befehl.
- Ihre Ausgabe erscheint fortlaufend im Terminal (auf stderr, damit stdout nur die Zusammenfassung enthält), jeweils eingeleitet durch `$ <command>`. `--quiet` blendet sie aus.
- Ein Befehl, der fehlschlägt, meist weil Tests fehlgeschlagen sind, hält die Analyse **nicht** an: Qualis vermerkt eine Warnung in `diagnostics` des Berichts, mit dem Exit-Code und den letzten Zeilen der Ausgabe, führt die nächsten Befehle aus und liest dann die Berichte, die sie geschrieben haben. Fehlgeschlagene Tests werden aus den Berichten gezählt und lassen das Standard-Quality-Gate scheitern (`testFailures`). Der Build bricht also trotzdem aus dem richtigen Grund ab, und der Bericht zeigt, welche Tests fehlgeschlagen sind. Ein Programm, das nicht gefunden wird, schlägt auf dieselbe Weise fehl (Exit-Code 127 mit `/bin/sh`).
- Die Tests zuerst auszuführen aktualisiert auch, was die Analyse neben Test- und Abdeckungsberichten liest: Zum Beispiel kompiliert `dotnet test` die Projekte und schreibt ihre [Fehlerprotokolle des Builds](external-issues.html#net-build-error-logs) neu.
- Nach den Befehlen warnt Qualis vor jedem von der Konfiguration gefundenen Test- oder Abdeckungsbericht, der älter ist als der Lauf: Die Befehle haben ihn nicht neu geschrieben, er kann also von einem früheren Lauf stammen.

Die Befehle stammen aus dem Repository und laufen deshalb nur, wenn das Projekt vertrauenswürdig ist: `qualis analyze --trust`, `QUALIS_TRUST=1` oder ein Ja, wenn Qualis im Terminal fragt. Sonst werden sie mit einer Warnung übersprungen (siehe [Sicherheitsmodell](security.html)).

`qualis analyze --no-run-tests` überspringt die Befehle, etwa in einer Pipeline, in der ein früherer Schritt die Tests schon ausgeführt hat; `--run-tests <command>` (wiederholbar) ersetzt die Liste für einen Lauf.

## Wenn es keine Daten gibt

Qualis führt die Tests nur aus, wenn `tests.run` es verlangt und das Projekt vertrauenswürdig ist: Ohne Bericht bleiben die Werte für Tests und Abdeckung leer. Der Bericht nennt den Grund dann in `analysis.missingData.tests` und `analysis.missingData.coverage`, und die Zusammenfassung von `qualis analyze` sowie die Karten Tests und Abdeckung der UI zeigen ihn:

| Grund | Bedeutung |
|---|---|
| `not-configured` | Es ist kein Berichtsmuster gesetzt (`tests.reports`, `coverage.reports`). |
| `no-match` | Keine Datei passt zu den Mustern: Meist wurden die Tests nicht oder ohne Bericht ausgeführt. |
| `not-trusted` | `tests.run` wurde übersprungen, weil das Projekt nicht vertrauenswürdig ist. |
| `command-failed` | `tests.run` lief, schrieb aber keinen Bericht, den die Muster treffen. |
| `unmatched-files` | Die Abdeckungsberichte nennen keine der analysierten Dateien. |
| `no-test-code` | Das Projekt hat keinen Testcode (`tests.sources`) und keinen Bericht. |

Jeder Eintrag hat eine `message` und ein `fix`. Verwendet das Projekt Vitest, Jest, Mocha, den Test-Runner von Node oder ein .NET-Testprojekt, enthält `runner` den Befehl, der die Tests ausführt und einen für Qualis lesbaren Bericht schreibt, zum Beispiel `npx vitest run --reporter=default --reporter=junit --outputFile.junit=junit.xml` (mit `--coverage --coverage.reporter=lcov` für die Abdeckung) oder `dotnet test --logger trx --results-directory TestResults`. Dafür liest Qualis nur `package.json` und die Projektdateien: Es wird nichts ausgeführt.

In einer Solution wird jedes Projekt in seinem eigenen Ordner analysiert und braucht daher eigene Berichte: Führe die Tests jedes Projekts aus (oder setze `tests.run` in der `qualis.config.json` des Projekts) und verwende Muster wie `**/junit.xml`, die innerhalb des Projektordners treffen.

## Abdeckung

| Format | Erzeugt von |
|---|---|
| LCOV (`lcov.info`) | Vitest, Jest, c8, nyc, Istanbul, SimpleCov (simplecov-lcov), viele andere |
| Cobertura XML | coverlet / `dotnet test --collect "XPlat Code Coverage"`, coverage.py für Python, viele andere |
| OpenCover XML | coverlet mit `Format=opencover`, OpenCover, AltCover |
| JaCoCo XML (`jacoco.xml`) | JaCoCo mit Maven (`jacoco:report`) oder Gradle (`jacocoTestReport`, XML aktiviert), Kotlin und andere JVM-Sprachen |
| Clover XML (`clover.xml`) | PHPUnit (`--coverage-clover`), OpenClover, Istanbul / Jest (Reporter `clover`) |
| Go-Abdeckungsprofil | `go test -coverprofile=coverage.out ./...` |

Das Format wird am Inhalt erkannt. Pfade im Bericht werden den analysierten Dateien relativ zum Stammverzeichnis des Projekts, zum Ordner des Berichts oder zu den `<source>`-Verzeichnissen einer Cobertura-Datei zugeordnet; Berichte aus einem anderen Ordner oder Container werden über ein eindeutiges Pfadende zugeordnet. Dateien des Berichts ohne Entsprechung werden in einer Warnung gezählt.

- **JaCoCo** benennt Dateien nach Paket und Quelldatei (`com/example/Cart.java`), ohne den Quellordner: Qualis ordnet sie der einzigen analysierten Datei zu, deren Pfad so endet (zum Beispiel `src/main/java/com/example/Cart.java`).
- **Go**-Profile benennen Dateien nach Importpfad (`example.com/shop/internal/cart/cart.go`): Qualis liest die Zeile `module` der `go.mod`-Dateien oberhalb der analysierten `.go`-Dateien und überträgt den Pfad in den Ordner dieses Moduls, sodass auch Repositorys mit mehreren Modulen funktionieren. Ohne passende `go.mod` wird der Pfad über sein Ende zugeordnet. Dateien außerhalb eines Moduls (`_/abs/path/file.go`) werden als absolute Pfade gelesen.
- **Clover**-Dateien werden über ihr Attribut `path` zugeordnet (in den meisten Berichten absolut).

Abdeckung zählt nur für analysierte Dateien. Für Java, Kotlin, PHP oder Go braucht sie also ein [Plugin](plugins.html) für diese Sprache.

| Messwert | Definition |
|---|---|
| Abzudeckende Zeilen | Zeilen, die der Bericht als ausführbar aufführt (`DA`-Einträge von LCOV, Zeilen von Cobertura, Sequence Points von OpenCover, Zeilen mit Instruktionen bei JaCoCo, `stmt`-Zeilen von Clover, Zeilen von Go-Blöcken mit Anweisungen). Eine Zeile, die nur Zweigeinträge hat, zählt ihre Bedingungen, nicht sich selbst: Die V8-Abdeckung von Vitest schreibt solche Einträge auf JSX-Zeilen. |
| Zeilenabdeckung | Abgedeckte Zeilen ÷ abzudeckende Zeilen × 100. |
| Zweigabdeckung | Abgedeckte Bedingungen ÷ abzudeckende Bedingungen × 100 (aus `BRDA`-Einträgen von LCOV, `condition-coverage` von Cobertura, Branch Points von OpenCover, `mb`/`cb`-Zählern von JaCoCo oder `cond`-Zeilen von Clover). Go-Profile haben keine Zweigdaten. |
| Abdeckung | (abgedeckte Zeilen + abgedeckte Bedingungen) ÷ (abzudeckende Zeilen + abzudeckende Bedingungen) × 100. |

### Dateien, die in den Berichten fehlen

Test-Runner melden meist nur die Dateien, die die Tests geladen haben: Eine Seite oder ein Modul, das kein Test importiert, taucht gar nicht auf, und es zu ignorieren würde die Abdeckung beschönigen. Standardmäßig (`coverage.missingFiles: "uncovered"`) zählt Qualis deshalb jede analysierte Quelldatei, die kein Bericht erwähnt, als **nicht abgedeckt**. Ihre abzudeckenden Zeilen sind die, die ein Abdeckungswerkzeug instrumentieren würde, sofern das Sprach-Plugin sie liefert (`executableLines`), sonst ihre Codezeilen. Das gilt nur für Sprachen, die in mindestens einem Bericht vorkommen: Ein Projekt mit TypeScript-Abdeckung und ohne .NET-Abdeckung wird für seine C#-Dateien nicht bestraft. Im Bericht haben diese Dateien `coverage.notInReports: true`.

> [!NOTE]
> Die abzudeckenden Zeilen einer fehlenden Datei sind eine Schätzung. Das C#-Plugin zählt Anweisungen, die geschweiften Klammern von Methodenrümpfen, Ausdrucksrümpfe und Initialisierer, wie coverlet; bei einem realen Projekt lag das Ergebnis innerhalb von 6 % der von coverlet instrumentierten Zeilen, und Schnittstellen zählen keine Zeilen. Das TypeScript-Plugin zählt die erste Zeile jeder Anweisung, wie Istanbul und Vitest; Node.js und c8 melden jede Zeile, daher wiegt neben ihren Berichten eine fehlende Datei weniger als eine aufgeführte. Das Ruby-Plugin markiert die Zeilen, die auch das Ruby-Modul `Coverage` markieren würde. Konfiguriere deinen Test-Runner für genaue Werte so, dass er alle Quelldateien meldet (zum Beispiel `coverage.include` von Vitest, `--all` von c8), oder setze `coverage.missingFiles` auf `"ignore"`, um solche Dateien auszulassen.

Von Testcode ([`tests.sources`](configuration.html#test-code)) wird nie Abdeckung erwartet: Er bleibt aus den Berichten und den fehlenden Dateien heraus. Andere Dateien schließt du mit `coverage.exclude` aus; die Standardliste enthält `**/*.d.ts`, `**/*.config.{js,cjs,mjs,ts,cts,mts}`, `**/*.{gemspec,rake,ru}`, `**/config/{application,boot,environment,importmap,puma,routes}.rb`, `**/config/{environments,initializers}/**/*.rb` und `**/db/{migrate/**/*,seeds}.rb`. Wenn du `coverage.exclude` setzt, ersetzt das diese Liste.

OpenCover-Berichte zählen *Sequence Points* (Anweisungen) statt Zeilen: Qualis gibt jeder Zeile, die ein Sequence Point umfasst, dessen Besuchszahl und zählt jeden Branch Point als eine Bedingung seiner Zeile. Generierte Dateien (zum Beispiel die `obj/`-Ausgabe von Quellgeneratoren) gehören nicht zur Analyse und bleiben aus den Summen heraus; deshalb kann die Abdeckung leicht von der Zusammenfassung in der OpenCover-Datei abweichen.

JaCoCo misst Bytecode-Instruktionen: Eine Zeile ist abgedeckt, wenn mindestens eine ihrer Instruktionen gelaufen ist (`ci` > 0), und jeder ihrer Zweige (`mb` + `cb`) ist eine Bedingung.

Ein Go-Profil ist eine Liste von Blöcken mit einer Anweisungs- und einer Ausführungszahl: Jede Zeile, die ein Block umfasst, erhält seine Zahl, eine Zeile ist also abgedeckt, wenn irgendein Block darauf gelaufen ist. Blöcke ohne Anweisungen werden übersprungen. Aus mehreren Läufen zusammengeführte Profile können Blöcke wiederholen; ihre Zahlen werden addiert.

Clover-Berichte unterscheiden sich je nach Werkzeug. OpenClover schreibt je Zweig eine `cond`-Zeile mit der Angabe, wie oft er wahr und falsch war: Qualis zählt zwei Bedingungen, jede abgedeckt, wenn ihre Zahl über null liegt. Istanbul (die standardmäßige `clover.xml` von Jest) schreibt auf eine `cond`-Zeile die abgedeckten (`truecount`) und nicht abgedeckten (`falsecount`) Zweige der Zeile, und Qualis zählt sie so; unterscheidbar sind beide, weil Istanbul zusätzlich den `count` der Zeile schreibt. `method`-Zeilen markieren Deklarationen und sind, wie bei LCOV, keine abzudeckenden Zeilen. Jest schreibt standardmäßig sowohl `clover.xml` als auch `lcov.info`: Importiere eine davon.

Der Bericht hält für jede Datei die abgedeckten, nicht abgedeckten und teilweise abgedeckten Zeilen fest, damit Anzeigen den Quelltext einfärben können.

## Tests

| Format | Erzeugt von |
|---|---|
| JUnit XML | Vitest, Jest (jest-junit), Node.js (`--test-reporter=junit`), pytest, Maven Surefire, viele andere |
| TRX | `dotnet test --logger trx` |

Der Test-Runner von Node schreibt Tests der obersten Ebene direkt unter `<testsuites>`, ohne `<testsuite>`: Qualis fasst sie zu einer Suite je Testdatei zusammen (ihr Attribut `file`, relativ zum Projekt).

Der Bericht enthält die Suites und jeden Testfall mit Status (`passed`, `failed`, `error`, `skipped`), Dauer und Fehlermeldung, dazu die Summen und die Erfolgsquote: bestandene Tests ÷ ausgeführte Tests × 100.
