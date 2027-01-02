---
title: Plugins hinzufügen
description: Die Plugins, die mit dem Befehl qualis kommen, ihre Optionen und wie du weitere installierst und aktivierst.
source: 3fa01ea7ce503393
---
Plugins bringen Qualis eine Sprache bei oder fügen einer Sprache Regeln hinzu. Die CLI bringt sechs davon mit, installiert und standardmäßig aktiviert: Ist dein Code TypeScript, JavaScript, C# oder Ruby, gibt es nichts zu tun.

## Mitgelieferte Plugins

| Plugin | Art | Analysiert |
|---|---|---|
| `@qualis/plugin-typescript` | Sprache | TypeScript und JavaScript (`.ts .tsx .mts .cts .js .jsx .mjs .cjs`), mit Typinformationen |
| `@qualis/plugin-csharp` | Sprache | C# (`.cs`) und das Markup von Razor-Seiten (`.cshtml .razor`), mit tree-sitter: kein .NET nötig |
| `@qualis/plugin-ruby` | Sprache | Ruby (`.rb .rake .gemspec .ru`) und ERB-Templates (`.erb`), mit tree-sitter: kein Ruby nötig. Seine Regeln für Ruby on Rails laufen dort, wo das Projekt Rails verwendet |
| `@qualis/plugin-eslint` | Regelpaket | Ergänzt TypeScript und JavaScript um die empfohlenen Regeln von ESLint und typescript-eslint, um weitere ihrer Regeln zu Fehlern und Lesbarkeit und um die Regeln von React zu Hooks |
| `@qualis/plugin-roslyn` | Regelpaket | Ergänzt C# um die Codeanalyseregeln von Microsoft .NET (CA); braucht das .NET SDK 10 |
| `@qualis/plugin-rubocop` | Regelpaket | Ergänzt Ruby um die Prüfungen von RuboCop zu Fehlern, Sicherheit, Ruby on Rails und Leistung; braucht [RuboCop](#the-tools-for-ruby) |
| `@qualis/plugin-brakeman` | Regelpaket | Ergänzt Anwendungen mit Ruby on Rails um die Sicherheitsprüfungen von Brakeman; **standardmäßig nicht aktiviert**, braucht [Brakeman](#the-tools-for-ruby) |

Einem **Sprach**-Plugin gehören die Dateien mit seinen Endungen, und es misst sie; ein **Regelpaket** ergänzt die Dateien eines Sprach-Plugins um die Regeln eines vorhandenen Analysators. Die Regeln aller Plugins stehen unter [Regeln](rules/index.html). Um ein eigenes zu schreiben, folge [Ein Plugin schreiben](plugins.html) und den Tutorials dazu.

## Ein Plugin hinzufügen

**Schritt 1.** Installiere das Plugin im Repository, wenn es ein npm-Paket ist:

```bash
npm install --save-dev qualis-plugin-yaml   # example name of a plugin published on npm
```

Ein Plugin kann auch ein beliebiges Programm auf der Festplatte sein, geschrieben in einer beliebigen Sprache: Dann ist mit npm nichts zu installieren.

**Schritt 2.** Trage es in `qualis.config.json` ein. Die Liste `plugins` **ersetzt** die Standardliste, führe also auch die mitgelieferten Plugins auf, die du behalten willst:

```json title="qualis.config.json"
{
  "plugins": [
    "@qualis/plugin-typescript",
    "@qualis/plugin-eslint",
    "qualis-plugin-yaml",
    { "command": "python3", "args": ["tools/qualis_python.py"] }
  ]
}
```

Jeder Eintrag ist ein Paketname, ein Paket mit Optionen (`{ "module": "…", "options": { … } }`) oder ein Befehl, der ein Plugin als eigenes Programm startet (`{ "command": "…", "args": [ … ], "options": { … } }`). Paketnamen werden von der Installation der CLI aus aufgelöst, die die mitgelieferten Plugins enthält. Module mit Pfadangabe, Befehle und nur im Repository installierte Pakete sind Code des Projekts: Sie werden nur geladen, wenn das Projekt vertrauenswürdig ist (`qualis analyze --trust`, `QUALIS_TRUST=1` oder ein Ja, wenn Qualis im Terminal fragt), und dann wird zuerst im `node_modules` des Projekts gesucht. Siehe [Sicherheitsmodell](security.html).

**Schritt 3.** Prüfe das Ergebnis:

```bash
qualis rules
```

Es listet die Regeln der konfigurierten Plugins auf und ob jede aktiviert ist. Führe dann `qualis analyze` wie gewohnt aus.

## Plugin-Optionen

| Plugin | Optionen |
|---|---|
| `@qualis/plugin-typescript` | `tsconfig`: Pfad der TypeScript-Konfiguration (Standard `tsconfig.json`). `typeCheck`: `false` deaktiviert die typbasierten Regeln. |
| `@qualis/plugin-ruby` | `rails`: `true` oder `false` schaltet die Regeln für Ruby on Rails in allen Dateien ein oder aus. Standardmäßig laufen sie, wenn ein `Gemfile`, `Gemfile.lock`, `gems.rb`, `gems.locked` oder `*.gemspec` im Ordner der Datei oder in einem darüber `rails` oder `railties` nennt, und wenn das Projekt keine dieser Dateien hat. |
| `@qualis/plugin-eslint` | `typeChecked`: führt die typbasierten Regeln von typescript-eslint aus (Standard: wenn `tsconfig.json` im Stammverzeichnis des Projekts liegt). `dependencyCheck`: `false` schaltet die Prüfung auf fehlende Abhängigkeiten ab (siehe unten). |
| `@qualis/plugin-roslyn` | `solution` oder `projects`: was geladen wird (Standard: die `.slnx`/`.sln` im Stammverzeichnis, sonst jede `.csproj`). `restore`: `false` überspringt das automatische `dotnet restore` von Projekten, die nie wiederhergestellt wurden (eine Wiederherstellung bricht nach 10 Minuten ab). `timeoutMinutes`: wie lange die gesamte Analyse dauern darf (Standard 30); die Ziele müssen im analysierten Ordner liegen. |
| `@qualis/plugin-rubocop` | `timeoutMinutes`: wie lange RuboCop laufen darf (Standard 10). |
| `@qualis/plugin-brakeman` | `confidence`: wie sicher sich Brakeman sein muss, `high`, `medium` (Standard) oder `weak`. `timeoutMinutes`: wie lange es je Anwendung laufen darf (Standard 15). |

```json title="qualis.config.json"
{
  "plugins": [
    { "module": "@qualis/plugin-typescript", "options": { "tsconfig": "tsconfig.app.json" } },
    "@qualis/plugin-csharp"
  ]
}
```

## Die Werkzeuge für Ruby

Die Pakete für Ruby führen das auf dem Rechner installierte Werkzeug aus, gesucht in den Ordnern von `PATH`:

```bash
gem install rubocop rubocop-rails rubocop-performance
gem install brakeman
```

- **RuboCop** 1.72 oder neuer. Fehlt es oder eine seiner Erweiterungen, sagt das eine Warnung, und die übrigen Regeln laufen. Die Prüfungen zum Stil des Codes bleiben außen vor. Diejenigen, die dasselbe Problem finden wie eine Regel von `@qualis/plugin-ruby`, sind anfangs deaktiviert; wer eine aktiviert, ersetzt damit diese Regel.
- **Brakeman** verfolgt die Daten einer Anfrage durch die Anwendung, vom Controller bis zur Abfrage oder zur Seite. Es ist [kostenlos für nicht kommerzielle Nutzung](https://github.com/presidentbeef/brakeman) und kein Teil von Qualis: Prüfe, ob seine Lizenz für dich passt, installiere es und nimm das Plugin in die Liste auf.

```json title="qualis.config.json"
{
  "plugins": [
    "@qualis/plugin-ruby",
    "@qualis/plugin-rubocop",
    { "module": "@qualis/plugin-brakeman", "options": { "confidence": "high" } }
  ]
}
```

Keines der beiden liest seine Konfiguration aus dem analysierten Projekt, denn `.rubocop.yml` und `config/brakeman.yml` können Code nennen, der geladen wird: Aktiviere und deaktiviere die Regeln in `qualis.config.json`. Die Kommentare `# rubocop:disable` und die in `config/brakeman.ignore` akzeptierten Warnungen gelten. Um die Konfiguration des Projekts zu verwenden, führe das Werkzeug selbst aus und [importiere seinen Bericht](external-issues.html).

## Zuerst die Abhängigkeiten installieren

Typbasierte Regeln brauchen die Typen der Pakete, die der Code importiert. Analysiere ein JavaScript- oder TypeScript-Projekt erst **nach** der Installation seiner Abhängigkeiten (`npm ci`, `pnpm install`): Ohne sie hat jeder importierte Wert den Typ `any`, und Regeln wie `ts-no-unsafe-call` oder `ts-no-unsafe-member-access` würden sauberen Code tausendfach melden.

Das ESLint-Plugin prüft das vor der Analyse. Fehlen importierte Pakete oder Typen, die der Code braucht (`@types/node` für Node.js-Code, die `types` von `tsconfig.json`), schreibt es eine einzige Warnung, die sie nennt, und überspringt die typbasierten Regeln, die Werte vom Typ `any` melden (`ts-no-unsafe-*`, `ts-no-redundant-type-constituents`, `ts-restrict-template-expressions` und einige weitere). Die übrigen Regeln laufen wie gewohnt. Installiere die Abhängigkeiten und analysiere erneut, um diese Regeln zurückzubekommen. Aliasse gelten nicht als Pakete: Jede Datei wird mit der nächstgelegenen `tsconfig.json` betrachtet, die sie enthält, samt dem, was diese per `extends` und `references` einbindet.

## Ergebnisse anderer Werkzeuge

Um Ergebnisse von Lintern zu importieren, die du bereits nutzt (SARIF oder ESLint-JSON), brauchst du kein Plugin: siehe [Externe Befunde](external-issues.html). Für ein eigenes Plugin siehe [Ein Plugin schreiben](plugins.html).
