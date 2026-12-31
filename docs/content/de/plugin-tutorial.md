---
title: Tutorial: TypeScript-Plugin
description: Ein Qualis-Sprach-Plugin in TypeScript schreiben, testen, prüfen und veröffentlichen, aus einem leeren Ordner, mit dem vollständigen Code eines funktionierenden Plugins.
source: cee43cbb412e8051
---
Dieses Tutorial schreibt ein Sprach-Plugin für Java-Dateien im Format `.properties`, mit zwei Regeln: ein doppelt definierter Schlüssel und ein Wert, der mit Leerzeichen endet. Am Ende hast du ein funktionierendes Plugin, seine Tests und ein Paket zum Veröffentlichen. Jede auf dieser Seite gezeigte Datei ist der Code, den die Tests von Qualis ausführen, er funktioniert also so, wie er dasteht.

Du brauchst Node.js 22.18 oder neuer, das den TypeScript-Quellcode direkt ausführt, wie es dieses Tutorial tut, und npm. Das veröffentlichte Paket aus Schritt 6 ist JavaScript und läuft mit Node.js 20.19, wie Qualis. Der [Leitfaden für Sprach-Plugins](language-plugins.html) ist der vollständige Vertrag; diese Seite zeigt die Teile, die ein erstes Plugin braucht.

## 1. Das Paket anlegen

```bash
mkdir qualis-plugin-properties && cd qualis-plugin-properties
npm init -y
npm install @qualis/plugin-api@npm:{{npm-scope}}/qualis-plugin-api
npm install --save-dev vitest
```

Die API wird unter ihrem Namen im Quellcode installiert, `@qualis/plugin-api`, damit die Importe unten unverändert funktionieren. Sie ist eine Abhängigkeit, keine Entwicklungsabhängigkeit: Das Plugin verwendet sie, wenn es läuft. Sie liefert die Typen des Vertrags und einige Hilfsfunktionen: `definePlugin`, `LineIndex` (Zeilen- und Spaltenpositionen), `Suppressions` (die `qualis-ignore-*`-Kommentare).

{{include:examples/properties-plugin/package.json}}

Bearbeite die von `npm init` geschriebene `package.json`, bis sie so aussieht: `"type": "module"`, `exports` statt `main`. `exports` zeigt auf den TypeScript-Quellcode, den Node.js unverändert ausführt. Zum Veröffentlichen siehe [Schritt 6](#6-publish-it).

## 2. Das Plugin und seine Regeln beschreiben

Ein Plugin ist sein **Manifest** (ID, Name, Version, die Sprachen, für die es zuständig ist, und seine Regeln) und dazu die Funktionen, die der Host aufruft. Das Manifest ist das Objekt, das am Ende der Datei unten an `definePlugin` übergeben wird.

Jede Regel deklariert, was sie meldet und warum. Drei Felder sind am wichtigsten:

- `references`: mindestens eine offizielle Quelle des Problems. Hier die Dokumentation von `java.util.Properties.load`, die sagt, wie die Datei gelesen wird. Das Schema lehnt eine Regel ohne Quelle ab ([Regeln brauchen Quellen](plugins.html#rules-need-sources)).
- `rationale`: das Problem mit eigenen Worten, nicht aus der Quelle kopiert.
- `noncompliantExample` und `compliantExample`: ein Codebeispiel, das die Regel auslöst, und eines, das es nicht tut. Die Tests aus Schritt 4 und `qualis plugin check` führen sie aus.

Regel-IDs beginnen mit der Plugin-ID (`properties:duplicate-key`); der Typ (`bug`, `vulnerability`, `security-hotspot`, `code-smell`) entscheidet, welche Bewertung ein Befund senkt ([Bewertungen](ratings.html)).

## 3. Eine Datei analysieren

Der Host ruft `analyzeFile` einmal je Datei auf, mit der Datei, ihrem Inhalt und den eingeschalteten Regeln. Zurück kommt eine **Dateianalyse**:

- `issues`: einer je Problem, mit Regel-ID, Meldung und Bereich. Positionen sind Zeilen und Spalten ab 1, Spalten in UTF-16-Codeeinheiten gezählt; die Endspalte ist exklusiv ([Positionen](language-plugins.html#positions)). Melde nur die Regeln, die die Anfrage nennt.
- `measures`: Zeilen, Codezeilen, Kommentarzeilen, Funktionen, Klassen, Anweisungen und die beiden Komplexitäten, wie in [Metriken](metrics.html) definiert. Eine Kommentarzeile zählt nur, wenn sie einen Buchstaben oder eine Ziffer enthält, `# ----` also nicht. Eine `.properties`-Datei hat keine Funktionen, daher sind die meisten Werte 0 ([Sprachen ohne Code](language-plugins.html#languages-without-code)).
- `codeLines`: die Zeilen mit Code, damit Qualis [neuen Code](new-code.html) zeilenweise messen kann.
- `executableLines`: `[]`, weil in der Datei nichts ausgeführt wird; ohne dieses Feld würde ein Projekt mit Abdeckungsberichten ihre Zeilen als nicht abgedeckt zählen.

Kommentare zum Unterdrücken bekommst du geschenkt: `Suppressions.parse` liest die Direktiven `qualis-ignore-line`, `qualis-ignore-next-line` und `qualis-ignore-file` aus den Kommentaren, die du übergibst (jeder mit seinen Zeilen und seinem Text, einschließlich `#`), und `isSuppressed` sagt, ob ein Befund unterdrückt ist.

Das Plugin ist eine einzige Datei. Um es aufzuteilen, importiere die anderen Dateien mit ihrer Endung `.ts` (`import { RULES } from "./rules.ts"`): Node.js führt sie unverändert aus, und die `tsconfig.json` aus Schritt 6 schreibt die Importe in `.js` um.

{{include:examples/properties-plugin/src/index.ts}}

## 4. Testen

Teste jede Regel mit ihren eigenen Beispielen und mit den Fällen, in denen man leicht Fehler macht: Positionen, fortgesetzte Zeilen, Unterdrückungen. `analyzeProperties` ist eine gewöhnliche Funktion, die Tests rufen sie also direkt auf.

{{include:examples/properties-plugin/test/plugin.test.ts}}

```bash
npx vitest run
```

## 5. An einem Projekt ausprobieren

Gib das Plugin im zu analysierenden Projekt in `qualis.config.json` mit seinem Pfad an. Ein Pfad beginnt mit `./` oder `../` (ab dem Stammverzeichnis des Projekts) oder ist absolut; ein Name ohne diese Zeichen ist ein Paketname:

```json title="qualis.config.json"
{
  "plugins": [{ "module": "../qualis-plugin-properties/src/index.ts" }]
}
```

```bash
qualis rules            # the two rules of the plugin are listed
qualis analyze --trust  # a plugin named by path is code of the project: Qualis asks before it runs it
```

Lass dann Qualis das Plugin gegen den Vertrag prüfen: Es führt die Beispiele jeder Regel aus und prüft jedes Ergebnis. `plugin check` nimmt einen Pfad oder Paketnamen und führt das Plugin ohne Rückfrage aus, weil du deinen eigenen Code angibst.

```bash
qualis plugin check ../qualis-plugin-properties/src/index.ts
```

## 6. Veröffentlichen

Ein npm-Paket liefert JavaScript aus: Kompiliere den Quellcode mit `tsc` und lass `exports` auf das Ergebnis zeigen.

```json title="tsconfig.json"
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "outDir": "dist",
    "declaration": true,
    "strict": true,
    "rewriteRelativeImportExtensions": true
  },
  "include": ["src"]
}
```

Setze in der `package.json` `"exports": "./dist/index.js"`, ergänze `"files": ["dist"]` und ein Skript `"build": "tsc"`, dann `npm publish`. Benutzer installieren das Paket und geben es in `plugins` mit seinem Paketnamen an ([Plugins hinzufügen](add-plugins.html)); ein neben der CLI installiertes Plugin braucht kein Vertrauen.

Als Nächstes: dieselben Schritte für ein Plugin in einer anderen Sprache, im [Tutorial: Plugin in beliebiger Sprache](process-plugin-tutorial.html).
