---
title: Copertura e test
description: Importa la copertura del codice (LCOV, Cobertura, OpenCover, JaCoCo, Clover, Go) e i risultati dei test (JUnit XML, TRX).
source: fc96eb2e6a6ed3fb
---
Qualis legge i report prodotti dal tuo strumento di test. Configurali con `coverage.reports` e `tests.reports` (modelli glob) oppure con `--coverage` e `--tests`. Qualis può anche eseguire i test da sé prima dell'analisi, con i comandi elencati in [`tests.run`](#run-the-tests-before-the-analysis).

## Eseguire i test prima dell'analisi

`tests.run` contiene una riga di comando, o un elenco di righe, che `qualis analyze` esegue prima di leggere qualsiasi report. I comandi non dipendono dallo strumento: Qualis passa ciascuno alla shell di sistema (`/bin/sh` su Linux e macOS, `cmd.exe` su Windows), esattamente come lo scriveresti in un terminale, quindi qualsiasi strumento di test funziona ed è disponibile la sintassi della shell (`&&`, pipe, redirezioni, variabili).

```json title="qualis.config.json"
{
  "tests": {
    "run": [
      "dotnet test --logger trx --collect \"XPlat Code Coverage\"",
      "npm test -- --coverage"
    ],
    "reports": ["**/*.trx", "reports/junit.xml"]
  },
  "coverage": { "reports": ["**/coverage.cobertura.xml", "coverage/lcov.info"] }
}
```

- I comandi sono eseguiti nella radice del progetto (la cartella analizzata), uno dopo l'altro, nell'ordine dell'elenco. Per fermarsi al primo errore, scrivili come un solo comando unito con `&&`.
- Il loro output appare nel terminale man mano che viene scritto (su stderr, così stdout contiene solo il riepilogo), ciascuno preceduto da `$ <command>`. `--quiet` lo nasconde.
- Un comando che fallisce, di solito perché alcuni test sono falliti, **non** ferma l'analisi: Qualis registra un avviso in `diagnostics` nel report, con il codice di uscita e le ultime righe di output, esegue i comandi successivi e poi legge i report che hanno scritto. I test falliti sono contati dai report e fanno fallire il quality gate predefinito (`testFailures`), quindi la build si interrompe comunque per il motivo giusto e il report mostra quali test sono falliti. Un programma che non si trova fallisce allo stesso modo (codice di uscita 127 con `/bin/sh`).
- Eseguire prima i test aggiorna anche ciò che l'analisi legge oltre ai report di test e copertura: per esempio `dotnet test` compila i progetti e riscrive i loro [log degli errori di compilazione](external-issues.html#net-build-error-logs).
- Dopo i comandi, Qualis avvisa per ogni report di test o copertura trovato dalla configurazione che è più vecchio dell'esecuzione: i comandi non l'hanno riscritto, quindi potrebbe appartenere a un'esecuzione precedente.

I comandi provengono dal repository, quindi sono eseguiti solo quando il progetto è attendibile: `qualis analyze --trust`, `QUALIS_TRUST=1`, oppure un sì quando Qualis lo chiede in un terminale. Altrimenti sono saltati con un avviso (vedi [Modello di sicurezza](security.html)).

`qualis analyze --no-run-tests` salta i comandi, per esempio in una pipeline in cui un passaggio precedente ha già eseguito i test; `--run-tests <command>` (ripetibile) sostituisce l'elenco per una sola esecuzione.

## Quando non ci sono dati

Qualis esegue i test solo se lo dice `tests.run` e il progetto è attendibile: senza un report, le misure di test e copertura sono vuote. Il report ne spiega allora il motivo in `analysis.missingData.tests` e `analysis.missingData.coverage`, e lo mostrano il riepilogo di `qualis analyze` e le schede Test e Copertura della UI:

| Motivo | Significato |
|---|---|
| `not-configured` | Nessun modello di report è impostato (`tests.reports`, `coverage.reports`). |
| `no-match` | Nessun file corrisponde ai modelli: di solito i test non sono stati eseguiti, o lo sono stati senza report. |
| `not-trusted` | `tests.run` è stato saltato perché il progetto non è attendibile. |
| `command-failed` | `tests.run` è stato eseguito ma non ha scritto alcun report che corrisponda ai modelli. |
| `unmatched-files` | I report di copertura non nominano alcun file analizzato. |
| `no-test-code` | Il progetto non ha codice di test (`tests.sources`) né report. |

Ogni voce ha un `message` e un `fix`. Quando il progetto usa Vitest, Jest, Mocha, lo strumento di test di Node o un progetto di test .NET, `runner` contiene il comando che esegue i test e scrive un report che Qualis legge, per esempio `npx vitest run --reporter=default --reporter=junit --outputFile.junit=junit.xml` (aggiungi `--coverage --coverage.reporter=lcov` per la copertura) o `dotnet test --logger trx --results-directory TestResults`. Per trovarlo Qualis legge solo `package.json` e i file di progetto: non esegue nulla.

In una soluzione ogni progetto è analizzato nella propria cartella, quindi ognuno ha bisogno dei propri report: esegui i test di ciascun progetto (o metti `tests.run` nel `qualis.config.json` del progetto), e usa modelli come `**/junit.xml` che trovano i file dentro la cartella del progetto.

## Copertura

| Formato | Prodotto da |
|---|---|
| LCOV (`lcov.info`) | Vitest, Jest, c8, nyc, Istanbul, SimpleCov (simplecov-lcov), molti altri |
| Cobertura XML | coverlet / `dotnet test --collect "XPlat Code Coverage"`, coverage.py di Python, molti altri |
| OpenCover XML | coverlet con `Format=opencover`, OpenCover, AltCover |
| JaCoCo XML (`jacoco.xml`) | JaCoCo con Maven (`jacoco:report`) o Gradle (`jacocoTestReport`, XML abilitato), Kotlin e altri linguaggi JVM |
| Clover XML (`clover.xml`) | PHPUnit (`--coverage-clover`), OpenClover, Istanbul / Jest (reporter `clover`) |
| Profilo di copertura Go | `go test -coverprofile=coverage.out ./...` |

Il formato si riconosce dal contenuto. I percorsi nel report sono associati ai file analizzati rispetto alla radice del progetto, alla cartella del report o alle radici `<source>` di un file Cobertura; i report prodotti in un'altra cartella o in un container sono associati tramite un suffisso di percorso univoco. I file del report che non trovano corrispondenza sono contati in un avviso.

- **JaCoCo** indica i file per package e file sorgente (`com/example/Cart.java`), senza la cartella dei sorgenti: Qualis li associa all'unico file analizzato il cui percorso finisce così (per esempio `src/main/java/com/example/Cart.java`).
- I profili **Go** indicano i file per percorso di importazione (`example.com/shop/internal/cart/cart.go`): Qualis legge la riga `module` dei file `go.mod` che si trovano sopra i file `.go` analizzati e riporta il percorso nella cartella di quel modulo, quindi funzionano anche i repository con più moduli. Senza un `go.mod` corrispondente il percorso è associato per suffisso. I file fuori da un modulo (`_/abs/path/file.go`) sono letti come percorsi assoluti.
- I file **Clover** sono associati tramite l'attributo `path` (assoluto nella maggior parte dei report).

La copertura conta solo per i file analizzati, quindi quella di Java, Kotlin, PHP o Go richiede un [plugin](plugins.html) per quel linguaggio.

| Misura | Definizione |
|---|---|
| Linee da coprire | Linee che il report elenca come eseguibili (record `DA` di LCOV, linee di Cobertura, sequence point di OpenCover, linee con istruzioni di JaCoCo, linee `stmt` di Clover, linee dei blocchi Go con istruzioni). Una linea che ha solo record di ramo conta le sue condizioni, non sé stessa: la copertura V8 di Vitest scrive record di questo tipo sulle linee JSX. |
| Copertura delle linee | Linee coperte ÷ linee da coprire × 100. |
| Copertura dei rami | Condizioni coperte ÷ condizioni da coprire × 100 (dai record `BRDA` di LCOV, da `condition-coverage` di Cobertura, dai branch point di OpenCover, dai contatori `mb`/`cb` di JaCoCo o dalle linee `cond` di Clover). I profili Go non hanno dati sui rami. |
| Copertura | (linee coperte + condizioni coperte) ÷ (linee da coprire + condizioni da coprire) × 100. |

### File assenti dai report

Gli strumenti di test di solito riportano solo i file caricati dai test: una pagina o un modulo che nessun test importa non compare affatto, e ignorarlo gonfierebbe la copertura. Per impostazione predefinita (`coverage.missingFiles: "uncovered"`) Qualis conta quindi come **non coperto** ogni file sorgente analizzato che nessun report nomina. Le sue linee da coprire sono quelle che uno strumento di copertura strumenterebbe, quando il plugin di linguaggio le fornisce (`executableLines`), altrimenti le sue linee di codice. Vale solo per i linguaggi presenti in almeno un report: un progetto con copertura TypeScript e senza copertura .NET non è penalizzato per i suoi file C#. Nel report questi file hanno `coverage.notInReports: true`.

> [!NOTE]
> Le linee da coprire di un file assente sono una stima. Il plugin C# conta le istruzioni, le parentesi graffe dei corpi dei metodi, i corpi di espressione e gli inizializzatori, come coverlet; su un progetto reale il risultato era entro il 6% delle linee strumentate da coverlet, e le interfacce non contano alcuna linea. Il plugin TypeScript conta la prima linea di ogni istruzione, come Istanbul e Vitest; Node.js e c8 riportano ogni linea, quindi accanto ai loro report un file assente pesa meno di uno presente. Il plugin Ruby segna le linee che segnerebbe il modulo `Coverage` di Ruby. Per valori esatti configura il tuo strumento di test in modo che riporti tutti i file sorgente (per esempio `coverage.include` di Vitest, `--all` di c8), oppure imposta `coverage.missingFiles` a `"ignore"` per escludere questi file.

Dal codice di test ([`tests.sources`](configuration.html#test-code)) non ci si aspetta mai copertura: è escluso dai report e dai file assenti. Altri file si escludono con `coverage.exclude`; l'elenco predefinito contiene `**/*.d.ts`, `**/*.config.{js,cjs,mjs,ts,cts,mts}`, `**/*.{gemspec,rake,ru}`, `**/config/{application,boot,environment,importmap,puma,routes}.rb`, `**/config/{environments,initializers}/**/*.rb` e `**/db/{migrate/**/*,seeds}.rb`. Impostare `coverage.exclude` sostituisce questo elenco.

I report OpenCover contano i *sequence point* (istruzioni) invece delle linee: Qualis assegna a ogni linea attraversata da un sequence point il suo numero di visite, e conta ogni branch point come una condizione della sua linea. I file generati (per esempio l'output in `obj/` dei generatori di codice) non fanno parte dell'analisi, quindi sono esclusi dai totali; per questo la copertura può differire leggermente dal riepilogo scritto nel file OpenCover.

JaCoCo misura le istruzioni bytecode: una linea è coperta quando almeno una delle sue istruzioni è stata eseguita (`ci` > 0), e ciascuno dei suoi rami (`mb` + `cb`) è una condizione.

Un profilo Go è un elenco di blocchi con un numero di istruzioni e un numero di esecuzioni: ogni linea attraversata da un blocco ne riceve il conteggio, quindi una linea è coperta quando un qualsiasi blocco su di essa è stato eseguito. I blocchi senza istruzioni sono saltati. I profili uniti da più esecuzioni possono ripetere i blocchi; i loro conteggi si sommano.

I report Clover variano secondo lo strumento. OpenClover scrive una linea `cond` per ramo con quante volte è stato vero e falso: Qualis conta due condizioni, ciascuna coperta quando il suo conteggio è maggiore di zero. Istanbul (il `clover.xml` predefinito di Jest) scrive su una linea `cond` i rami coperti (`truecount`) e non coperti (`falsecount`) della linea, e Qualis li conta come tali; i due si distinguono perché Istanbul scrive anche il `count` della linea. Le linee `method` indicano dichiarazioni e non sono linee da coprire, come in LCOV. Jest scrive per impostazione predefinita sia `clover.xml` sia `lcov.info`: importane uno solo.

Il report conserva, per ogni file, le linee coperte, non coperte e parzialmente coperte, così i visualizzatori possono colorare il sorgente.

## Test

| Formato | Prodotto da |
|---|---|
| JUnit XML | Vitest, Jest (jest-junit), Node.js (`--test-reporter=junit`), pytest, Maven Surefire, molti altri |
| TRX | `dotnet test --logger trx` |

Lo strumento di test di Node scrive i test di primo livello direttamente sotto `<testsuites>`, senza un `<testsuite>`: Qualis li raggruppa in una suite per file di test (l'attributo `file`, relativo al progetto).

Il report contiene le suite e ogni caso di test con il suo stato (`passed`, `failed`, `error`, `skipped`), la durata e il messaggio di errore, oltre ai totali e alla densità di successo: test superati ÷ test eseguiti × 100.
