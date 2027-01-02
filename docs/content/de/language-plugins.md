---
title: Leitfaden für Sprach-Plugins
description: Der vollständige technische Vertrag eines Qualis-Sprach-Plugins für alle, die eine neue Programmiersprache hinzufügen: Protokoll, Manifest, Regeln, Befunde, Positionen, Unterdrückungen, jede Metrik, Fehler, Tests, Paketierung und Vertrauen.
source: 94d3320cba1805f7
---
Dieser Leitfaden ist die Referenz für alle, die Qualis um eine Programmiersprache erweitern. Er beschreibt Nachricht für Nachricht und Feld für Feld, was der Host sendet, was ein Sprach-Plugin antworten muss und wie der Core jeden Wert verwendet. [Ein Plugin schreiben](plugins.html) ist die kurze Einführung; diese Seite ist der vollständige Vertrag. Jede Aussage hier entspricht dem Code des Hosts ([`packages/core/src/plugins`]({{tree-url}}/packages/core/src/plugins), [`packages/core/src/analyze.ts`]({{tree-url}}/packages/core/src/analyze.ts)), dem API-Paket ([`packages/plugin-api`]({{tree-url}}/packages/plugin-api)) und den Schemas ([`packages/schema/schemas`]({{tree-url}}/packages/schema/schemas)) dieser Version.

Ein Sprach-Plugin ist korrekt, wenn es für jede Datei, für die es zuständig ist, nur Befunde eingeschalteter Regeln an genauen Positionen zurückgibt, die Kommentare zum Unterdrücken beachtet und Messwerte nach den Definitionen unten liefert, sodass eine Datei deiner Sprache genauso gemessen wird wie eine TypeScript- oder C#-Datei.

## Was das Plugin tut und was der Core tut

| Das Plugin | Der Core |
|---|---|
| Deklariert seine Sprach-IDs, Dateiendungen und Regeln (das Manifest). | Findet die Dateien, ordnet jede anhand der Endung einem Plugin zu und liest sie (UTF-8, ohne BOM). |
| Parst jede Datei und führt die eingeschalteten Regeln darauf aus. | Entscheidet, welche Regeln eingeschaltet sind, mit Parametern, Schweregrad und Geltungsbereich (Produktiv- oder Testcode). |
| Wendet die `qualis-ignore-*`-Kommentare zum Unterdrücken an. | Verwirft Befunde von Regeln, die ausgeschaltet, für die Datei ausgeschlossen oder für Testcode nicht vorgesehen sind. |
| Gibt die Messwerte der Datei und jeder Funktion zurück, die Halstead-Werte, die Codezeilen, die ausführbaren Zeilen und die Tokens für Duplikate. | Berechnet alles andere: Duplikate, Abdeckung, Tests, neuen Code, Bewertungen, technische Schuld, Wartbarkeitsindex, Hotspots, das Quality Gate und den Bericht. |

Das Plugin sieht keine andere Konfiguration als seine eigenen Optionen, liest nie Abdeckung oder git und berechnet nie Bewertungen. Beschränke es auf Parsen und Messen.

## Einen Transport wählen

| | Modul im selben Prozess | Eigener Prozess |
|---|---|---|
| Geschrieben in | JavaScript oder TypeScript | Jede Sprache |
| Läuft | Im Node.js-Prozess von Qualis | Als Kindprozess; JSON-RPC 2.0 über stdin/stdout |
| Einstiegspunkt | Standardexport eines npm-Pakets: ein Plugin-Objekt oder eine Funktion (auch asynchron), die eines zurückgibt | Jede ausführbare Datei, gestartet mit den konfigurierten `command` und `args` |
| Validierung der Ergebnisse | Manifest immer; Dateiergebnisse nur mit `--strict-plugins` | Manifest und jedes Ergebnis, immer |
| Typische Verwendung | Ein auf npm verfügbarer Parser (TypeScript-Compiler, tree-sitter in WebAssembly) | Der Compiler oder Parser der Sprache selbst (Roslyn für C#, `ast` für Python, `go/parser` für Go) |
| Referenz | [`plugins/csharp`]({{tree-url}}/plugins/csharp) (tree-sitter), [`plugins/typescript`]({{tree-url}}/plugins/typescript) | [`plugins/roslyn/dotnet`]({{tree-url}}/plugins/roslyn/dotnet) |

Ziehe in beiden Fällen den offiziellen Parser der Sprache vor: Die Messwerte sind nur so gut wie der Syntaxbaum. Mit einem Parser, der Syntaxfehler toleriert (tree-sitter, Roslyn, der TypeScript-Compiler), kann das Plugin auch eine Datei messen, die nicht kompiliert.

## Lebenszyklus

Jede Analyse lädt jedes konfigurierte Plugin einmal, danach:

1. **initialize** (nur Prozess-Plugins; ein Modul wird direkt gelesen): Der Host fragt nach dem Manifest und validiert es.
2. **prepare**, einmal, mit allen dem Plugin zugeordneten Dateien und den eingeschalteten Regeln. Wird nur aufgerufen, wenn das Plugin in dieser Analyse für mindestens eine Datei zuständig ist.
3. **analyzeFile**, einmal je Datei, **eine Anfrage nach der anderen**, Dateien in der Reihenfolge, in der sie gefunden wurden. Verschiedene Plugins laufen parallel, aber ein Plugin erhält nie zwei Anfragen gleichzeitig.
4. **shutdown** (`dispose()` bei einem Modul), einmal am Ende, auch wenn die Analyse fehlschlägt. Ein Prozess erhält danach die Benachrichtigung `exit`.

Zwischen Anfragen darf Zustand bestehen bleiben: Baue in `prepare` ein projektweites Modell auf (Typen, Symboltabellen, eine Kompilierung) und verwende es für jede Datei wieder. Das Plugin wird für jede Analyse neu gestartet, ein Cache muss also keine Läufe überdauern. Bei einer Solution (mehrere Projekte in einem Ordner) ist jedes Projekt eine eigene Analyse mit eigener Plugin-Instanz.

## Das Prozessprotokoll

Der Host startet `command args` mit dem Arbeitsverzeichnis `cwd` (relativ zum Stammverzeichnis des Projekts, das auch der Standard ist) und der Umgebung von Qualis samt `env`. Dann spricht er **JSON-RPC 2.0** ([Spezifikation](https://www.jsonrpc.org/specification)) über die Standardströme des Kindprozesses:

- **stdin und stdout enthalten nur Protokollnachrichten**: ein JSON-Objekt je Zeile, UTF-8, mit `\n` abgeschlossen. Formatiere das JSON nicht mehrzeilig und schreibe nichts anderes nach stdout: Jede Zeile, die kein JSON ist, wird zu einer Warnung in den Diagnosen des Berichts ("wrote a non-JSON line to stdout"). Leere den Puffer nach jeder Nachricht.
- **stderr ist frei** für deine eigenen Protokolle. Der Host bewahrt die letzten 8 KB auf und zeigt sie, wenn der Prozess unerwartet endet.
- Die IDs der Anfragen sind vom Host gewählte Ganzzahlen. Beantworte jede Anfrage mit derselben `id`, entweder mit `result` oder mit `error`, nie mit beidem.
- Ignoriere Benachrichtigungen, die du nicht kennst (Nachrichten ohne `id`); beantworte unbekannte Anfragen mit dem Fehler `-32601` (Methode nicht gefunden).

### initialize

```json title="request"
{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"apiVersion":1,"host":{"name":"qualis","version":"0.1.1"}}}
```

| Param | Typ | Bedeutung |
|---|---|---|
| `apiVersion` | `1` | Version des Vertrags, die der Host spricht. Ist es keine Version, die du implementierst, antworte mit dem Fehler `-32602` (ungültige Parameter) und einer klaren Meldung. |
| `host.name`, `host.version` | string | Nur für deine Protokolle. |

**Ergebnis**: das Manifest (siehe [Das Manifest](#the-manifest)). Zeitlimit: 30 s. Ein ungültiges Manifest bricht die Analyse mit einem Fehler ab, der die Schemaverstöße aufführt.

### prepare

```json title="request"
{"jsonrpc":"2.0","id":2,"method":"prepare","params":{"baseDir":"/work/repo","files":[{"path":"src/app.py","absolutePath":"/work/repo/src/app.py","language":"python"}],"options":{"strict":true},"rules":[{"id":"python:bare-except","params":{}}]}}
```

| Param | Typ | Bedeutung |
|---|---|---|
| `baseDir` | string | Absoluter Pfad des Stammverzeichnisses des Projekts. |
| `files[]` | `{ path, absolutePath, language }` | Alle Dateien, die diesem Plugin in dieser Analyse zugeordnet sind. `path` ist relativ zu `baseDir`, mit normalen Schrägstrichen; er identifiziert die Datei im Bericht. `language` ist eine deiner Sprach-IDs. |
| `options` | object | Die `options` des Eintrags dieses Plugins in `qualis.config.json`, wie geschrieben (`{}`, wenn sie fehlen). Validiere sie selbst. |
| `rules[]` | `{ id, params }` | Die in dieser Analyse eingeschalteten Regeln dieses Plugins (dieselbe Liste, die jedes `analyzeFile` erhält). |

**Ergebnis**: `null`. Zeitlimit: 30 min, für Plugins, die ein Projekt bauen oder wiederherstellen. Verwende `prepare` für projektweite Arbeit, nie für Arbeit je Datei, auf die der Benutzer zweimal warten würde.

### analyzeFile

```json title="request"
{"jsonrpc":"2.0","id":3,"method":"analyzeFile","params":{"file":{"path":"src/app.py","absolutePath":"/work/repo/src/app.py","language":"python"},"content":"def f(x):\n    ...\n","rules":[{"id":"python:bare-except","params":{}}]}}
```

| Param | Typ | Bedeutung |
|---|---|---|
| `file` | `{ path, absolutePath, language }` | Wie in `prepare`. |
| `content` | string | Der Text der Datei, als UTF-8 dekodiert, ohne Byte Order Mark. Analysiere diese Zeichenkette, nicht die Datei auf der Festplatte: Jede zurückgegebene Position bezieht sich auf sie. |
| `rules[]` | `{ id, params }` | Eingeschaltete Regeln mit ihren geltenden Parametern: Jeder deklarierte Parameter ist vorhanden, mit dem Wert aus der Konfiguration, wenn er den deklarierten Typ hat, sonst mit dem Standardwert. |

**Ergebnis**: eine Dateianalyse (siehe [Die Dateianalyse](#the-file-analysis)). Zeitlimit: 2 min je Datei. Dateien über 2 MB werden nie gesendet (der Core überspringt sie als generierten oder minifizierten Code).

### shutdown und exit

`shutdown` (Parameter `{}`, Zeitlimit 10 s) bittet das Plugin, seine Ressourcen freizugeben; antworte `null`. Es folgt die Benachrichtigung `exit`: Beende den Prozess. Ist er 2 s später nicht beendet, bricht der Host ihn ab.

### log (Plugin → Host)

```json title="notification"
{"jsonrpc":"2.0","method":"log","params":{"level":"warning","message":"pyproject.toml not found: using Python 3.12 grammar"}}
```

Kann jederzeit gesendet werden. `warning` und `error` werden zu Diagnosen des Berichts unter deiner Plugin-ID; `debug` und `info` werden nur mit `qualis analyze --verbose` ausgegeben. Bei einem Problem mit einer bestimmten Datei ist ein Eintrag in `diagnostics` im Ergebnis dieser Datei besser: Er enthält den Dateipfad.

### Fehler

Beantworte eine fehlgeschlagene Anfrage mit einem üblichen JSON-RPC-Fehlerobjekt; der Host zeigt dem Benutzer `message`, formuliere sie also genau.

| Code | Verwendung |
|---|---|
| `-32700` | Eine Zeile, die kein gültiges JSON ist (antworte mit `id: null`). |
| `-32601` | Unbekannte Methode. |
| `-32602` | Ungültige Parameter, etwa eine nicht unterstützte `apiVersion` oder ungültige `options`. |
| `-32603` | Jeder andere Fehler. |

### Ein vollständiger Austausch

```text title="stdin / stdout"
→ {"jsonrpc":"2.0","id":1,"method":"initialize","params":{"apiVersion":1,"host":{"name":"qualis","version":"0.1.1"}}}
← {"jsonrpc":"2.0","id":1,"result":{"apiVersion":1,"id":"python","name":"Python","version":"0.1.0","languages":[{"id":"python","name":"Python","extensions":[".py"]}],"rules":[…]}}
→ {"jsonrpc":"2.0","id":2,"method":"prepare","params":{"baseDir":"/work/repo","files":[…],"options":{},"rules":[{"id":"python:bare-except","params":{}}]}}
← {"jsonrpc":"2.0","id":2,"result":null}
→ {"jsonrpc":"2.0","id":3,"method":"analyzeFile","params":{"file":{…},"content":"…","rules":[…]}}
← {"jsonrpc":"2.0","method":"log","params":{"level":"debug","message":"parsed src/app.py in 4 ms"}}
← {"jsonrpc":"2.0","id":3,"result":{"issues":[…],"measures":{…},"functions":[…],"halstead":{…},"codeLines":[…],"executableLines":[…],"cpdTokens":[…]}}
→ {"jsonrpc":"2.0","id":4,"method":"shutdown","params":{}}
← {"jsonrpc":"2.0","id":4,"result":null}
→ {"jsonrpc":"2.0","method":"exit"}
```

`runStdioPlugin(plugin)` aus `@qualis/plugin-api` ([`packages/plugin-api/src/stdio.ts`]({{tree-url}}/packages/plugin-api/src/stdio.ts)) ist die Referenzimplementierung der Plugin-Seite in 90 Zeilen; [`plugins/roslyn/dotnet/Qualis.Roslyn/PluginServer.cs`]({{tree-url}}/plugins/roslyn/dotnet/Qualis.Roslyn/PluginServer.cs) ist dieselbe Schleife in C#.

## Das API-Paket

`@qualis/plugin-api` enthält die Typen des Vertrags und die Hilfsfunktionen für ein Plugin im selben Prozess:

| Export | Was es ist |
|---|---|
| `definePlugin`, `defineRule`, `PLUGIN_API_VERSION` | Typisieren das Plugin-Objekt (ein Sprach-Plugin oder ein Regelpaket) und eine Regeldefinition; die API-Version, `1`. |
| `PluginManifest`, `RuleDefinition`, `Reference`, `RuleParameter`, `LanguageDescriptor` | Das Manifest und seine Teile. |
| `AnalyzeFileRequest`, `PrepareContext`, `EnabledRule` | Was `analyzeFile` und `prepare` erhalten. |
| `FileAnalysis`, `RulePackAnalysis`, `FileMeasures`, `PluginIssue`, `TextRange`, `SecondaryLocation`, `PluginDiagnostic`, `FunctionMetrics`, `HalsteadCounts`, `CpdToken` | Was sie zurückgeben. |
| `LineIndex` | Zeilen- und Spaltenpositionen von Offsets in einem Text, mit den [Zeilenkonventionen](#positions). |
| `Suppressions`, `CommentInfo` | Die Direktiven zum Unterdrücken in den Kommentaren einer Datei. |
| `HalsteadCounter` | Zählt Operatoren und Operanden für die Halstead-Werte. |
| `runStdioPlugin` | Stellt ein Plugin-Objekt über das Prozessprotokoll bereit. |

## Die Schnittstelle im selben Prozess

Der Standardexport eines Moduls ist ein Plugin-Objekt oder eine Funktion, die eines zurückgibt (die Funktion erhält keine Argumente; Optionen kommen in `prepare` an). Das Objekt besteht aus dem Manifest und drei Methoden; die Typen stammen aus `@qualis/plugin-api`:

```ts title="src/index.ts"
import { definePlugin, LineIndex, PLUGIN_API_VERSION, Suppressions, type FileAnalysis } from "@qualis/plugin-api";
import { RULES } from "./rules.js";

export default async function createPlugin() {
  const parser = await loadParser(); // once per process
  return definePlugin({
    apiVersion: PLUGIN_API_VERSION,
    id: "go",
    name: "Go",
    version: "1.0.0",
    languages: [{ id: "go", name: "Go", extensions: [".go"] }],
    rules: RULES.map((r) => r.definition),
    prepare({ baseDir, files, options, rules, log }) {
      // project-wide work; throw to report that the plugin cannot run
    },
    analyzeFile({ file, content, rules }): FileAnalysis {
      const tree = parser.parse(content);
      const lines = new LineIndex(content);
      // … issues, measures, functions, halstead, codeLines, executableLines, cpdTokens
    },
    dispose() {
      parser.delete();
    },
  });
}
```

`prepare` und `analyzeFile` dürfen synchron sein oder ein Promise zurückgeben. `log.log(level, message)` verhält sich in `prepare` wie die Benachrichtigung `log`. Ein Modul kann stattdessen `{ command, args, env }` zurückgeben, um als Prozess gestartet zu werden (siehe [Paketierung](#packaging)).

## Das Manifest

Schema: [`plugin-manifest.schema.json`](schemas/plugin-manifest.schema.json). Der Host validiert es beim Laden des Plugins und lehnt das Plugin bei jedem Verstoß ab.

| Feld | Pflicht | Regeln |
|---|---|---|
| `apiVersion` | ja | `1`. |
| `kind` | nein | `language` (Standard) oder `rule-pack`. Dieser Leitfaden behandelt `language`. |
| `id` | ja | `^[a-z][a-z0-9-]*$`, zum Beispiel `go`, `python`, `kotlin`. Sie steht vor jeder Regel-ID und identifiziert das Plugin im Bericht. Zwei geladene Plugins mit derselben ID brechen die Analyse ab. |
| `name` | ja | Anzeigename: `Go`. |
| `version` | ja | Version des Plugins (semver empfohlen), im Bericht unter `tool.plugins` festgehalten. |
| `description`, `homepage` | nein | Angaben zur Anzeige. |
| `languages[]` | ja, mindestens eine | `{ id, name, extensions }`. `id` entspricht `^[a-z][a-z0-9+#.-]*$`; `extensions` sind klein geschrieben und beginnen mit einem Punkt (`^\.[a-z0-9.+-]+$`). |
| `rules[]` | ja (darf leer sein) | Regeldefinitionen (siehe [Regeln](#rules)). Jede ID muss mit `<plugin id>:` beginnen und eindeutig sein. |

**Wie Dateien zugeordnet werden.** Der Core wandelt jeden Dateipfad in Kleinbuchstaben um und nimmt die **längste** registrierte Endung, auf die er endet. `.d.ts` könnte also getrennt von `.ts` beansprucht werden, und `App.GO` gehört zu `.go`. Beanspruchen zwei Sprach-Plugins dieselbe Endung, behält sie das in der Konfiguration zuerst genannte, und der Bericht erhält eine Warnung. Wähle die Sprach-ID mit Bedacht: Regelpakete wählen Dateien nach Sprach-ID aus, `go` sollte also für jedes Plugin, das je Regeln dafür ergänzt, Go bedeuten. Dateien werden nur nach Endung beansprucht: Eine Datei, die genau wie eine Endung heißt (`.env`), gehört dazu, aber Namen ohne gemeinsame Endung (`Dockerfile`, `.env.local`) lassen sich derzeit nicht beanspruchen.

## Regeln

Schema: `RuleDefinition` in [`common.schema.json`](schemas/common.schema.json). Die Metadaten der Regeln lesen Benutzer in `qualis rules`, im Bericht und im Regelkatalog; sie sind also Teil des Produkts, keine Verzierung.

| Feld | Pflicht | Bedeutung |
|---|---|---|
| `id` | ja | `<plugin id>:<rule name>`, passend zu `^[a-z][a-z0-9-]*:[a-z0-9][a-z0-9-]*$`, zum Beispiel `go:unchecked-error`. Benenne eine veröffentlichte ID nie um: Konfigurationen und Kommentare zum Unterdrücken verweisen darauf. |
| `name` | ja | Ein Satz, der die Erwartung ausdrückt: "Errors returned by functions should be checked". |
| `languages` | ja | IDs der Sprachen, für die die Regel gilt. **Der Host filtert nicht nach diesem Feld**: Ein Plugin mit mehreren Sprachen erhält für jede Datei dieselben eingeschalteten Regeln und muss die überspringen, die nicht für `file.language` gelten. |
| `type` | ja | `bug` (Zuverlässigkeit), `vulnerability` (Sicherheit), `security-hotspot` (Sicherheitscode, den ein Mensch prüfen muss) oder `code-smell` (Wartbarkeit). Der Typ entscheidet, welche Bewertung der Befund beeinflusst und ob er als technische Schuld zählt (nur Code Smells). |
| `severity` | ja | `blocker`, `critical`, `major`, `minor`, `info`. Der schlimmste Schweregrad der Bugs bestimmt die Zuverlässigkeitsbewertung (blocker E, critical D, major C, minor B, info A), ebenso bei Schwachstellen und Sicherheit; das Standard-Quality-Gate scheitert an jedem Blocker. Benutzer können ihn überschreiben. |
| `tags` | ja (darf leer sein) | Schlagwörter in Kleinbuchstaben; nimm die CWE (`cwe-396`) auf, wenn es eine gibt. |
| `enabledByDefault` | ja | `true` für Regeln mit wenigen falschen Treffern, die jedes Projekt befolgen sollte; `false` für Regeln, die Ansichtssache sind oder viel melden. |
| `effortMinutes` | ja | Übliche Zeit, um einen Befund zu beheben. Bei Code Smells ist sie die technische Schuld, die die Wartbarkeitsbewertung bestimmt. Ein Befund kann ein eigenes `effortMinutes` haben, wenn der Aufwand vom Fall abhängt (zum Beispiel davon, wie weit eine Funktion eine Schwelle überschreitet). |
| `scope` | nein | `main` (Produktivcode), `test` oder `all`. Standard: `all` für Bugs, `main` für die anderen Typen. Der Core wendet ihn an; das Plugin analysiert Testdateien wie alle anderen. |
| `description` | ja | Was die Regel meldet, in ein oder zwei Sätzen. |
| `rationale` | ja | Warum es wichtig ist, **mit eigenen Worten**, im Einklang mit den Verweisen. |
| `exceptions` | nein | Fälle, die die Regel absichtlich nicht meldet. |
| `noncompliantExample`, `compliantExample` | nein, aber erwartet | Vollständige, parsbare Codebeispiele in der Sprache des Plugins. Deine Tests müssen prüfen, dass das erste die Regel auslöst und das zweite nicht. |
| `params[]` | nein | `{ name, description, type, default }`; `name` entspricht `^[a-zA-Z][a-zA-Z0-9]*$`, `type` ist `integer`, `number`, `string` oder `boolean`. Der Core prüft den Typ des konfigurierten Werts und nimmt sonst mit einer Warnung den Standardwert. |
| `references[]` | ja, mindestens eine | `{ publisher, id?, title, url }`, `url` muss mit `https://` beginnen. |
| `supersedes[]` | nein | IDs der Regeln, die diese Regel ersetzt, wenn sie läuft. Gedacht für Regelpakete (siehe [Ein Plugin schreiben](plugins.html#language-plugins-and-rule-packs)). |

### Verweise

Jede Regel nennt mindestens eine Quelle einer maßgeblichen Stelle, mit Link auf den genauen Abschnitt:

- die Sprachspezifikation oder die Dokumentation des Anbieters (die Go-Spezifikation, die Python Language Reference und PEPs, Microsoft Learn, docs.oracle.com);
- einen Standard: MITRE CWE, ISO/IEC 5055 (OMG ASCQM), NIST, RFCs der IETF, für Sicherheit die OWASP Cheat Sheets;
- bei einer Metrik die ursprüngliche Veröffentlichung (McCabe für die zyklomatische Komplexität, Campbell für die kognitive).

Nenne als maßgebliche Stelle keine Blogs, Frage-und-Antwort-Seiten oder die Dokumentation eines konkurrierenden Analysators, und kopiere keinen Text daraus: Schreibe die Begründung selbst. Ziehe einen `security-hotspot` einer `vulnerability` vor, wenn nur ein Mensch sagen kann, ob der Code ausnutzbar ist. Halte die Verweise eines Plugins in einem Modul ([`plugins/csharp/src/references.ts`]({{tree-url}}/plugins/csharp/src/references.ts) ist das Vorbild) und prüfe jede URL einmal, indem du sie öffnest.

### Regeln zu Metriken

Regeln, die eine Metrik beurteilen (Komplexität von Funktionen, Parameter, Dateilänge), lesen dieselben Werte, die du in `functions` und `measures` zurückgibst, mit einem Parameter für die Schwelle. Verwende die Standardwerte der mitgelieferten Plugins, damit alle Sprachen gleich beurteilt werden: kognitive Komplexität je Funktion über 15 (standardmäßig ein), zyklomatische Komplexität über 10 (NIST SP 500-235, standardmäßig aus), mehr als 7 Parameter (ISO/IEC 5055).

## Die Dateianalyse

Schema: [`file-analysis.schema.json`](schemas/file-analysis.schema.json).

| Feld | Pflicht | Der Core verwendet es für |
|---|---|---|
| `issues` | ja | Befunde, Bewertungen, technische Schuld, Befunde im neuen Code. |
| `measures` | ja | Messwerte zu Umfang, Komplexität und Kommentaren der Datei und des Projekts. |
| `functions` | nein, aber erwartet | Funktionsstatistiken, Verteilung der Komplexität, Hotspots, Wartbarkeitsindex. |
| `halstead` | nein, aber erwartet | Halstead-Volumen, -Aufwand und erwartete Bugs der Datei und des Projekts. |
| `codeLines` | nein, aber erwartet | Codezeilen des neuen Codes; abzudeckende Zeilen von Dateien, die in den Abdeckungsberichten fehlen. |
| `executableLines` | nein | Abzudeckende Zeilen von Dateien, die in den Abdeckungsberichten fehlen. |
| `cpdTokens` | nein, aber erwartet | Erkennung von Duplikaten. |
| `diagnostics` | nein | Warnungen, die im Bericht bei der Datei stehen. |

Ein fehlendes Feld ist nicht dasselbe wie ein leeres: Ohne `functions` tragen die Dateien nichts zu den Funktionsstatistiken bei; ohne `cpdTokens` wird die Datei nie auf Duplikate verglichen; ohne `codeLines` nimmt der Core die nicht leeren Zeilen und rechnet dadurch fälschlich Kommentarzeilen zum neuen Code. Ein vollständiges Sprach-Plugin gibt alle zurück.

### Positionen

Jede Position im Vertrag folgt dem `TextRange` aus [`common.schema.json`](schemas/common.schema.json):

| Eigenschaft | Konvention |
|---|---|
| Zeilen | Ab 1. |
| Spalten | Ab 1, gezählt in **UTF-16-Codeeinheiten** (wie bei JavaScript-Zeichenketten, LSP und SARIF). |
| `endColumn` | **Exklusiv**: die Spalte direkt nach dem letzten Zeichen. Ein Token aus einem Zeichen in Spalte 5 ist `startColumn: 5, endColumn: 6`. |
| Zeilenenden | `\r\n`, `\n` und `\r`, und nur diese. Ein abschließendes Zeilenende beginnt keine neue Zeile. |
| Grenzen | Innerhalb von `content`; ein leerer Bereich (`end` = `start`) ist erlaubt, `end` vor `start` nicht. |

Rechne sorgfältig um, wenn dein Parser anders zählt:

| Parser liefert | Umrechnung in UTF-16-Spalte |
|---|---|
| UTF-8-Bytes (Python `ast.col_offset`, ab 0; Go `token.Position.Column`, ab 1; die C-, Rust- und Go-Bindings von tree-sitter, ab 0) | Nimm den Byte-Offset ab 0 in der Zeile, dekodiere dieses Präfix und zähle die UTF-16-Einheiten: in Python `len(line_bytes[:offset].decode("utf-8").encode("utf-16-le")) // 2 + 1`. |
| Codepunkte (Python-Zeichenketten, Rust `char`) | Zähle Zeichen oberhalb von U+FFFF doppelt. |
| Spalten ab 0 | Addiere 1. |

Auch die Zeilentrennung ist wichtig: `str.splitlines()` in Python trennt außerdem an `\v`, `\f`, `\x1c`–`\x1e`, `\x85`, U+2028 und U+2029 und kann daher mehr Zeilen liefern, als Qualis zählt; trenne stattdessen an `\r\n|\r|\n`. In JavaScript setzt `LineIndex` aus `@qualis/plugin-api` genau diese Konventionen um (`range(startOffset, endOffset)`, `position(offset)`, `lineText(line)`, `lineCount`).

Falsche Positionen sind kein Schönheitsfehler: Der Core ordnet einen Befund anhand von `startLine` dem neuen Code zu, hebt `range` in der UI und in SARIF hervor und leitet die stabile ID des Befunds aus dem Text seiner ersten Zeile ab.

### Befunde

```json
{
  "ruleId": "go:unchecked-error",
  "message": "Check the error returned by \"os.Remove\".",
  "range": { "startLine": 12, "startColumn": 2, "endLine": 12, "endColumn": 22 },
  "secondaryLocations": [{ "range": { "startLine": 8, "startColumn": 6, "endLine": 8, "endColumn": 9 }, "message": "declared here" }],
  "effortMinutes": 5
}
```

| Feld | Regeln |
|---|---|
| `ruleId` | Eine **deiner** Regel-IDs, in der Anfrage eingeschaltet. Ein Befund zu einer unbekannten, ausgeschalteten oder fremden Regel wird mit einer Warnung in den Diagnosen verworfen. |
| `message` | Sagt im Imperativ, was an dieser Stelle zu ändern ist, und nennt das Element ("Check the error returned by …"). Nicht der wiederholte Regelname. |
| `range` | Der kleinste Bereich, der das Problem kennzeichnet: der Aufruf, die Bedingung, der Funktionsname, nicht der ganze Funktionsrumpf. |
| `secondaryLocations` | Weitere Stellen **derselben Datei**, die den Befund erklären, jede mit optionaler Meldung. |
| `effortMinutes` | Überschreibt den Aufwand der Regel für dieses Vorkommen. |

Das Schema verbietet jede andere Eigenschaft an einem Befund. Melde jedes Problem einmal; würden zwei deiner Regeln dasselbe melden, lass eine davon schweigen.

**Stabile IDs.** Der Core bildet die ID jedes Befunds aus der Regel-ID, dem Dateipfad, dem Text der ersten Zeile des Befunds ohne Leerraum am Rand und der Nummer unter gleichen Befunden in gleichen Zeilen. Die ID übersteht das Verschieben von Code, sodass UI und Verlauf einen Befund über Analysen hinweg verfolgen, solange das Plugin ihn auf derselben Codezeile meldet.

**Geltungsbereich und Ausschlüsse sind Sache des Core.** Gib Befunde für jede eingeschaltete Regel in jeder Datei zurück, auch in Testdateien: Der Core verwirft die außerhalb des `scope` der Regel und die in Dateien, die der Benutzer für diese Regel ausgeschlossen hat.

### Kommentare zum Unterdrücken

Benutzer unterdrücken Befunde mit Kommentaren. **Das Plugin wendet sie an, nicht der Core.** Die Syntax ist in jeder Sprache gleich und steht in deren Kommentaren:

| Direktive | Unterdrückt |
|---|---|
| `qualis-ignore-line [ruleId, …] [-- reason]` | Befunde, deren `startLine` die Zeile ist, in der der Kommentar beginnt. |
| `qualis-ignore-next-line [ruleId, …] [-- reason]` | Befunde, deren `startLine` die Zeile nach der ist, in der der Kommentar endet. |
| `qualis-ignore-file [ruleId, …] [-- reason]` | Befunde irgendwo in der Datei. |

Ohne Regel-IDs gilt die Direktive für jede Regel. Regel-IDs werden am Muster `[a-z][a-z0-9-]*:[a-z0-9][a-z0-9-]*` vor einem optionalen `--` erkannt, nach dem alles ein freier Grund ist; IDs und Grund können durch Leerzeichen oder Kommas getrennt sein. Direktiven werden überall in einem Kommentar gefunden, auch in Blockkommentaren, nie in Zeichenketten. Mehrere Direktiven für dieselbe Zeile ergänzen sich.

```go title="example.go"
// qualis-ignore-next-line go:unchecked-error -- best effort cleanup
os.Remove(tmp)
os.Remove(lock) // qualis-ignore-line
```

Sammle in JavaScript jeden Kommentar, auch die am Ende einer Codezeile, als `{ startLine, endLine, text }`, wobei `text` der Kommentar ist, wie er dasteht, samt seinen Zeichen (`#`, `//`, `/* */`), und rufe `Suppressions.parse(comments).isSuppressed(ruleId, range.startLine)` auf, bevor du einen Befund hinzufügst. In einer anderen Sprache setzt du die Grammatik der Tabelle um: Suche `qualis-ignore-(file|line|next-line)` im Kommentartext, nimm das Folgende bis zum Ende des Kommentars oder bis `--`, trenne es an jedem Zeichen, das nicht Teil einer Regel-ID sein kann (alles außer `a-z`, `0-9`, `:` und `-`), und behalte die Wörter, die dem Muster der Regel-IDs entsprechen; keines bedeutet jede Regel.

### Messwerte der Datei

Alle acht Werte sind Pflicht und nicht negative Ganzzahlen. Sie folgen den [Metriken](metrics.html); die Einzelheiten unten sind das, was eine Implementierung braucht.

| Messwert | Definition |
|---|---|
| `lines` | Physische Zeilen, mit den [Zeilenkonventionen](#positions). Leere Datei: 0. `"a\n"`: 1. `"a\nb"`: 2. |
| `ncloc` | Zeilen mit mindestens einem Zeichen eines Tokens, das kein Kommentar ist. Ein Token über mehrere Zeilen (eine mehrzeilige Zeichenkette) zählt in jeder Zeile, in der es nicht leeren Text hat. Ausgenommen sind Leerzeilen, reine Kommentarzeilen und Zeilen, die nur Leerraum eines mehrzeiligen Tokens enthalten. |
| `commentLines` | Zeilen, in denen ein Kommentar Text mit mindestens einem Buchstaben oder einer Ziffer hat (Unicode-Klassen L und N). `/*`, `*/`, `//` und `// ------` allein zählen nicht. Jede Zeile eines Blockkommentars wird für sich beurteilt. Eine Zeile mit Code und Kommentar zählt sowohl in `ncloc` als auch in `commentLines`. Dokumentationskommentare sind Kommentare. |
| `functions` | Anzahl funktionsartiger Elemente **mit Rumpf**: Funktionen, Methoden, Konstruktoren und Destruktoren, Zugriffsmethoden von Eigenschaften, Operatoren, lokale und verschachtelte Funktionen, Lambdas und anonyme Funktionen. Abstrakte und Schnittstellendeklarationen ohne Rumpf zählen nicht. Muss gleich `functions.length` sein, wenn du `functions` zurückgibst. |
| `classes` | Klassen und ihre Entsprechungen mit Zustand und Verhalten (Klassen, Structs, Records; Go-Struct-Typen, Rust-Structs und -Enums mit impl-Blöcken, Python-Klassen). Schnittstellen, Traits, Protokolle und Typaliase zählen nicht. Nenne deine Wahl für die Sprache im README des Plugins. |
| `statements` | Ausführbare Anweisungen und Deklarationen lokaler Variablen. Blöcke, leere Anweisungen und Deklarationen verschachtelter Funktionen zählen nicht. |
| `complexity` | Zyklomatische Komplexität der Datei: die **Summe der `complexity` jeder Funktion** (auch der verschachtelten, jede nur mit ihren eigenen Entscheidungspunkten) **plus die Entscheidungspunkte außerhalb jeder Funktion**. |
| `cognitiveComplexity` | Kognitive Komplexität der Datei: die **Summe nur über die Funktionen der obersten Ebene** (der Wert einer Funktion enthält bereits die in ihr verschachtelten) **plus die Erhöhungen des Codes außerhalb jeder Funktion**. |

### Sprachen ohne Code

Eine Konfigurations- oder Datensprache (`.properties`, `.env`, CSV, YAML) hat keine Funktionen, Klassen oder Entscheidungen. Gib zurück:

- `functions`, `classes`, `complexity`, `cognitiveComplexity`: 0, und kein Feld `functions` oder `halstead`;
- `ncloc` und `codeLines`: die Zeilen mit einem Eintrag (Schlüssel und Wert, ein Datensatz), auch die Fortsetzungszeilen eines Werts über mehrere Zeilen;
- `statements`: eine je Eintrag;
- `executableLines`: `[]`. In der Datei wird nichts ausgeführt, also gibt es nichts abzudecken. Ohne das Feld würde ein Projekt, das Abdeckungsberichte importiert, jede Codezeile der Datei als nicht abgedeckt zählen;
- `cpdTokens`: nur, wenn es sich in der Sprache lohnt, wiederholte Blöcke als Duplikate zu melden; sonst weglassen.

### Funktionen

Ein Eintrag je funktionsartigem Element, das in `measures.functions` zählt, auch verschachtelte, in der Reihenfolge des Quelltexts:

| Feld | Definition |
|---|---|
| `name` | Wonach man beim Entwickeln suchen würde. Versieh Methoden mit ihrem Typ: `Type.Method`; Zugriffsmethoden als `Property.get` / `Property.set`; Konstruktoren mit dem Typnamen; anonyme Funktionen `<lambda>`; verschachtelte Funktionen mit ihrem eigenen Namen. |
| `kind` | `function` (freie Funktion), `method`, `constructor` (Konstruktoren und Destruktoren), `accessor` (Getter, Setter, Rümpfe von Eigenschaften), `lambda` (Lambdas, Closures, anonyme Funktionen), `local-function` (benannte Funktion innerhalb einer anderen). |
| `range` | Die ganze Deklaration, einschließlich Signatur und Rumpf. |
| `ncloc` | Codezeilen (wie `ncloc`) innerhalb von `range`, einschließlich verschachtelter Funktionen. |
| `parameters` | Deklarierte Parameter, ein variadischer einmal gezählt; Empfänger und implizites `this`/`self` ausgenommen (`self` und `cls` in Python werden geschrieben, sind aber Empfänger: lass sie weg). Ein Lambda mit einem impliziten Parameter zählt 1. |
| `complexity` | Zyklomatische Komplexität: 1 + Entscheidungspunkte im eigenen Rumpf der Funktion, **ohne** die in verschachtelten Funktionen. |
| `cognitiveComplexity` | Kognitive Komplexität, **einschließlich** der Strukturen verschachtelter Funktionen und Lambdas (mit ihrer Erhöhung für die Verschachtelung). |
| `maxNestingDepth` | Tiefste Verschachtelung von `if`, Schleifen, `switch`/`match` und `try` im Rumpf (der Rumpf selbst hat Tiefe 0; eine Kette von `else if` zählt als eine Ebene; verschachtelte Funktionen werden nicht betreten). |
| `halstead` | Halstead-Werte der Tokens innerhalb von `range` (einschließlich verschachtelter Funktionen). Nötig für den Wartbarkeitsindex der Funktion. |

Die Asymmetrie zwischen zyklomatisch (ohne verschachtelte Funktionen) und kognitiv (mit ihnen) ist Absicht: So zählt McCabe Pfade je Routine, so misst Campbell, was man beim Lesen im Kopf behalten muss, und so machen es die mitgelieferten Plugins. Halte dich daran, damit Summen und Hotspots zwischen Sprachen vergleichbar sind.

### Zyklomatische Komplexität

1 + eins je Entscheidungspunkt. Ordne jedes Konstrukt deiner Sprache der Liste unten zu und dokumentiere das Ergebnis im README des Plugins:

| Zählt +1 | Beispiele |
|---|---|
| Bedingte Anweisung oder bedingter Ausdruck | `if`, `elif`/`else if` (jedes), ternäres `?:`, bedingte Ausdrücke (`a if c else b`), `guard` |
| Schleife | `for`, `foreach`, `for … in`, `while`, `do … while`, `loop`, das `for` einer Comprehension und jeder ihrer `if`-Filter |
| Jeder Fall, der durch einen Wert gewählt wird | jedes `case`-Label, jeder Zweig eines `switch`/`match`-Ausdrucks; nicht `default` und nicht der Auffangzweig (`_`, `else`) |
| Ausnahmebehandlung | jedes `catch`/`except`/`rescue` |
| Kurzschlussoperator | jedes `&&`, `\|\|`, `and`, `or`, `??` und die Zuweisungen `&&=`, `\|\|=`, `??=` |

Zählen nicht: `else`, `default`, `finally`, `try`, `return`, `break`, `continue`, `goto`, einfaches `?.`. Die Referenzbeispiele in den Tests der mitgelieferten Plugins sind die Abnahmekriterien: In C# hat `if (x > 0) … else if (x < 0 && a && b || c) … return y ?? 2;` die Komplexität 7.

### Kognitive Komplexität

Implementiere die Spezifikation von G. Ann Campbell ([Cognitive Complexity: An Overview and Evaluation](https://doi.org/10.1145/3194164.3194186), TechDebt 2018):

| Regel | Detail |
|---|---|
| **Strukturelle Erhöhung +1, plus aktuelle Verschachtelungsebene** | `if`, ternärer Operator, `switch`/`match` (einmal für die ganze Anweisung, nicht je Fall), jede Schleife, jedes `catch`. |
| **Hybride Erhöhung +1, ohne Zuschlag für Verschachtelung** | `else if`/`elif` und `else`. |
| **Grundlegende Erhöhung +1** | `goto`, `break`/`continue` zu einem Label, jede **Folge gleicher logischer Operatoren** (`a && b && c` ist +1; `a && b \|\| c` ist +2; Klammern trennen eine Folge nicht), jeder direkte **rekursive Aufruf** der Funktion durch sich selbst. |
| **Verschachtelungsebene steigt** | im Rumpf der Strukturen oben und in verschachtelten Funktionen und Lambdas: Ihre Strukturen zählen mit dieser zusätzlichen Ebene für die umgebende Funktion. |
| **Kostenlos** | `?.`, `??`, `try`- und `finally`-Blöcke, `return`, vorzeitiges `break`/`continue` ohne Label, einfache Folgen von Anweisungen. |

Abnahmebeispiele aus dem Whitepaper und den C#-Tests ([`plugins/csharp/test/metrics.test.ts`]({{tree-url}}/plugins/csharp/test/metrics.test.ts)): `sumOfPrimes` (zwei verschachtelte Schleifen, ein `if`, ein `continue` mit Label) ist 7, `getWords` (ein `switch` mit vier Fällen) ist 1, und die Funktion `if / else if (… && && ||) / else` oben ist 5. Übertrage diese Beispiele in deine Sprache und prüfe, dass dein Plugin dieselben Zahlen liefert.

### Halstead-Werte

```json
{ "distinctOperators": 18, "distinctOperands": 25, "totalOperators": 74, "totalOperands": 61 }
```

Gehe die Tokens der Datei (oder des `range` der Funktion) der Reihe nach durch, ohne Kommentare und Leerraum:

- **Operanden**: Bezeichner, Literale (Zahlen, Zeichenketten, Zeichen; ein einfaches Zeichenkettenliteral ist ein Operand, während Ausdrücke in einer interpolierten Zeichenkette als eigene Tokens zählen) und die Schlüsselwörter, die Werte bezeichnen: `this`, `self`, `super`, `base`, `true`, `false`, `null`, `nil`, `None`.
- **Operatoren**: jedes andere Token: Schlüsselwörter (`if`, `return`, `func`), Operatoren, Satzzeichen, öffnende Klammern.
- **Schließende Klammern** `)`, `]`, `}` werden übersprungen: Ein Paar zählt einmal, über seine öffnende Klammer.
- Beim Zählen verschiedener Elemente wird der **Text** der Tokens verglichen: dreimal verwendetes `x` ist 1 verschiedener Operand, 3 insgesamt.

Der Core leitet Vokabular, Länge, Volumen, Schwierigkeit, Aufwand, Zeit und erwartete Bugs ab, dazu den Wartbarkeitsindex jeder Funktion mit `halstead` (aus ihrem Volumen, `complexity` und `ncloc`). Das Zählen übernimmt `HalsteadCounter` in `@qualis/plugin-api`.

### Codezeilen und ausführbare Zeilen

| Feld | Inhalt |
|---|---|
| `codeLines` | Die sortierten Nummern der Zeilen, die `ncloc` ausmachen; `codeLines.length` ist also gleich `ncloc`. |
| `executableLines` | Die Zeilen, die ein Abdeckungswerkzeug der Sprache instrumentieren würde: Anweisungen, Begrenzer von Funktionsrümpfen, wo das Werkzeug sie zählt, Initialisierungen von Feldern und Eigenschaften. Deklarationen ohne Code (Schnittstellen, Typaliase, abstrakte Member, Importe) haben keine. Eine Datei nur mit Deklarationen gibt `[]` zurück. |

Hat das Projekt Abdeckungsberichte und behält der Benutzer `coverage.missingFiles: "uncovered"` (den Standard) bei, zählt eine in keinem Bericht vorkommende Quelldatei ihre `executableLines` als nicht abgedeckt (oder ihre `codeLines`, wenn `executableLines` fehlt). Wer nur die Zeilen zurückgibt, die die Abdeckungswerkzeuge der Sprache wirklich zählen, hält die Abdeckung eines Projekts mit ungetesteten Dateien fair.

### Tokens für Duplikate

```json
[{ "image": "func", "startLine": 3, "endLine": 3 }, { "image": "Load", "startLine": 3, "endLine": 3 }, { "image": "(", "startLine": 3, "endLine": 3 }]
```

Der Core findet Typ-1-Klone (gleiche Tokenfolgen, Layout und Kommentare ignoriert), indem er über alle Produktivdateien Fenster von `duplication.minTokens` Tokens (Standard 100) hasht; ein Block wird gemeldet, wenn er auch `duplication.minLines` Zeilen (Standard 10) umfasst. Siehe [Duplikate](duplications.html). Das Plugin liefert den Tokenstrom:

- jedes Token in der **Reihenfolge des Quelltexts**, mit seinem genauen Text als `image` und den Zeilen, in denen es beginnt und endet;
- **keine** Kommentare und kein Leerraum;
- **ohne** die Importdeklarationen der Sprache (`import`, `using`, `package`, `#include`, `require` auf oberster Ebene, `use`): Ähnliche Importlisten sind keine Duplikate;
- benenne keine Bezeichner um und normalisiere keine Literale: Der Core meldet nur genaue Kopien, und zwei Dateien müssen für denselben Code dieselben Texte liefern.

### Diagnosen

`{ level: "error" | "warning" | "info", message }`, im Bericht mit dem Pfad der Datei angezeigt. Verwende eine Warnung, wenn die Datei Syntaxfehler hat und die Ergebnisse unvollständig sein können ("Syntax error near line 42; results for this file may be incomplete."), und einen Fehler, wenn eine einzelne Regel an dieser Datei gescheitert ist, der Rest der Analyse aber gültig ist.

## Invarianten

Der Host validiert das Schema, nicht die Bedeutung. Prüfe Folgendes in deinen eigenen Tests:

| Invariante | Warum |
|---|---|
| `ncloc ≤ lines`, `commentLines ≤ lines` | Sonst Dichten über 100 %. |
| `codeLines.length == ncloc`, jeder Wert in `1..lines` | Umfang und Abdeckung des neuen Codes werden aus `codeLines` berechnet. |
| `executableLines ⊆ codeLines` | Eine Zeile ohne Code kann nicht ausgeführt werden. |
| `functions.length == measures.functions` | Summen und Mittelwerte stimmen überein. |
| `complexity` == Σ `functions[].complexity` + Entscheidungen außerhalb von Funktionen | Die Summe der Datei wird nicht doppelt gezählt. |
| `functions[].complexity ≥ 1`, `cognitiveComplexity ≥ 0` | Jede Funktion hat mindestens einen Pfad. |
| Bereiche innerhalb des Inhalts, `start ≤ end` | Befunde außerhalb der Datei werden nicht angezeigt oder landen auf dem falschen Code. |
| Die `ruleId` jedes Befunds steht in `rules` der Anfrage und ist nicht unterdrückt | Sonst wird er mit einer Warnung verworfen, oder unterdrückte Befunde tauchen wieder auf. |
| Gleicher Inhalt → gleiches Ergebnis | Analysen werden über die Zeit verglichen; mach sie nicht von Uhrzeit, Zufall oder Iterationsreihenfolge abhängig. |

## Fehlschläge und was Benutzer sehen

| Was passiert | Wirkung |
|---|---|
| Ungültiges Manifest, nicht unterstützte `apiVersion`, doppelte Regel-ID, zwei Plugins mit derselben ID | Die Analyse bricht mit einem Fehler ab (Exit-Code 2). |
| Der Befehl lässt sich nicht starten | Die Analyse bricht ab: "Cannot start plugin …". |
| `prepare` wirft eine Ausnahme oder antwortet mit einem Fehler | Fehlerdiagnose; **keine Datei des Plugins wird analysiert**. |
| `analyzeFile` wirft eine Ausnahme, antwortet mit einem Fehler, überschreitet das Zeitlimit oder gibt ein ungültiges Ergebnis zurück | Fehlerdiagnose für diese Datei, und **die Datei fehlt ganz im Bericht**: keine Befunde und keine Messwerte. Die Analyse läuft weiter, und ihr Exit-Code ändert sich nicht. |
| Der Prozess endet oder stürzt ab | Jede offene und spätere Anfrage schlägt fehl: Alle übrigen Dateien des Plugins fehlen, jede mit einer Fehlerdiagnose, die das Ende von stderr enthält. |
| Eine Zeile auf stdout, die kein JSON ist | Warnung in den Diagnosen, Zeile ignoriert. |
| Ein Befund zu einer unbekannten oder ausgeschalteten Regel | Befund verworfen, Warnung in den Diagnosen. |

Wirf also **keine Ausnahme wegen eines Problems in einer einzelnen Datei**, solange du sie noch messen kannst: Parse mit Fehlerbehebung, gib zurück, was verlässlich ist, und füge eine Warnung in den Diagnosen hinzu. Führe jede Regel in ihrem eigenen `try`/`catch` aus und mach aus einem Absturz eine `error`-Diagnose, wie es [`plugins/csharp/src/index.ts`]({{tree-url}}/plugins/csharp/src/index.ts) tut, damit eine fehlerhafte Regel nie eine Datei aus den Messwerten entfernt. Wirf nur dann eine Ausnahme, wenn sich nichts Verlässliches zurückgeben lässt.

## Konfiguration und Optionen

Benutzer schalten das Plugin in `qualis.config.json` ein (siehe [Plugins hinzufügen](add-plugins.html)); die Liste `plugins` ersetzt die Standardliste:

```json title="qualis.config.json"
{
  "plugins": [
    "@qualis/plugin-typescript",
    { "module": "qualis-plugin-go", "options": { "goVersion": "1.23" } },
    { "command": "python3", "args": ["tools/qualis_python.py"], "cwd": "tools", "env": { "PYTHONUTF8": "1" }, "options": { "strict": true } }
  ],
  "rules": {
    "go:unchecked-error": "critical",
    "go:function-complexity": { "params": { "max": 15 }, "exclude": ["**/*_gen.go"] }
  }
}
```

| Eintrag | Felder |
|---|---|
| Paketname | `"qualis-plugin-go"` |
| Modul mit Optionen | `module`, `options` |
| Befehl | `command`, `args`, `cwd` (relativ zum Stammverzeichnis des Projekts), `env` (wird der Umgebung von Qualis hinzugefügt), `options` |

`options` erreichen das Plugin nur in `prepare`. Halte ihre Zahl klein, gib jeder einen brauchbaren Standardwert, dokumentiere sie im README, und lass `prepare` mit dem Fehler `-32602` und einer genauen Meldung scheitern, wenn eine ungültig ist. Die Einstellungen der Regeln (`on`/`off`, Schweregrad, `params`, `scope`, `exclude`) löst der Core auf: Das Plugin sieht immer nur die daraus entstehende Liste `rules`.

## Paketierung

| Form | Wie Benutzer es angeben | Hinweise |
|---|---|---|
| npm-Paket, im selben Prozess | `"qualis-plugin-go"` | `"type": "module"`, Standardexport, `@qualis/plugin-api` als Abhängigkeit (außerhalb dieses Repositorys: `npm install @qualis/plugin-api@npm:{{npm-scope}}/qualis-plugin-api`). Liefere kompiliertes JavaScript und etwaige Grammatik- oder WebAssembly-Dateien in `files` aus. |
| npm-Paket, das einen Prozess startet | `"qualis-plugin-go"` | Der Standardexport gibt `{ command, args, env }` zurück; der Host startet ihn und spricht das Protokoll. Prüfe die Voraussetzungen im Modul (wie [`plugins/roslyn/src/index.ts`]({{tree-url}}/plugins/roslyn/src/index.ts) .NET 10 prüft) und gib ein Ersatz-Plugin zurück, dessen `prepare` erklärt, was fehlt, statt beim Laden zu scheitern. |
| Ein Programm im Repository | `{ "command": …, "args": […] }` | Nichts zu installieren, aber das Projekt muss [vertrauenswürdig](#security-and-trust) sein. |

Nenne ein veröffentlichtes Paket `qualis-plugin-<language>`. Deklariere `engines.node` (Qualis braucht Node.js 20.19 oder neuer; ein veröffentlichtes Plugin liefert JavaScript aus und läuft daher auch dort, während das direkte Ausführen von TypeScript-Quellcode Node.js 22.18 braucht). Halte die `version` des Plugins im Manifest gleich der Paketversion (die mitgelieferten Plugins lesen sie aus der `package.json`), und füge ein README mit Sprachen und Endungen, Optionen, den Entscheidungen zu den Metriken der Sprache (was als Klasse, Entscheidungspunkt, ausführbare Zeile zählt) und der Regelliste hinzu. Ein zu diesem Repository beigetragenes Plugin kommt mit seinen Tests nach `plugins/<name>` (siehe [Mitwirken](contributing.html)); seine Regeln erscheinen dann im generierten [Regelkatalog](rules/index.html).

## Sicherheit und Vertrauen

Ein Plugin läuft mit den Rechten der Person, die `qualis` ausführt. Ein Repository, das eigenen Plugin-Code angibt, könnte auf dem analysierenden Rechner alles ausführen. Deshalb lädt der Host vom Projekt mitgebrachten Code **nur, wenn das Projekt vertrauenswürdig ist**:

| Referenz | Ohne Vertrauen geladen? |
|---|---|
| Name eines mit der CLI installierten Pakets (die mitgelieferten Plugins oder ein daneben installiertes) | Ja, zuerst aus der Installation der CLI aufgelöst, sodass eine Kopie in `node_modules` des Projekts es nicht ersetzen kann. |
| Name eines Pakets, das nur im analysierten Projekt installiert ist | Nein. |
| Per Pfad angegebenes Modul (`./tools/plugin.js`) | Nein. |
| `command` | Nein, nie. |

Vertrauen gibst du mit `qualis analyze --trust` (auch `qualis rules --trust`), mit `QUALIS_TRUST=1` oder mit einem Ja, wenn Qualis im Terminal fragt. Ohne Vertrauen bricht die Analyse mit "… runs only when the project is trusted" ab. Enthält das Projekt eine eigene Kopie eines mitgelieferten Plugins, verwendet Qualis das installierte und fügt dem Bericht eine Sicherheitswarnung hinzu.

Was das für Plugin-Autoren bedeutet:

- Sage Benutzern im README, dass das Plugin `--trust` braucht, wenn es per Pfad oder Befehl angegeben wird, und wie es in der CI läuft (`QUALIS_TRUST=1` in einer Pipeline, die ihr eigenes Repository analysiert).
- Behandle `content` und jede Datei des Projekts als **nicht vertrauenswürdige Eingabe**: Werte Code des analysierten Projekts nie aus, importiere ihn nie und führe ihn nie aus. Führe auch nie seine Build-Skripte aus, es sei denn, das ist der dokumentierte Zweck des Plugins und eine Option schaltet es ein.
- Verwende während einer Analyse nicht das Netzwerk; Analysen müssen offline funktionieren und dürfen nirgendwohin Code senden.
- Schreibe nur in einen temporären Ordner, den du anlegst und löschst, nie ins Projekt.
- Lies Dateien nur unterhalb von `baseDir`; der Core lehnt symbolische Links, die das Projekt verlassen, bereits ab, folge ihnen auch selbst nicht.
- Begrenze die Arbeit je Datei (tiefe Rekursion, riesige Literale), damit eine feindliche Datei das Plugin nicht über das Limit von 2 Minuten hinaus blockieren kann.

## Testen und validieren

### 1. Unit-Tests mit Codebeispielen

Analysiere Codezeichenketten mit allen eingeschalteten Regeln und ihren Standardparametern, wie es [`plugins/csharp/test/helpers.ts`]({{tree-url}}/plugins/csharp/test/helpers.ts) tut:

```ts title="test/helpers.ts"
import type { FileAnalysis } from "@qualis/plugin-api";
import createPlugin from "../src/index.js";

export async function analyzeSnippet(code: string, params: Record<string, Record<string, number | string | boolean>> = {}): Promise<FileAnalysis> {
  const plugin = await createPlugin(); // a default export that is the plugin object itself: use it as it is
  const rules = plugin.rules.map((r) => ({
    id: r.id,
    params: { ...Object.fromEntries((r.params ?? []).map((p) => [p.name, p.default])), ...params[r.id] },
  }));
  return plugin.analyzeFile({ file: { path: "snippet.go", absolutePath: "/virtual/snippet.go", language: "go" }, content: code, rules });
}
```

Decke mindestens ab:

- **Die Beispiele jeder Regel**: Das nicht konforme löst die Regel aus, das konforme nicht ([`plugins/csharp/test/rules.test.ts`]({{tree-url}}/plugins/csharp/test/rules.test.ts), "rule examples").
- **Die Metadaten der Regeln**: mindestens ein `https://`-Verweis je Regel und eine echte Begründung.
- **Metriken gegen Referenzwerte**: die Beispiele zur kognitiven Komplexität aus dem Whitepaper, zyklomatische Werte je Konstrukt, `lines`/`ncloc`/`commentLines` an einer Datei mit Leerzeilen, Blockkommentaren, dekorativen Kommentaren, einer mehrzeiligen Zeichenkette, `\r\n`-Zeilenenden und einer Datei ohne abschließenden Zeilenumbruch ([`plugins/csharp/test/metrics.test.ts`]({{tree-url}}/plugins/csharp/test/metrics.test.ts)).
- **Positionen**: ein Befund nach Nicht-ASCII-Text (`"é"`, ein Emoji) in derselben Zeile, als Nachweis für UTF-16-Spalten.
- **Unterdrückungen**: jede Direktive, mit und ohne Regel-IDs, mit einem Grund.
- **Parameter**: Eine über `params` geänderte Schwelle ändert das Ergebnis.
- **Syntaxfehler**: Eine fehlerhafte Datei liefert weiterhin Messwerte und eine Warnung in den Diagnosen.

### 2. Vertragstest über den Host

Lade das Plugin mit demselben Lader wie die CLI. `PluginLoader.load` aus `@qualis/core` (außerhalb dieses Repositorys: `npm install @qualis/core@npm:{{npm-scope}}/qualis-core`) validiert das Manifest und mit `validateModuleResults: true` jedes Ergebnis gegen das Schema, bei Modulen wie bei Prozessen:

```js title="contract.mjs"
import { PluginLoader } from "@qualis/core";

const log = { log: (level, message) => console.error(level, message) };
const plugin = await PluginLoader.load(
  { command: "python3", args: ["qualis_python.py"] }, // or "qualis-plugin-go", or { module: "./dist/index.js" }
  { baseDir: process.cwd(), trustProject: true, validateModuleResults: true, log },
);
try {
  const rules = plugin.manifest.rules.map((r) => ({ id: r.id, params: Object.fromEntries((r.params ?? []).map((p) => [p.name, p.default])) }));
  const file = { path: "sample.py", absolutePath: `${process.cwd()}/sample.py`, language: "python" };
  await plugin.prepare(process.cwd(), [file], rules, log);
  const result = await plugin.analyzeFile({ file, content: "try:\n    x()\nexcept:\n    pass\n", rules });
  console.log(result.issues.map((i) => i.ruleId), result.measures);
} finally {
  await plugin.dispose();
}
```

Ein ungültiges Ergebnis wirft einen `PluginError`, der jeden Verstoß mit seinem JSON Pointer aufführt, zum Beispiel `/issues/0/range/startColumn must be >= 1`.

### 3. Die Vertragsprüfung

`qualis plugin check <module>`, oder `qualis plugin check --command <program> [args…]` für ein Prozess-Plugin, lädt das Plugin wie die CLI und analysiert die Beispiele jeder Regel: Das nicht konforme muss die Regel auslösen (in irgendeinem Dateityp ihrer Sprache), das konforme darf es nicht. Eine Regel, die mehrere Dateien betrachtet, nennt sie in ihren Beispielen: Ein Kommentar, der nur den Pfad enthält (`// order.ts`, `# order.rb`), leitet jede ein. Der Befehl prüft jedes Ergebnis gegen die Schemas und die [Invarianten](#invariants) (stimmige Messwerte, Befunde innerhalb des Inhalts und von eingeschalteten Regeln, zweimal dasselbe Ergebnis) und führt auf, was er gefunden hat; eine Regel ohne Beispiele ist eine Warnung. Er endet mit 1, wenn das Plugin den Vertrag bricht, kann also in deiner CI laufen. Er führt das Plugin ohne Vertrauensfrage aus, weil du deinen eigenen Code angibst; verwende ihn nicht mit einem Plugin, dem du nicht vertraust. Er prüft nur, was die Beispiele abdecken: Die Bedeutung eines Messwerts (ob eine Kommentarzeile Text hat), Unterdrückungen und Positionen nach Nicht-ASCII-Text gehören in deine eigenen Tests. Die mitgelieferten Plugins und die Beispiele der Tutorials bestehen ihn in den Tests dieses Repositorys.

### 4. Schnelltest des Protokolls

Prüfe bei einem Prozess-Plugin den Austausch von Hand: eine Zeile hinein, eine Zeile heraus, sonst nichts auf stdout.

```bash
printf '%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"apiVersion":1,"host":{"name":"test","version":"0"}}}' \
  '{"jsonrpc":"2.0","id":2,"method":"initialize","params":{"apiVersion":2,"host":{"name":"test","version":"0"}}}' \
  '{"jsonrpc":"2.0","id":3,"method":"nope"}' \
  '{"jsonrpc":"2.0","id":4,"method":"shutdown","params":{}}' \
  '{"jsonrpc":"2.0","method":"exit"}' | python3 qualis_python.py
```

Erwartet werden vier Zeilen: das Manifest, Fehler `-32602`, Fehler `-32601` und `null`; dann endet der Prozess.

### 5. Von Anfang bis Ende an echten Repositorys

```bash
qualis rules --trust                                       # the rules load, with their default state
qualis analyze --trust --strict-plugins --verbose --issues
qualis validate                                            # the report matches report.schema.json
```

`--strict-plugins` validiert auch die Ergebnisse von Plugins im selben Prozess; `--verbose` gibt deine `debug`- und `info`-Protokolle aus. Lies dann `diagnostics` im Bericht: Dort darf kein `analysis failed` und kein Eintrag mit `ignored` stehen. Führe es an mehreren echten Open-Source-Projekten der Sprache aus, darunter ein großes (Zeit je Datei weit unter dem Limit) und eines mit Syntaxfehlern, und vergleiche einige Dateien von Hand mit den Werkzeugen der Sprache: Zeilenzahlen mit `cloc` oder `scc`, Komplexität mit ihrem etablierten Linter, ausführbare Zeilen mit ihrem Abdeckungswerkzeug.

## Checkliste vor der Veröffentlichung

- [ ] Manifest gültig; IDs folgen den Mustern; Endungen in Kleinbuchstaben.
- [ ] Jede Regel hat einen genauen Namen, eine Beschreibung, eine Begründung mit eigenen Worten, mindestens einen maßgeblichen Verweis und getestete Beispiele.
- [ ] `qualis plugin check` ist erfolgreich.
- [ ] Nur eingeschaltete Regeln melden; Regeln werden für Sprachen übersprungen, die sie nicht nennen.
- [ ] Kommentare zum Unterdrücken werden beachtet, in allen drei Formen.
- [ ] Positionen ab 1, UTF-16-Spalten, exklusives Ende, Zeilen mit `\r\n`/`\n`/`\r`.
- [ ] Alle acht Messwerte, dazu `functions` (mit `halstead`), `halstead`, `codeLines`, `executableLines`, `cpdTokens`.
- [ ] Zyklomatische und kognitive Komplexität ergeben die Referenzbeispiele; die [Invarianten](#invariants) gelten.
- [ ] Eine Datei mit Syntaxfehlern wird gemessen und erhält eine Warnung in den Diagnosen; der Absturz einer Regel wird zu einer Fehlerdiagnose.
- [ ] Nur Protokollnachrichten auf stdout; Fehler als JSON-RPC-Fehler; nicht unterstützte `apiVersion` abgelehnt.
- [ ] Kein Netzwerk, keine Ausführung von Projektcode, kein Schreiben ins Projekt.
- [ ] `qualis analyze --trust --strict-plugins` an echten Repositorys: kein `analysis failed`, keine ignorierten Befunde.
- [ ] README: Sprachen, Endungen, Optionen, Entscheidungen zu den Metriken, Regelliste, Hinweis auf nötiges Vertrauen.
