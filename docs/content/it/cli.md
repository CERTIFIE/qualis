---
title: Riga di comando
description: Comandi e opzioni della CLI qualis.
source: 8c6f00d8a4f47b4e
---
Esegui `qualis --help` per un riepilogo dei comandi e `qualis --version` per la versione installata. [Analizzare un repository](usage.html) mostra i comandi all'opera su un progetto.

## qualis analyze

```bash
qualis analyze [dir] [options]
```

Analizza il progetto in `dir` (predefinita: la cartella corrente), scrive i report e valuta il quality gate.

I risultati vanno sempre nella cartella `.qualis/` del progetto (o in `--output`): `report.json` è l'ultima analisi e `history/` conserva una copia con data e ora di ogni analisi recente, compresa l'ultima. È la cartella che [Qualis UI](web-ui.html) importa. Tieni `.qualis/` nel `.gitignore` del progetto: lo aggiunge `qualis init`.

Quando dall'ultima analisi non è cambiato nulla, `analyze` non la ripete: lo dice, mostra di nuovo quel risultato ed esce con il suo codice, senza eseguire i test. Se l'ultima analisi non ha superato il quality gate, non lo supera nemmeno ora. Non è cambiato nulla quando sono uguali: i file del repository (della cartella, fuori da git), il commit e il riferimento del codice nuovo, la configurazione e le opzioni, i report di copertura, dei test e dei linter, i pacchetti installati, Qualis e i suoi plugin. L'analisi si fa comunque quando:

- la chiede `--force`, per esempio perché i test dipendono da qualcosa fuori dal repository;
- gira nella CI;
- l'ultima ha avuto errori, come un comando dei test fallito o una banca dati delle vulnerabilità che non ha risposto;
- le dipendenze sono state controllate più di [`dependencies.cacheHours`](dependencies.html) ore fa;
- il report è stato modificato o viene da un altro computer: Qualis ricorda le proprie analisi in `~/.config/qualis/analyses/`, fuori dal repository.

Quando `dir` contiene più progetti (workspace, più `.csproj`) e la configurazione non dice come analizzarla, `analyze` lo chiede in un terminale ed esce con 2 nella CI: vedi [Più progetti in una cartella](several-projects.html). Analizzata come soluzione, ogni progetto riceve il proprio `.qualis/` e la radice riceve `.qualis/solution.json`.

| Opzione | Significato |
|---|---|
| `--as project\|solution` | Un solo report per tutta la cartella, o un report per progetto. Sostituisce `layout`/`solution` della configurazione per questa esecuzione. |
| `--projects <globs>` | I progetti della soluzione, cartelle o glob separati da virgole (`packages/*,!packages/docs`). Implica `--as solution`. |
| `-c, --config <file>` | File di configurazione (predefinito: `qualis.config.json` in `dir`). |
| `-o, --output <dir>` | Cartella di output (predefinita: `output.dir`, `.qualis`). |
| `-f, --format <list>` | Formati separati da virgole: `json`, `sarif`. |
| `--new-code <ref>` | Riferimento git con cui si confronta il codice nuovo. |
| `--no-new-code` | Disattiva il rilevamento del codice nuovo. |
| `--coverage <glob>` | Report di copertura (LCOV, Cobertura, OpenCover, JaCoCo, Clover o profilo di copertura Go). Ripetibile. |
| `--tests <glob>` | Report dei test (JUnit XML o TRX). Ripetibile. |
| `--trust` | Considera attendibile il progetto analizzato: esegue i comandi `tests.run` della sua configurazione, carica i plugin che fornisce (per percorso, per comando o installati nel progetto) e legge la sua configurazione eseguibile dei linter. Anche `QUALIS_TRUST=1`. Senza questa opzione, in un terminale Qualis prima chiede e ricorda la risposta; altrove salta quei comandi, rifiuta quei plugin e disattiva le regole che deciderebbe il linter. Vedi [Modello di sicurezza](security.html). |
| `--run-tests <command>` | Comando eseguito nella shell di sistema prima dell'analisi, di solito per produrre i report di test e copertura. Sostituisce `tests.run` della configurazione. Ripetibile. |
| `--no-run-tests` | Non esegue i comandi `tests.run`. |
| `--external <glob>` | Report di un altro linter o analizzatore da importare (SARIF 2.1.0 o ESLint JSON). Ripetibile. |
| `--include-sources` | Incorpora il contenuto dei file nel report (serve solo ai visualizzatori senza accesso alla cartella del progetto). |
| `--no-dependencies` | Non controlla se le dipendenze hanno vulnerabilità note. |
| `--offline` | Controlla le dipendenze solo con la cache degli avvisi, senza richieste di rete. |
| `--force` | Ripete l'analisi anche se dall'ultima non è cambiato nulla. |
| `--history <n>` | Analisi conservate in `<output>/history`, compresa l'ultima (predefinito: `output.history`, 20); `0` disattiva la cronologia. |
| `--issues` | Stampa ogni segnalazione, una per riga, prima del riepilogo. |
| `--no-fail` | Esce con 0 anche quando il gate non è superato. |
| `--strict` | Le condizioni del quality gate senza dati lo fanno fallire (`qualityGate.onNoData: "fail"` per ogni condizione senza una propria impostazione). Usalo nella CI. |
| `--strict-plugins` | Valida con lo schema i risultati dei plugin nel processo (quelli dei plugin in un processo separato sono sempre validati). |
| `-q, --quiet` | Stampa solo gli errori. |
| `-v, --verbose` | Stampa i log e gli avvisi dei plugin. |

Esempi:

```bash
qualis analyze                                   # the current folder
qualis analyze ~/projects/my-app --issues        # another folder, every issue printed
qualis analyze --format json,sarif               # also write .qualis/report.sarif
qualis analyze --coverage "**/coverage.opencover.xml" --tests "**/*.trx"
qualis analyze --run-tests "npm test" --tests reports/junit.xml   # run the tests first
qualis analyze --new-code origin/main            # new code since the merge base with origin/main
qualis analyze --no-fail --quiet                 # write the report, never fail the build
qualis analyze --as solution                     # a monorepo: one report per project
qualis analyze --projects "packages/*"           # only the packages, as a solution
```

## qualis rules

```bash
qualis rules [dir] [--json] [--config <file>]
```

Elenca le regole dei plugin configurati con tipo, gravità effettiva e se sono attive. `--json` stampa le definizioni complete, riferimenti compresi.

## qualis init

```bash
qualis init [dir] [--as project|solution] [--projects <globs>]
```

Scrive un `qualis.config.json` con il quality gate predefinito e le posizioni comuni dei report. Non sovrascrive un file esistente. Quando la cartella contiene più progetti pone la [domanda progetto/soluzione](several-projects.html#the-question) in un terminale e scrive la risposta; `--as` e `--projects` rispondono dalla riga di comando.

In un repository git aggiunge anche `.qualis/` al `.gitignore` della cartella, e crea il file se manca. Non tocca il file quando un `.gitignore` del repository ignora già la cartella, o quando il file ha una tua riga che la riguarda, come `.qualis/history/` o `!.qualis/`. `qualis analyze` fa lo stesso quando crea `qualis.config.json` per salvare la risposta su [più progetti](several-projects.html).

## qualis validate

```bash
qualis validate                       # the report of the current folder
qualis validate path/to/project       # the report of another folder
qualis validate .qualis/report.json   # a report file
```

Controlla un report con lo schema pubblicato, e i suoi dati con l'[impronta](report-format.html#fingerprint) che contiene. Utile quando scrivi i tuoi strumenti sopra il report, e per verificare i dati consegnati con un documento di [prove di compliance](compliance-evidence.html). Termina con `2` quando il report non è valido o è stato modificato dopo l'analisi.

`--fingerprint <sha256>` confronta i dati anche con un'impronta che hai da un'altra fonte, come quella stampata sul documento: chi modifica un report può ricalcolarne l'impronta, quindi solo questo confronto prova che i dati sono quelli del documento.

L'argomento è facoltativo e può essere un file di report o una cartella (predefinita: quella corrente). In una cartella Qualis usa `report.json` se c'è, altrimenti il `report.json` nella cartella di output: `output.dir` del `qualis.config.json` della cartella (o del file indicato con `--config`), poi `.qualis`. Quando non trova alcun report, il comando dice dove ha cercato ed esce con `2`.

Nella radice di una [soluzione](several-projects.html) (una cartella con `.qualis/solution.json` e nessun report proprio, o configurata come soluzione), `validate` controlla `solution.json` e l'ultimo report di ogni progetto, e termina con `2` quando uno manca o non è valido.

## qualis evidence

```bash
qualis evidence                       # from the report of the current folder
qualis evidence path/to/project       # from the report of another folder
```

Scrive un documento per un cliente o un auditor a partire dall'ultima analisi, in HTML e PDF, con l'impronta dei suoi dati. Vedi [Prove di compliance](compliance-evidence.html). Trova il report come `qualis validate`; nella radice di una [soluzione](several-projects.html) scrive un documento per progetto.

| Opzione | |
|---|---|
| `-c, --config <file>` | File di configurazione che dice dove si trova il report. |
| `-o, --output <dir>` | Cartella in cui scrivere (predefinita: `evidence/<start of the fingerprint>/` accanto al report). Non per una soluzione. |
| `-f, --format <list>` | `html`, `pdf` o entrambi (predefinito: `html,pdf`). |
| `--template <file>` | Il tuo template HTML. |
| `--issues` | Aggiunge l'elenco di tutte le segnalazioni. |
| `--estimate` | Aggiunge il [costo stimato di ricostruzione](compliance-evidence.html#estimated-rebuilding-cost). |
| `--day-rate <usd>` | Tariffa giornaliera della stima, in dollari (predefinita: `500`). Implica `--estimate`. |

Termina con `0` quando i documenti sono scritti, qualunque sia l'esito del quality gate, e con `2` quando uno non si può scrivere: nessun report, un report modificato dopo l'analisi o scritto da una versione senza impronte, nessun browser per il PDF.

## qualis result

```bash
qualis result                 # the latest analysis of the current folder
qualis result path/to/project
qualis result --json
```

Mostra il risultato dell'ultima analisi senza rieseguirla: il quality gate con le sue condizioni e lo stesso riepilogo di `qualis analyze`. Trova il report come `qualis validate`. Nella radice di una [soluzione](several-projects.html) mostra il riepilogo della soluzione dall'ultimo report di ogni progetto (con `--json`, una voce per progetto); termina con `1` quando il gate di un progetto non è superato e con `2` quando un progetto non ha report.

| Opzione | Effetto |
|---|---|
| `-c, --config <file>` | File di configurazione usato per trovare `output.dir`. |
| `--issues` | Mostra tutte le segnalazioni. |
| `--json` | Mostra progetto, analisi, quality gate, misure e variabili d'ambiente in JSON. |
| `--no-fail` | Termina con `0` anche quando il quality gate non è superato. |

Termina con `1` quando il quality gate dell'analisi non è superato, così un passo della CI può controllare un report scritto da un passo precedente.

## qualis ui

```bash
qualis ui [dir...] [options]
```

Avvia [Qualis UI](ui-install.html#with-npm) sui progetti di queste cartelle (predefinita: la cartella corrente); la UI le legge soltanto. Esegue `qualis-ui start` del pacchetto `{{npm-scope}}/qualis-ui`, che si installa a parte: `npm install --global {{npm-scope}}/qualis-ui`. Le opzioni sono quelle di `qualis-ui start`.

## qualis trust

```bash
qualis trust list
qualis trust revoke [dir]
```

`list` mostra le risposte alla domanda sull'attendibilità ricordate per te, con data e cartella; `revoke` dimentica la risposta per una cartella (predefinita: quella corrente), così la prossima analisi chiede di nuovo. Vedi [Modello di sicurezza](security.html#code-from-the-analysed-project-runs-only-when-you-trust-it).

## qualis plugin check

```bash
qualis plugin check <module>
qualis plugin check --command <program> [args...]
```

Per chi scrive plugin: carica il plugin, un modulo indicato con il percorso o il nome del pacchetto oppure un programma con i suoi argomenti, esegue gli esempi di ogni regola e controlla ogni risultato rispetto al contratto (vedi [Il controllo del contratto](language-plugins.html#3-the-contract-check)). Termina con `0` quando il plugin rispetta il contratto, `1` quando non lo rispetta, `2` per argomenti errati. Il plugin viene eseguito: controlla solo codice tuo.

## Codici di uscita

`0` il gate è superato (o `--no-fail`), `1` il gate non è superato, `2` si è verificato un errore. Per una soluzione: `1` quando il gate di un progetto non è superato, `2` quando un progetto non ha potuto essere analizzato, o quando la cartella contiene più progetti e nulla dice come analizzarla.
