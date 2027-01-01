---
title: Die CLI installieren
description: Installiere den Befehl qualis über npm, global oder als Entwicklungsabhängigkeit eines Projekts.
source: 8a214903d49db179
---
## Voraussetzungen

- **Node.js 20.19** oder neuer.
- **git**, um ignorierte Dateien zu überspringen und neuen Code zu erkennen.
- **.NET SDK 10**, optional: Es aktiviert das [Regelpaket Roslyn](rules/roslyn.html), die Microsoft-Analysatoren für C#. Ohne es wird C# trotzdem analysiert (.NET ist nicht nötig).

## Auf deinem Computer installieren

Installiere den Befehl `qualis` über npm:

```bash
npm install --global {{npm-scope}}/qualis{{npm-tag}}
qualis --version
```

Das Paket heißt `{{npm-scope}}/qualis`, der Befehl `qualis`. Weder `.npmrc` noch Token sind nötig: Die Pakete sind auf [npmjs](https://www.npmjs.com/package/{{npm-scope}}/qualis) öffentlich. Zum Aktualisieren führe denselben Befehl erneut aus; zum Entfernen: `npm uninstall --global {{npm-scope}}/qualis`.

## Oder einem Projekt hinzufügen

Damit alle Entwickler und die CI dieselbe Version haben, füge Qualis als Entwicklungsabhängigkeit hinzu (offizielle Releases haben das Tag `latest`, Beta-Builds das Tag `beta`):

```bash tab=npm
npm install --save-dev {{npm-scope}}/qualis{{npm-tag}}
npx qualis analyze
```

```bash tab=pnpm
pnpm add --save-dev {{npm-scope}}/qualis{{npm-tag}}
pnpm qualis analyze
```

## Ohne Registry: Download des Release

Wenn der Computer npmjs nicht erreicht, lade das Archiv des Release von [GitHub]({{release-url}}) herunter. Es enthält den Befehl `qualis` mit allen Abhängigkeiten. Diese Dokumentation beschreibt Qualis {{version}}:

{{downloads}}

Entpacke es und installiere es global:

```bash
tar -xzf qualis-{{version}}.tar.gz
npm install --global ./qualis-{{version}}
qualis --version
```

Entpacke unter Windows das `.zip` und führe dasselbe `npm install --global` für den entpackten Ordner aus.

## Über GitHub Packages

Dieselben Pakete liegen auch auf [GitHub Packages]({{repo-url}}/packages) als `{{npm-scope}}/qualis`, `{{npm-scope}}/qualis-core`, … GitHub Packages verlangt auch für öffentliche Pakete ein Token: Erstelle ein Personal Access Token (classic) mit dem Scope `read:packages` und sage npm in der `.npmrc` des Projekts (oder in `~/.npmrc`), wo die Pakete `{{npm-scope}}` liegen:

```ini title=".npmrc"
{{npm-scope}}:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${GITHUB_TOKEN}
```

Durch die Zeile mit dem Scope holt npm jedes `{{npm-scope}}`-Paket von GitHub Packages; die Installationsbefehle oben bleiben gleich. In GitHub Actions genügt das eigene `GITHUB_TOKEN` des Workflows mit `permissions: packages: read`.

## Die Installation prüfen

```bash
qualis --version
qualis rules
```

`qualis rules` listet die Regeln der konfigurierten Plugins auf und ob jede aktiviert ist. Fehlen die Roslyn-Regeln, führe `qualis analyze --verbose` in einem C#-Projekt aus: Das Protokoll sagt, warum das Regelpaket übersprungen wurde.

Weiter: [Ein Repository analysieren](usage.html). Um Qualis aus einem Checkout des Quellcodes auszuführen, siehe [Mitwirken](contributing.html#build-from-source).

## Pakete

Die CLI hängt von allen folgenden Paketen ab, mit ihr werden also auch sie installiert. Im Quellcode heißen sie `@qualis/*`; auf npmjs und GitHub Packages sind sie unter dem Scope `{{npm-scope}}` veröffentlicht, und ihre Abhängigkeiten untereinander sind npm-Aliasse, sodass der Code weiterhin `@qualis/*` importiert.

| Paket | Veröffentlicht als | Zweck |
|---|---|---|
| [`qualis`]({{tree-url}}/packages/cli) | `{{npm-scope}}/qualis` (auf npmjs auch `qualis`) | Befehlszeilenschnittstelle; hängt von den mitgelieferten Plugins ab. |
| [`@qualis/core`]({{tree-url}}/packages/core) | `{{npm-scope}}/qualis-core` | Analyse-Engine, als Bibliothek nutzbar (`Analyzer.analyze()`, `ReportWriter.write()`). |
| [`@qualis/schema`]({{tree-url}}/packages/schema) | `{{npm-scope}}/qualis-schema` | JSON Schemas und TypeScript-Typen für Bericht, Konfiguration und Plugin-Protokoll. |
| [`@qualis/plugin-api`]({{tree-url}}/packages/plugin-api) | `{{npm-scope}}/qualis-plugin-api` | Vertrag und Hilfsfunktionen, um [Plugins zu schreiben](plugins.html). |
| [`@qualis/plugin-typescript`]({{tree-url}}/plugins/typescript) | `{{npm-scope}}/qualis-plugin-typescript` | Plugin für TypeScript und JavaScript. |
| [`@qualis/plugin-csharp`]({{tree-url}}/plugins/csharp) | `{{npm-scope}}/qualis-plugin-csharp` | Plugin für C# (tree-sitter, kein .NET nötig). |
| [`@qualis/plugin-ruby`]({{tree-url}}/plugins/ruby) | `{{npm-scope}}/qualis-plugin-ruby` | Plugin für Ruby, ERB und Ruby on Rails (tree-sitter, kein Ruby nötig). |
| [`@qualis/plugin-eslint`]({{tree-url}}/plugins/eslint) | `{{npm-scope}}/qualis-plugin-eslint` | Regelpaket: empfohlene Regeln von ESLint und typescript-eslint. |
| [`@qualis/plugin-roslyn`]({{tree-url}}/plugins/roslyn) | `{{npm-scope}}/qualis-plugin-roslyn` | Regelpaket: Codeanalyseregeln von Microsoft .NET (CA), ausgeführt von einem .NET-Hilfsprogramm. |
| [`@qualis/plugin-rubocop`]({{tree-url}}/plugins/rubocop) | `{{npm-scope}}/qualis-plugin-rubocop` | Regelpaket: die Prüfungen von RuboCop, ausgeführt vom installierten RuboCop. |
| [`@qualis/plugin-brakeman`]({{tree-url}}/plugins/brakeman) | `{{npm-scope}}/qualis-plugin-brakeman` | Regelpaket: die Sicherheitsprüfungen von Brakeman für Ruby on Rails, ausgeführt vom installierten Brakeman. Standardmäßig nicht aktiviert. |
| [`@qualis/ui`]({{tree-url}}/packages/ui) | `{{npm-scope}}/qualis-ui`, `{{ui-image}}` | [Qualis UI](ui-install.html) mit dem Befehl `qualis-ui` und als Container-Image. Keine Abhängigkeit der CLI: separat zu installieren. |
