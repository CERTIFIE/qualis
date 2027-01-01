---
title: Analizzare un repository
description: Prepara un repository, esegui qualis analyze, leggi i risultati nel terminale e nella cartella .qualis.
source: 2b5c5e9d44dca54e
---
Questa pagina porta un repository dalla prima analisi a risultati che puoi usare. Tutte le opzioni sono elencate in [Riga di comando](cli.html).

## Preparare il repository

Qualis funziona senza configurazione: trova i linguaggi dall'estensione dei file e salta i file ignorati da git. Vale comunque la pena di fare una volta un piccolo passo, nella radice del repository: crea un file di configurazione, per cambiare in seguito il quality gate, i file analizzati, le regole o i [plugin](add-plugins.html):

```bash
qualis init
```

Scrive `qualis.config.json` con il quality gate predefinito, le posizioni abituali dei report di copertura e di test e l'output SARIF, e non sovrascrive mai un file esistente. In un repository git aggiunge anche la cartella dei risultati, `.qualis/`, al `.gitignore`, perché ogni analisi la riscrive. Se non usi `qualis init`, aggiungi tu quella riga. Ogni impostazione è descritta in [Configurazione](configuration.html).

Se Qualis è una [dipendenza di sviluppo](installation.html#or-add-it-to-a-project) del progetto, aggiungi anche uno script:

```json title="package.json"
{
  "scripts": {
    "analyze": "qualis analyze"
  }
}
```

Le opzioni si accodano allo script: `pnpm analyze --issues`, o con npm `npm run analyze -- --issues`.

## Eseguire l'analisi

Esegui `qualis analyze` nella radice del repository, oppure indica la cartella:

```bash
cd ~/projects/my-app
qualis analyze
```

Qualis trova i linguaggi dall'estensione dei file (TypeScript, JavaScript, C# e Ruby con i plugin inclusi), salta i file ignorati da git e analizza il resto. Per la prima esecuzione non serve alcuna configurazione.

## Leggere il riepilogo

Il comando stampa prima il quality gate, poi le valutazioni, la copertura, le duplicazioni e la complessità:

```text title="Terminal"
my-app  1 files, 12 lines of code, 813 ms

Quality gate "Qualis default": PASSED
  – issues (new code) = no data  fails when > 0
  – coverage (new code) = no data  fails when < 80
  ✓ failedFiles (overall) = 0  fails when > 0

Overall code
  Security        D  1 vulnerabilities
  Reliability     C  1 bugs
  Maintainability A  0 code smells, debt 0min (0%)
  Coverage        –  no coverage report
  Duplications     0.0%  0 blocks, 0 lines

Complexity
  Cyclomatic      5 total, 2.5 avg/function, max 4
  Cognitive       7 total, 3.5 avg/function, max 7
  Most complex functions:
      4  total  src/app.ts:1

Report: .qualis/report.json
Report: .qualis/history/20261105T204734603Z.json
```

- Una condizione del gate mostra **✓** quando è superata, **✗** quando non lo è e **–** quando non ci sono dati. Le condizioni sul codice nuovo non hanno dati sul ramo predefinito, dove nulla è nuovo, o senza git; vedi [Codice nuovo](new-code.html).
- Le valutazioni vanno da A (la migliore) a E. [Valutazioni e debito tecnico](ratings.html) spiega come sono calcolate.
- L'ultimo elenco è quello delle [variabili d'ambiente](environment-variables.html) lette dal codice, con quelle aggiunte dal codice nuovo: assicurati che siano tutte valorizzate prima del rilascio.
- Il codice di uscita comunica l'esito agli script: `0` il gate è superato, `1` non è superato, `2` l'analisi non è stata eseguita.

## Vedere le segnalazioni

Aggiungi `--issues` per stampare ogni segnalazione, una per riga, con posizione, gravità, messaggio e regola:

```bash
qualis analyze --issues
```

```text title="Terminal"
src/app.ts:11:18  critical Do not hard-code the value of "password"; load it from the environment or a secret store.  typescript:no-hardcoded-credentials
src/app.ts:12:32  major    Await this promise or handle its rejection with .catch().  typescript:no-floating-promises
```

Ogni regola è documentata, con la fonte ufficiale da cui deriva, in [Regole](rules/index.html). Per elencare le regole attive nel tuo progetto, esegui `qualis rules`. Per silenziare una segnalazione sul posto, o disattivare una regola, vedi [Configurazione](configuration.html).

## I risultati in .qualis

Ogni analisi scrive nella cartella `.qualis/` del repository:

| File | Contenuto |
|---|---|
| `.qualis/report.json` | L'ultima analisi: quality gate, misure, file, segnalazioni, regole, duplicazioni, test. |
| `.qualis/history/<timestamp>.json` | Una copia di ogni analisi recente, compresa l'ultima; si conservano le 20 più nuove (`--history`). |
| `.qualis/report.sarif` | SARIF 2.1.0, quando `sarif` è tra i formati (`--format json,sarif`, o la configurazione scritta da `qualis init`). |

Che cosa farne:

- **Costruisci le tue pagine o i tuoi strumenti.** `report.json` segue un [JSON Schema pubblicato](report-format.html), con i tipi TypeScript in `@qualis/schema`; `qualis validate` verifica un file rispetto allo schema.
- **Sfogliali in Qualis UI.** [Installa Qualis UI](ui-install.html) e [collega il repository](web-ui.html): legge `.qualis/` a ogni visita, quindi ogni nuova analisi appare da sola.
- **Mostrali nel code scanning.** Carica `report.sarif` su GitHub o Azure DevOps (vedi [Integrazione nella CI](ci.html)).

## Aggiungere copertura e risultati dei test

Qualis non esegue i tuoi test: legge i report scritti dal programma che li esegue. Lancia prima i test con la copertura, poi analizza:

```bash tab=Node.js
npx vitest run --coverage --coverage.reporter=lcov --reporter=junit --outputFile=reports/junit.xml
qualis analyze --coverage coverage/lcov.info --tests reports/junit.xml
```

```bash tab=.NET
dotnet test --logger trx --collect "XPlat Code Coverage;Format=opencover"
qualis analyze --coverage "**/coverage.opencover.xml" --tests "**/*.trx"
```

I report di copertura possono essere LCOV, Cobertura, OpenCover, JaCoCo, Clover o profili di copertura di Go; quelli dei test JUnit XML o TRX. `--coverage` e `--tests` sono ripetibili e accettano pattern glob; mettili in `qualis.config.json` per non ripeterli. I file sorgente assenti dal report di copertura contano come non coperti: vedi [Copertura e test](coverage-and-tests.html).

## Confrontare con un ramo

Su un ramo di lavoro, Qualis confronta il codice con il ramo da cui è partito e applica le condizioni del gate sul codice nuovo alle sole righe modificate. Il riferimento è rilevato automaticamente; indicalo quando non è quello che vuoi:

```bash
qualis analyze --new-code origin/main
```

## Eseguirla nella CI

Il codice di uscita ferma la pipeline quando il gate non è superato. Scrivi SARIF per mostrare le segnalazioni nel code scanning di GitHub o Azure DevOps:

```bash
qualis analyze --format json,sarif
```

[Integrazione nella CI](ci.html) ha pipeline complete per GitHub Actions e Azure DevOps.
