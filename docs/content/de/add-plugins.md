---
title: Plugins hinzufügen
description: Die Plugins, die mit dem Befehl qualis kommen, ihre Optionen und wie du weitere installierst und aktivierst.
source: 4d27fc19302190fe
---
Plugins bringen Qualis eine Sprache bei oder fügen einer Sprache Regeln hinzu. Die CLI bringt fünf davon mit, installiert und standardmäßig aktiviert: Ist dein Code TypeScript, JavaScript, C# oder Ruby, gibt es nichts zu tun.

## Mitgelieferte Plugins

| Plugin | Art | Analysiert |
|---|---|---|
| `@qualis/plugin-typescript` | Sprache | TypeScript und JavaScript (`.ts .tsx .mts .cts .js .jsx .mjs .cjs`), mit Typinformationen |
| `@qualis/plugin-csharp` | Sprache | C# (`.cs`), mit tree-sitter: kein .NET nötig |
| `@qualis/plugin-ruby` | Sprache | Ruby (`.rb .rake .gemspec .ru`) und ERB-Templates (`.erb`), mit tree-sitter: kein Ruby nötig. Seine Regeln für Ruby on Rails laufen dort, wo das Projekt Rails verwendet |
| `@qualis/plugin-eslint` | Regelpaket | Ergänzt TypeScript und JavaScript um die empfohlenen Regeln von ESLint und typescript-eslint |
| `@qualis/plugin-roslyn` | Regelpaket | Ergänzt C# um die Codeanalyseregeln von Microsoft .NET (CA); braucht das .NET SDK 10 |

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

```json title="qualis.config.json"
{
  "plugins": [
    { "module": "@qualis/plugin-typescript", "options": { "tsconfig": "tsconfig.app.json" } },
    "@qualis/plugin-csharp"
  ]
}
```

## Zuerst die Abhängigkeiten installieren

Typbasierte Regeln brauchen die Typen der Pakete, die der Code importiert. Analysiere ein JavaScript- oder TypeScript-Projekt erst **nach** der Installation seiner Abhängigkeiten (`npm ci`, `pnpm install`): Ohne sie hat jeder importierte Wert den Typ `any`, und Regeln wie `ts-no-unsafe-call` oder `ts-no-unsafe-member-access` würden sauberen Code tausendfach melden.

Das ESLint-Plugin prüft das vor der Analyse. Fehlen importierte Pakete oder Typen, die der Code braucht (`@types/node` für Node.js-Code, die `types` von `tsconfig.json`), schreibt es eine einzige Warnung, die sie nennt, und überspringt die typbasierten Regeln, die Werte vom Typ `any` melden (`ts-no-unsafe-*`, `ts-no-redundant-type-constituents`, `ts-restrict-template-expressions` und einige weitere). Die übrigen Regeln laufen wie gewohnt. Installiere die Abhängigkeiten und analysiere erneut, um diese Regeln zurückzubekommen. Aliasse gelten nicht als Pakete: Jede Datei wird mit der nächstgelegenen `tsconfig.json` betrachtet, die sie enthält, samt dem, was diese per `extends` und `references` einbindet.

## Ergebnisse anderer Werkzeuge

Um Ergebnisse von Lintern zu importieren, die du bereits nutzt (SARIF oder ESLint-JSON), brauchst du kein Plugin: siehe [Externe Befunde](external-issues.html). Für ein eigenes Plugin siehe [Ein Plugin schreiben](plugins.html).
