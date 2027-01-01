---
title: Umgebungsvariablen
description: Listet vor einem Deployment die Umgebungsvariablen auf, die der Code liest, und die, die der neue Code hinzufügt.
source: f4ba1478b837d8ff
---
Ein Deployment kann scheitern, weil eine Variable, die der Code liest, in der neuen Umgebung keinen Wert hat. `qualis analyze` listet sie alle auf, damit du sie vor dem Deployment prüfen kannst.

```text title="Terminal"
Environment variables  3 read by the code, 1 added by the new code
  Make sure that they all have a value in the environment you deploy to.
  No default in the code
        DATABASE_URL  src/db.ts:3 (+1)
    new MAIL_API_KEY  src/mail.ts:8
  With a default in the code
        PORT          src/main.ts:2
```

Der Tab **Umgebung** der Web-UI zeigt dieselbe Liste mit einem Link zu jeder Stelle, und **Namen kopieren** kopiert sie als Zeilen `NAME=` für eine `.env`-Datei. `qualis result --json` liefert sie an Skripte. Die Liste ändert weder das Quality Gate noch den Exit-Code.

## Was aufgelistet wird

- **No default in the code** (kein Standardwert): Mindestens eine Stelle liest die Variable, ohne zu sagen, was sonst zu verwenden ist. Ein leerer Text (`?? ""`) und ein Fehler sind keine Standardwerte.
- **With a default in the code** (mit Standardwert): Jede Stelle hat einen, wie in `process.env.PORT ?? "3000"`. Prüfe, ob er für die Zielumgebung richtig ist.
- **new** (neu): Der [neue Code](new-code.html) fügt die Variable hinzu. Eine, die der neue Code nur verschiebt oder an einer weiteren Stelle liest, ist nicht neu.

In einer [Solution](several-projects.html) fasst die Zusammenfassung die Variablen aller Projekte zusammen, und der Bericht jedes Projekts hat seine eigenen.

## Wo gesucht wird

Die Dateien sind die der [Konfiguration](configuration.html#files) (`include`, `exclude`) ohne den Testcode. Für die Sprachen ist kein Plugin nötig.

| Sprache oder Datei | Was erkannt wird |
| --- | --- |
| JavaScript, TypeScript, Vue, Svelte, Astro | `process.env.NAME`, `process.env["NAME"]`, `const { NAME } = process.env`, `import.meta.env.NAME`, `Bun.env.NAME`, `Deno.env.get("NAME")` |
| C# | `Environment.GetEnvironmentVariable("NAME")` |
| Python | `os.environ["NAME"]`, `os.environ.get("NAME")`, `os.getenv("NAME")` |
| Java, Kotlin, Scala, Groovy | `System.getenv("NAME")` |
| Go | `os.Getenv("NAME")`, `os.LookupEnv("NAME")` |
| Ruby | `ENV["NAME"]`, `ENV.fetch("NAME")` |
| PHP | `getenv("NAME")`, `env("NAME")`, `$_ENV["NAME"]` |
| Rust | `env::var("NAME")` |
| `.env.example`, `.env.sample`, `.env.template`, `.env.dist` | Zeilen `NAME=` (nur die Namen) |
| `compose.yml`, `docker-compose.yml` | `$NAME`, `${NAME}`, `${NAME:-default}` |

## Namen, nie Werte

Der Bericht enthält den Namen jeder Variable und die Stellen, die sie lesen. Die Werte, auch die Standardwerte und die aus `.env.example`, gelangen nie hinein, und Qualis sieht sich die Variablen deines Computers nicht an. `.env`-Dateien werden nicht gelesen.

## Grenzen

- Ein Name, den der Code berechnet, oder die ganze Umgebung, die an eine Bibliothek übergeben wird (`schema.parse(process.env)`), lässt sich nicht auflisten: Diese Stellen werden getrennt gezeigt, zur Prüfung von Hand. Führe die Variablen in `.env.example` auf, dann werden sie dort gefunden.
- Konfiguration, die ein Framework selbst auf Variablen abbildet, etwa die Schlüssel der `appsettings.json` in .NET, wird nicht aufgelistet.
- Variablen, die die Abhängigkeiten lesen, werden nicht aufgelistet.
- Variablen, die das System, das Terminal oder die Pipeline setzt, wie `PATH`, `HOME` oder `CI`, werden weggelassen.
