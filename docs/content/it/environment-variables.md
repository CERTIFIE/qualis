---
title: Variabili d'ambiente
description: Elenca le variabili d'ambiente lette dal codice, e quelle aggiunte dal codice nuovo, prima di un rilascio.
source: f4ba1478b837d8ff
---
Un rilascio può fallire perché una variabile letta dal codice non ha un valore nel nuovo ambiente. `qualis analyze` le elenca tutte, così puoi controllarle prima di rilasciare.

```text title="Terminal"
Environment variables  3 read by the code, 1 added by the new code
  Make sure that they all have a value in the environment you deploy to.
  No default in the code
        DATABASE_URL  src/db.ts:3 (+1)
    new MAIL_API_KEY  src/mail.ts:8
  With a default in the code
        PORT          src/main.ts:2
```

La scheda **Ambiente** della UI web mostra lo stesso elenco con un collegamento a ogni punto, e **Copia i nomi** lo copia come righe `NAME=` per un file `.env`. `qualis result --json` lo fornisce agli script. L'elenco non cambia né il quality gate né il codice di uscita.

## Che cosa viene elencato

- **No default in the code** (nessun valore predefinito): almeno un punto legge la variabile senza dire che cosa usare se manca. Un testo vuoto (`?? ""`) e un errore non sono valori predefiniti.
- **With a default in the code** (con un valore predefinito): ogni punto ne ha uno, come in `process.env.PORT ?? "3000"`. Controlla che sia giusto per l'ambiente in cui rilasci.
- **new** (nuova): la variabile è aggiunta dal [codice nuovo](new-code.html). Una che il codice nuovo sposta soltanto, o legge in un punto in più, non è nuova.

In una [soluzione](several-projects.html) il riepilogo riunisce le variabili di tutti i progetti, e il report di ogni progetto ha le proprie.

## Dove vengono cercate

I file sono quelli della [configurazione](configuration.html#files) (`include`, `exclude`), meno il codice di test. Per i linguaggi non serve un plugin.

| Linguaggio o file | Che cosa viene riconosciuto |
| --- | --- |
| JavaScript, TypeScript, Vue, Svelte, Astro | `process.env.NAME`, `process.env["NAME"]`, `const { NAME } = process.env`, `import.meta.env.NAME`, `Bun.env.NAME`, `Deno.env.get("NAME")` |
| C# | `Environment.GetEnvironmentVariable("NAME")` |
| Python | `os.environ["NAME"]`, `os.environ.get("NAME")`, `os.getenv("NAME")` |
| Java, Kotlin, Scala, Groovy | `System.getenv("NAME")` |
| Go | `os.Getenv("NAME")`, `os.LookupEnv("NAME")` |
| Ruby | `ENV["NAME"]`, `ENV.fetch("NAME")` |
| PHP | `getenv("NAME")`, `env("NAME")`, `$_ENV["NAME"]` |
| Rust | `env::var("NAME")` |
| `.env.example`, `.env.sample`, `.env.template`, `.env.dist` | Righe `NAME=` (solo i nomi) |
| `compose.yml`, `docker-compose.yml` | `$NAME`, `${NAME}`, `${NAME:-default}` |

## I nomi, mai i valori

Il report contiene il nome di ogni variabile e i punti che la leggono. I valori, anche quelli predefiniti e quelli di `.env.example`, non ci entrano mai, e Qualis non guarda le variabili del tuo computer. I file `.env` non vengono letti.

## Limiti

- Un nome calcolato dal codice, o l'intero ambiente passato a una libreria (`schema.parse(process.env)`), non si può elencare: quei punti sono mostrati a parte, da controllare a mano. Elenca le variabili in `.env.example` e verranno trovate lì.
- La configurazione che un framework collega da solo alle variabili, come le chiavi di `appsettings.json` in .NET, non è elencata.
- Le variabili lette dalle dipendenze non sono elencate.
- Le variabili fornite dal sistema, dal terminale o dalla pipeline, come `PATH`, `HOME` o `CI`, sono escluse.
