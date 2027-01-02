---
title: Più progetti in una cartella
description: Monorepo, workspace e soluzioni .NET: analizza una cartella come un solo progetto o come una soluzione con un report per progetto.
source: be722da6a807164b
---
La cartella in cui si esegue `qualis analyze` è il progetto, e il suo `.qualis/` contiene l'analisi di tutto ciò che vi si trova. Quando quella cartella contiene chiaramente più progetti, come un monorepo con workspace o una soluzione .NET con più `.csproj`, Qualis non decide da solo se è un progetto o una soluzione: lo chiede una volta e salva la risposta in `qualis.config.json`, così la domanda non si ripresenta e la CI fa lo stesso del computer dello sviluppatore.

## Come Qualis trova i progetti

Prima di eseguire qualsiasi plugin, Qualis guarda i manifesti sotto la cartella, fino a 4 livelli. I file ignorati da git, le cartelle nascoste e `node_modules`, `bin`, `obj`, `dist`, `build`, `out`, `coverage`, `target` e `vendor` sono saltati. Una sottocartella è un progetto quando ha:

| Indicatore | Note |
|---|---|
| Una dichiarazione di workspace nella radice: `pnpm-workspace.yaml`, oppure `workspaces` nel `package.json` della radice (npm, Yarn, Bun) | I progetti JavaScript sono esattamente i pacchetti del workspace. |
| Un `package.json` con un `name` | Senza dichiarazioni di workspace. I manifesti nelle cartelle `test`, `tests`, `__tests__` e `fixtures` sono dati di test, non progetti. |
| A `.csproj` | Ogni `.csproj` è un progetto; un `.sln` o `.slnx` non li raggruppa, dà solo il nome predefinito alla soluzione. I progetti di test (`*.Tests.csproj`, `*.Test.csproj`, `<IsTestProject>true</IsTestProject>`) sono elencati ma non selezionati per impostazione predefinita: i loro report di test e copertura appartengono ai progetti che verificano. |
| Un `qualis.config.json`, o un `.qualis/report.json` | Qualcuno l'ha già configurato o analizzato da solo. |

La radice stessa non è mai fra questi, e un progetto dentro un altro ne fa parte. Qualis chiede quando trova **almeno due progetti** oltre a quelli di test; una cartella con un solo progetto è analizzata come prima.

## La domanda

In un terminale, `qualis analyze` (e `qualis init`) mostrano che cosa hanno trovato e chiedono:

```text
$ qualis analyze
This folder contains 5 projects:
  packages/core               package.json       @gitcat/core
  packages/desktop            package.json       @gitcat/desktop
  packages/mcp-server         package.json       @gitcat/mcp-server
  packages/vscode-extension   package.json       @gitcat/vscode-extension
  packages/website            package.json       @gitcat/website

How should Qualis analyse it?
  1) As one project: one report for the whole folder
  2) As a solution: one report per project, grouped as a solution
  3) As a solution, choosing the projects
Choice [1-3]: 2
Solution name [gitcat]:
Save this in qualis.config.json? [Y/n] y
```

La risposta è salvata nel `qualis.config.json` della radice (creato se non c'è):

```json title="qualis.config.json"
{ "layout": "project" }
```

oppure

```json title="qualis.config.json"
{
  "solution": {
    "name": "gitcat",
    "projects": ["packages/*"]
  }
}
```

`projects` accetta cartelle e glob relativi alla radice (`packages/*`; un `!` iniziale esclude), così i nuovi pacchetti si aggiungono senza modifiche. Quando si scelgono tutti i pacchetti del workspace, Qualis salva i modelli del workspace stesso. Senza `projects`, o con `"layout": "solution"`, i membri sono i progetti che Qualis rileva a ogni esecuzione. Se non salvi, la scelta vale solo per questa esecuzione e la prossima lo chiederà di nuovo.

## Nella CI

Una pipeline non può rispondere. Quando la domanda andrebbe posta e non c'è un terminale (o `CI` è impostata), `qualis analyze` **esce con 2 senza analizzare**:

```text
error: this folder contains 5 projects (packages/core, packages/desktop, …).
Decide how to analyse it, either in qualis.config.json ("layout": "project", or a "solution" section)
or on the command line: qualis analyze --as project | --as solution [--projects <glob,...>]
Run `qualis init` in a terminal to choose interactively.
```

Un valore predefinito silenzioso farebbe produrre alla CI un risultato diverso da quello del computer dello sviluppatore. Metti in un commit la scelta salvata, oppure passala sulla riga di comando: anche `--as project`, `--as solution` e `--projects <glob,...>` (che implica `--as solution`) sostituiscono una scelta salvata per una sola esecuzione.

## Che cosa scrive l'analisi di una soluzione

- Ogni progetto è analizzato come un progetto normale, dalla propria cartella: con il proprio `.qualis/report.json` e `history/`, e la propria chiave e nome (dalla sua configurazione, altrimenti dal nome del pacchetto o del `.csproj`). I glob dei report di copertura e di test sono cercati **nella cartella di ciascun progetto**, quindi `coverage/lcov.info` è la copertura del progetto in cui si trova, e un progetto senza report non ha copertura invece di diluire quella degli altri.
- La radice riceve `.qualis/solution.json`, un piccolo indice ([solution.schema.json](schemas/solution.schema.json)): il nome della soluzione e, per ogni membro, cartella, chiave, nome, ultimo report e [tag](configuration.html#what-a-project-is-made-of), con i tag dell'intera soluzione. Le metriche combinate si calcolano dall'ultimo report di ogni membro.
- Il terminale mostra il riepilogo della soluzione: una riga per progetto con gate, valutazioni, copertura e segnalazioni, la valutazione peggiore di ogni tipo, e la copertura pesata sulle linee da coprire con il numero di progetti che ne hanno una. Il codice di uscita è `1` quando il quality gate di un progetto non è superato, `2` quando un progetto non si è potuto analizzare.
- La [Qualis UI](web-ui.html) importa una cartella con `.qualis/solution.json` come una soluzione con quel nome e quei progetti.

Eseguire `qualis analyze` nella cartella di un membro analizza solo quel progetto, con le stesse impostazioni che ha nella soluzione, e ne aggiorna il report: la soluzione non conserva mai numeri vecchi.

## Configurazione dei progetti

Un progetto di una soluzione usa la configurazione della radice, **modificata** dal proprio `qualis.config.json` quando ne ha uno, come funziona `extends` in ESLint o tsconfig:

- `rules` si uniscono per id di regola: un progetto può disattivare o regolare una regola senza ripetere le altre;
- `qualityGate` è sostituito per intero: un gate è una sola decisione, e unire le condizioni produrrebbe un gate che nessuno ha scritto;
- le altre sezioni (`coverage`, `tests`, `externalIssues`, `duplication`, `newCode`, `ratings`, `output`) si uniscono per chiave; gli array (`exclude`, glob dei report, `plugins`) sono sostituiti, non concatenati, così un progetto può togliere una voce;
- i modelli glob (`include`, `exclude`, glob dei report, sorgenti di test) sono confrontati dentro il progetto, da qualunque file provengano; i percorsi di plugin locali nel file della radice restano relativi alla radice;
- `project`, `layout` e `solution` descrivono la cartella radice e non si ereditano;
- `"extends": false` nel file di un progetto ignora del tutto le impostazioni della radice.
