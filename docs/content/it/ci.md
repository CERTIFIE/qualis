---
title: Integrazione nella CI
description: Esegui l'analisi in una pipeline, ferma la build quando il quality gate non è superato e pubblica SARIF.
source: 977dcd6f7d995b7a
---
La CLI termina con un codice su cui la pipeline può agire:

| Codice di uscita | Significato |
|---|---|
| `0` | Il quality gate è superato, o è stato indicato `--no-fail`. |
| `1` | Il quality gate non è superato. |
| `2` | L'analisi non è stata eseguita (configurazione non valida, errore di un plugin, riferimento mancante), oppure la cartella contiene più progetti e né la configurazione né `--as` dicono come analizzarla. |

Un monorepo o una soluzione .NET con più progetti ha bisogno che la scelta sia nel repository, in `qualis.config.json` (`"layout": "project"` o una sezione `solution`, come la scrive `qualis init`), oppure di `--as project|solution` nella pipeline: la CI non può rispondere alla domanda che fa un terminale. Vedi [Più progetti in una cartella](several-projects.html).

Il codice nuovo è rilevato automaticamente nelle pull request: Qualis legge il ramo di destinazione da `GITHUB_BASE_REF` (GitHub Actions), `SYSTEM_PULLREQUEST_TARGETBRANCH` (Azure DevOps) o `CI_MERGE_REQUEST_TARGET_BRANCH_NAME` (GitLab). La pipeline deve scaricare abbastanza storia perché `git merge-base` trovi l'antenato comune: con un clone parziale Qualis avvisa che il codice nuovo non può essere determinato (vedi [Checkout nella CI](new-code.html#ci-checkouts)).

Nella CI esegui l'analisi con `--strict`: le condizioni del quality gate senza dati (nessun codice nuovo per via del checkout, un report di copertura o di test mancante o che non nomina nessuno dei file analizzati) fanno allora fallire il gate invece di passare senza controllo. Vedi [Nessun dato](quality-gate.html#no-data).

## GitHub Actions

```yaml title=".github/workflows/quality.yml"
name: quality
on: [pull_request]
permissions:
  contents: read
  security-events: write
jobs:
  qualis:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npm ci
      - run: npm test -- --coverage
      - run: npx qualis analyze . --strict --format json,sarif --coverage coverage/lcov.info
      - uses: github/codeql-action/upload-sarif@v3
        if: always()
        with:
          sarif_file: .qualis/report.sarif
```

Il workflow esegue il `qualis` delle dipendenze di sviluppo del progetto (vedi [Installare la CLI](installation.html#or-add-it-to-a-project)): arriva da npmjs, quindi `npm ci` non richiede configurazione del registry né token.

## Azure DevOps

```yaml title="azure-pipelines.yml"
steps:
  - checkout: self
    fetchDepth: 0
  - task: UseDotNet@2
    inputs:
      version: 8.x
  - script: dotnet test --logger trx --collect "XPlat Code Coverage"
    displayName: Tests
  - script: npx qualis analyze . --strict --tests "**/*.trx" --coverage "**/coverage.cobertura.xml"
    displayName: Qualis
```

In alternativa, elenca i comandi dei test in [`tests.run`](coverage-and-tests.html#run-the-tests-before-the-analysis) di `qualis.config.json` ed esegui `qualis analyze --trust` (o imposta `QUALIS_TRUST=1`): Qualis li esegue da sé, e la stessa configurazione funziona sul computer di uno sviluppatore e nella pipeline. Senza `--trust` una pipeline non li esegue, perché la configurazione viene dal repository. Non dichiarare mai attendibili le pull request dai fork: vedi [Analizzare pull request nella CI](security.html#analysing-pull-requests-in-ci).

## Conservare il report

Archivia `.qualis/report.json` come artefatto della build: contiene tutto ciò che serve a un visualizzatore, e confrontare due report mostra come evolve la qualità. Aggiungi `--include-sources` quando il visualizzatore non ha accesso al repository; un report così contiene il codice sorgente, quindi pubblicalo solo dove il codice può essere letto.
