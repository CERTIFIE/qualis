---
title: Ein Plugin schreiben
description: Was du brauchst und die Schritte zu einem Qualis-Plugin, als JavaScript-Modul oder als Programm in beliebiger Sprache, und das vollständige Protokoll.
source: 3777be7e2f2324a3
---
Ein Plugin deklariert die Sprachen und Regeln, die es unterstützt, und gibt für jede Datei Befunde zurück (und, als Sprach-Plugin, Messwerte). Alles andere (Erkennung von Duplikaten, Abdeckung, Tests, neuer Code, Bewertungen, Quality Gate, Bericht) erledigt der Core, deshalb bleibt ein Plugin klein.

> [!TIP]
> Du fügst eine neue Programmiersprache hinzu? Der [Leitfaden für Sprach-Plugins](language-plugins.html) ist der vollständige technische Vertrag: jede Protokollnachricht, Positionen, Unterdrückungen, die genaue Definition jeder Metrik, Fehlerbehandlung, Tests, Paketierung und Vertrauen.

## Was du brauchst

| Um es zu schreiben in… | brauchst du |
|---|---|
| JavaScript oder TypeScript | Node.js 20.19 (22.18, um TypeScript-Quellcode ohne Kompilieren auszuführen) und das Paket `@qualis/plugin-api`, das `definePlugin` und Hilfsfunktionen enthält. |
| Jede andere Sprache | Nur ein Programm, das JSON-RPC-2.0-Nachrichten über stdin/stdout liest und schreibt, eine je Zeile. |

In beiden Fällen braucht jede Regel mindestens einen Verweis auf eine offizielle Quelle sowie ein konformes und ein nicht konformes Beispiel (siehe [Regeln brauchen Quellen](#rules-need-sources)).

## Schritte

**Schritt 1. Wähle die Art.** Ein *Sprach-Plugin* ist nach Dateiendung für Dateien zuständig und misst sie; ein *Regelpaket* fügt den Dateien eines vorhandenen Sprach-Plugins Regeln hinzu. Siehe [unten](#language-plugins-and-rule-packs).

**Schritt 2. Folge einem Tutorial.** Jedes baut aus einem leeren Ordner ein vollständiges, getestetes Plugin: [in TypeScript](plugin-tutorial.html) oder [in beliebiger Sprache](process-plugin-tutorial.html) (das Beispiel ist in Python). Außerhalb dieses Repositorys installierst du die API unter ihrem Namen im Quellcode, damit die Importe unverändert funktionieren: `npm install @qualis/plugin-api@npm:{{npm-scope}}/qualis-plugin-api` (von npmjs).

**Schritt 3. Definiere die Regeln und analysiere jede Datei.** Gib die Befunde der eingeschalteten Regeln zurück und, bei einem Sprach-Plugin, die Messwerte der Datei (siehe [Der Vertrag](#the-contract)).

**Schritt 4. Prüfe es und probiere es aus.** `qualis plugin check <module>` (oder `qualis plugin check --command <program> [args…]`) führt die Beispiele jeder Regel aus und prüft jedes Ergebnis gegen den Vertrag. Trage das Plugin dann in `plugins` in der `qualis.config.json` eines Repositorys ein (siehe [Plugins hinzufügen](add-plugins.html)) und führe `qualis rules` und `qualis analyze` aus.

**Schritt 5. Veröffentliche es.** In deinem eigenen Repository, zum Beispiel als `qualis-plugin-<language>` auf npm, oder als Pull Request an dieses Repository unter `plugins/<name>` (siehe [Mitwirken](contributing.html)).

## Sprach-Plugins und Regelpakete

| Art | Für Dateien zuständig | Gibt zurück | Beispiele |
|---|---|---|---|
| `language` (Standard) | ja: die Dateien mit seinen Endungen | Befunde und Messwerte | `@qualis/plugin-typescript`, `@qualis/plugin-csharp`, `@qualis/plugin-ruby` |
| `rule-pack` | nein: Es erhält die Dateien der Sprachen, die es nennt; zuständig sind Sprach-Plugins | nur Befunde | `@qualis/plugin-eslint`, `@qualis/plugin-roslyn`, `@qualis/plugin-rubocop`, `@qualis/plugin-brakeman` |

Ein Regelpaket bindet einen vorhandenen Analysator ein (ESLint, Roslyn, Semgrep, die eigenen Prüfungen eines Teams), ohne Metriken neu zu implementieren. Eine Regel kann `supersedes: ["other-plugin:rule"]` deklarieren: Solange sie eingeschaltet ist und ihr Paket erfolgreich vorbereitet wurde, läuft die ersetzte Regel nicht, sodass dasselbe Problem nicht zweimal gemeldet wird. Wirft ein Paket in `prepare` eine Ausnahme (zum Beispiel, weil das Projekt nicht baut), werden seine Regeln mit einer Warnung übersprungen, und die ersetzten Regeln laufen wie gewohnt.

## Der Vertrag

Ein Plugin veröffentlicht ein **Manifest** ([Schema](schemas/plugin-manifest.schema.json)):

| Feld | Bedeutung |
|---|---|
| `apiVersion` | `1`. |
| `kind` | `language` (Standard) oder `rule-pack`. |
| `id` | ID in Kleinbuchstaben; Regel-IDs müssen mit `id:` beginnen. |
| `name`, `version`, `description` | Angaben zur Anzeige. |
| `languages` | Sprach-IDs und Dateiendungen (`.py`), in Kleinbuchstaben. |
| `rules` | Regeldefinitionen: ID, Name, Sprachen, Typ, Schweregrad, Tags, Standardzustand, Behebungsaufwand, Beschreibung, Begründung, Beispiele, Parameter und **mindestens ein Verweis**. |

Für jede Datei gibt ein Sprach-Plugin eine **Dateianalyse** zurück ([Schema](schemas/file-analysis.schema.json)); ein Regelpaket gibt nur `issues` und `diagnostics` zurück:

| Feld | Pflicht | Bedeutung |
|---|---|---|
| `issues` | ja | Regel-ID, Meldung, Bereich, optional weitere Stellen und Aufwand. Nur eingeschaltete Regeln dürfen melden. |
| `measures` | ja | `lines`, `ncloc`, `commentLines`, `functions`, `classes`, `statements`, `complexity`, `cognitiveComplexity`, wie in [Metriken](metrics.html) definiert. |
| `functions` | nein | Metriken je Funktion; nötig für Funktionsstatistiken, Hotspots und den Wartbarkeitsindex. |
| `halstead` | nein | Halstead-Werte auf Dateiebene. |
| `codeLines` | nein | Zeilen, die Code enthalten; damit wird neuer Code genau gemessen. |
| `executableLines` | nein | Zeilen, die ein Abdeckungswerkzeug als ausführbar zählen würde; die abzudeckenden Zeilen von Dateien, die in den Abdeckungsberichten fehlen. |
| `cpdTokens` | nein | Tokens in der Reihenfolge des Quelltexts, mit Text und Zeilen, zur Erkennung von Duplikaten. |
| `diagnostics` | nein | Warnungen wie Syntaxfehler. |

## Plugins im selben Prozess (JavaScript)

Ein npm-Paket, dessen Standardexport ein Plugin-Objekt ist oder eine Funktion, die eines zurückgibt ([Tutorial: TypeScript-Plugin](plugin-tutorial.html) baut ein vollständiges):

```ts title="index.ts"
import { definePlugin, LineIndex, PLUGIN_API_VERSION } from "@qualis/plugin-api";

export default definePlugin({
  apiVersion: PLUGIN_API_VERSION,
  id: "yaml",
  name: "YAML",
  version: "1.0.0",
  languages: [{ id: "yaml", name: "YAML", extensions: [".yml", ".yaml"] }],
  rules: [/* rule definitions with references */],
  analyzeFile({ content, rules }) {
    const lines = new LineIndex(content);
    return {
      issues: [],
      measures: { lines: lines.lineCount, ncloc: 0, commentLines: 0, functions: 0, classes: 0, statements: 0, complexity: 0, cognitiveComplexity: 0 },
    };
  },
});
```

Das optionale `prepare({ baseDir, files, options, rules, log })` läuft einmal vor den Dateien (`rules` nennt die eingeschalteten Regeln des Plugins; das TypeScript-Plugin erstellt dort sein Programm) und `dispose()` einmal am Ende. `@qualis/plugin-api` bietet außerdem `HalsteadCounter`, `Suppressions` (die `qualis-ignore-*`-Direktiven) und `LineIndex`.

## Plugins in einem eigenen Prozess (beliebige Sprache)

Jede ausführbare Datei kann ein Plugin sein. Der Host startet sie mit dem konfigurierten Befehl und spricht **JSON-RPC 2.0** über ihre Standardein- und -ausgabe, **eine JSON-Nachricht je Zeile** (UTF-8, mit `\n` abgeschlossen). Die Standardfehlerausgabe ist frei für Protokolle.

```json title="qualis.config.json"
{ "plugins": [{ "command": "dotnet", "args": ["tools/MyPlugin.dll"], "options": { "strict": true } }] }
```

| Schritt | Nachricht | Antwort |
|---|---|---|
| 1 | Anfrage `initialize` `{ apiVersion: 1, host: { name, version } }` | das Manifest |
| 2 | Anfrage `prepare` `{ baseDir, files: [{ path, absolutePath, language }], options, rules: [{ id, params }] }` | `null` |
| 3 | Anfrage `analyzeFile` `{ file, content, rules: [{ id, params }] }`, eine je Datei | eine Dateianalyse |
| 4 | Anfrage `shutdown` `{}` | `null` |
| 5 | Benachrichtigung `exit` | der Prozess endet |

Das Plugin kann jederzeit die Benachrichtigung `log` `{ level: "debug" | "info" | "warning" | "error", message }` senden; Warnungen und Fehler erscheinen in den Diagnosen des Berichts. Fehler werden mit einem üblichen JSON-RPC-Fehlerobjekt beantwortet. Anfragen werden einzeln nacheinander gesendet.

```text title="stdin / stdout"
→ {"jsonrpc":"2.0","id":1,"method":"initialize","params":{"apiVersion":1,"host":{"name":"qualis","version":"0.1.0"}}}
← {"jsonrpc":"2.0","id":1,"result":{"apiVersion":1,"id":"python","name":"Python","version":"0.1.0","languages":[…],"rules":[…]}}
→ {"jsonrpc":"2.0","id":2,"method":"prepare","params":{"baseDir":"/repo","files":[…],"options":{}}}
← {"jsonrpc":"2.0","id":2,"result":null}
→ {"jsonrpc":"2.0","id":3,"method":"analyzeFile","params":{"file":{"path":"app.py",…},"content":"…","rules":[{"id":"python:bare-except","params":{}}]}}
← {"jsonrpc":"2.0","id":3,"result":{"issues":[…],"measures":{…}}}
```

Der Host validiert das Manifest und jedes Ergebnis gegen die Schemas und lehnt ungültige Antworten mit einem klaren Fehler ab. Zeitlimits: 30 s für `initialize`, 30 min für `prepare`, 2 min je `analyzeFile`, 10 s für `shutdown`.

### Ein Prozess-Plugin auf npm veröffentlichen

Ein JavaScript-Modul kann den Host bitten, einen Prozess zu starten, statt ein Plugin-Objekt zurückzugeben. So lässt sich ein Plugin in einer anderen Sprache wie jedes Paket installieren und angeben:

```js title="index.js"
import { fileURLToPath } from "node:url";

export default () => ({ command: "dotnet", args: [fileURLToPath(new URL("./bin/MyPlugin.dll", import.meta.url))] });
```

`@qualis/plugin-roslyn` arbeitet so: Sein Modul prüft, ob .NET 10 installiert ist, und gibt den Befehl seines .NET-Hilfsprogramms zurück, oder ein Ersatz-Regelpaket, das in `prepare` erklärt, warum es nicht laufen kann.

`@qualis/plugin-rubocop` und `@qualis/plugin-brakeman` bleiben im Prozess von Qualis und führen in `prepare` ein Programm des Rechners aus, mit `runTool` aus `@qualis/plugin-api`. Das Programm wird nur in den Ordnern von `PATH` gesucht und in einem Ordner des Plugins ausgeführt: Im analysierten Projekt könnte ein Programm Einstellungen lesen, die zu ladenden Code nennen.

> [!TIP]
> [Tutorial: Plugin in beliebiger Sprache](process-plugin-tutorial.html) baut ein vollständiges Prozess-Plugin in Python, Nachricht für Nachricht. Das Roslyn-Regelpaket (`plugins/roslyn/dotnet`) ist ein größeres in C#, und `runStdioPlugin()` aus `@qualis/plugin-api` stellt jedes JavaScript-Plugin über dasselbe Protokoll bereit.

## Regeln brauchen Quellen

Das Schema verlangt mindestens einen Verweis je Regel. Damit der Katalog vertrauenswürdig bleibt:

- Stütze jede Regel auf Dokumentation der zuständigen Stelle: des Anbieters der Sprache oder Plattform, eines Standards (CWE, ISO, NIST, IETF) oder von OWASP.
- Erkläre das Problem in `rationale` **mit eigenen Worten** und verlinke in `references` den genauen Abschnitt. Definiert die maßgebliche Stelle das Format, aber nicht die Falle (die Spezifikation eines Dateiformats sagt selten, was ein doppelter Schlüssel bewirkt), verlinke den Abschnitt, der das Verhalten definiert, aus dem das Problem entsteht, und erkläre die Folge in `rationale`.
- Gib ein nicht konformes und ein konformes Beispiel an und teste, dass das erste die Regel auslöst und das zweite nicht.
- Ziehe einen Sicherheits-Hotspot einer Schwachstelle vor, wenn nur ein Mensch den Code beurteilen kann.
