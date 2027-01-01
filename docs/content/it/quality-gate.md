---
title: Quality gate
description: Le condizioni che decidono se un'analisi è superata, il gate predefinito e come definire il proprio.
source: a9e98195f069107d
---
Il quality gate è un elenco di condizioni sulle metriche. L'analisi **non è superata** quando almeno una condizione non lo è; la CLI termina allora con codice 1.

## Gate predefinito

| Metrica | Ambito | Non superata quando |
|---|---|---|
| Segnalazioni | Codice nuovo | sopra 0 |
| Hotspot di sicurezza | Codice nuovo | sopra 0 |
| Copertura | Codice nuovo | sotto l'80% |
| Linee duplicate | Codice nuovo | sopra il 3% |
| Valutazione della sicurezza | Complessivo | peggiore di C: una vulnerabilità critica o bloccante, nel codice o in una dipendenza |
| Test falliti | Complessivo | sopra 0 |
| File non analizzati | Complessivo | sopra 0 |

Il gate predefinito si concentra sul codice nuovo: un progetto datato può adottare Qualis senza correggere prima il passato, mentre ogni modifica deve essere pulita, senza nuove segnalazioni né nuovi hotspot di sicurezza. Tre condizioni complessive valgono ovunque, anche sul ramo predefinito dove non c'è codice nuovo: una vulnerabilità critica (compresa una CVE critica nota in una dipendenza), un test fallito e un file che non si è potuto analizzare fanno fallire il gate. Gli obiettivi di copertura e duplicazione sono convenzioni di squadra; adattali al tuo progetto.

## Nessun dato

Una condizione la cui metrica non è disponibile è **senza dati**. Il report ne dà il motivo (`reason`) e il criterio applicato (`onNoData`), e il riepilogo li stampa entrambi sotto la condizione. Motivi tipici:

- nessun report di copertura o di test è configurato, il modello configurato non corrisponde ad alcun file, oppure i report non nominano alcun file analizzato (percorsi sbagliati);
- il codice nuovo non si può determinare: il progetto non è in una cartella di lavoro git, il clone è superficiale, oppure il ramo di destinazione della pull request non è stato scaricato (vedi [Codice nuovo](new-code.html#ci-checkouts));
- non è stato possibile controllare le vulnerabilità di tutte le dipendenze (le fonti degli avvisi non erano raggiungibili, oppure `--offline` senza risposte in cache). In quel caso una condizione complessiva `securityRating` o `vulnerabilities` che sarebbe superata ha **dati incompleti**: mantiene il suo valore, ma è trattata come una condizione senza dati, perché è superata solo sul codice e sui pacchetti controllati. Una condizione che non è comunque superata resta tale.

Che cosa fa una condizione del genere lo stabilisce `onNoData`, per l'intero gate o per singola condizione:

| `onNoData` | Effetto |
|---|---|
| `"warn"` (predefinito fuori dalla CI, e ovunque per test e copertura mancanti) | La condizione resta **senza dati** e non fa fallire il gate; il riepilogo e la diagnostica avvisano che non è stata valutata. |
| `"fail"` (predefinito nella CI per le altre condizioni) | La condizione **non è superata**, e con essa il gate. |
| `"ignore"` | La condizione resta **senza dati**, senza avviso. |

```json title="qualis.config.json"
{
  "qualityGate": {
    "onNoData": "fail",
    "conditions": [
      { "metric": "coverage", "scope": "new", "operator": "lt", "threshold": 80 },
      { "metric": "testFailures", "operator": "gt", "threshold": 0, "onNoData": "ignore" }
    ]
  }
}
```

`qualis analyze --strict` applica `"fail"` a ogni condizione priva di un proprio `onNoData`, senza cambiare la configurazione. Nella CI (la variabile `CI` impostata, come su GitHub Actions, GitLab e la maggior parte dei servizi, oppure Azure Pipelines, Jenkins, TeamCity, Buildkite) è il comportamento predefinito quando la configurazione non imposta `qualityGate.onNoData`: nessuno legge gli avvisi di una pipeline superata. Fanno eccezione i risultati dei test e la copertura mancanti: anche nella CI danno solo un avviso, perché un progetto può non avere test. Con `--strict` o `"onNoData": "fail"` fanno fallire il gate. `--no-strict` vi mantiene `"warn"`.

`--quiet` non nasconde ciò che non è stato misurato: stampa comunque le condizioni senza dati, gli errori di analisi (file non analizzati) e gli avvisi di sicurezza su stderr.

Alcune condizioni non si applicano a un'analisi, e non falliscono mai per mancanza di dati: le condizioni sul codice nuovo sul ramo di riferimento stesso (non c'è codice nuovo da giudicare) o con il rilevamento del codice nuovo disattivato, e copertura o duplicazione del codice nuovo quando la modifica non aggiunge linee di codice.

Un report di copertura o di test indicato sulla riga di comando (`--coverage`, `--tests`) che non corrisponde ad alcun file ferma l'analisi con codice di uscita 2: la pipeline ha chiesto proprio quel file. Un modello della configurazione (`coverage.reports`, `tests.reports`) che non corrisponde ad alcun file dà invece assenza di dati, perché la stessa configurazione serve anche le esecuzioni senza test (il computer di uno sviluppatore): il gate non è superato solo con `--strict` o `"onNoData": "fail"`, anche nella CI.

## Gate personalizzato

```json title="qualis.config.json"
{
  "qualityGate": {
    "name": "Release",
    "conditions": [
      { "metric": "securityRating", "scope": "overall", "operator": "gt", "threshold": "A" },
      { "metric": "securityHotspots", "scope": "new", "operator": "gt", "threshold": 0 },
      { "metric": "coverage", "scope": "new", "operator": "lt", "threshold": 90 },
      { "metric": "testFailures", "operator": "gt", "threshold": 0 }
    ]
  }
}
```

- `operator` è `gt` (non superata quando il valore è maggiore, o la valutazione peggiore) oppure `lt` (non superata quando il valore è inferiore).
- `threshold` è un numero, oppure la lettera di una valutazione per le metriche che sono valutazioni.
- `scope` è `overall` (predefinito) oppure `new`.

## Metriche

| Metrica | Complessivo | Codice nuovo |
|---|---|---|
| `reliabilityRating`, `securityRating`, `maintainabilityRating` | sì | sì |
| `issues`, `blockerIssues`, `criticalIssues`, `majorIssues` | sì | sì |
| `bugs`, `vulnerabilities`, `securityHotspots`, `codeSmells` | sì | sì |
| `technicalDebtMinutes`, `debtRatio` | sì | sì |
| `coverage`, `lineCoverage`, `branchCoverage` | sì | sì |
| `duplicatedLinesDensity` | sì | sì |
| `testFailures` (falliti + errori), `testSuccessDensity` | sì | no |
| `failedFiles`: file che un plugin non è riuscito ad analizzare, assenti da ogni altra misura | sì | no |
| `uncheckedDependencies`: versioni di pacchetti che nessuna fonte di avvisi ha potuto controllare (senza dati quando il controllo è disattivato) | sì | no |

Una condizione incoerente (una lettera per una metrica numerica, una metrica dei test sul codice nuovo) ferma l'analisi con codice di uscita 2.
