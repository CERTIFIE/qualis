---
title: Aggiungere plugin
description: I plugin inclusi nel comando qualis, le loro opzioni, e come installare e attivare altri plugin.
source: 3fa01ea7ce503393
---
I plugin insegnano a Qualis un linguaggio, o vi aggiungono regole. La CLI ne include sei, installati e attivi in modo predefinito: se il tuo codice è TypeScript, JavaScript, C# o Ruby, non c'è nulla da fare.

## Plugin inclusi

| Plugin | Tipo | Analizza |
|---|---|---|
| `@qualis/plugin-typescript` | linguaggio | TypeScript e JavaScript (`.ts .tsx .mts .cts .js .jsx .mjs .cjs`), con le informazioni sui tipi |
| `@qualis/plugin-csharp` | linguaggio | C# (`.cs`) e il markup delle pagine Razor (`.cshtml .razor`), con tree-sitter: .NET non serve |
| `@qualis/plugin-ruby` | linguaggio | Ruby (`.rb .rake .gemspec .ru`) e template ERB (`.erb`), con tree-sitter: Ruby non serve. Le sue regole per Ruby on Rails si applicano dove il progetto usa Rails |
| `@qualis/plugin-eslint` | pacchetto di regole | Aggiunge a TypeScript e JavaScript le regole consigliate di ESLint e typescript-eslint, altre loro regole su errori e leggibilità, e quelle di React sugli hook |
| `@qualis/plugin-roslyn` | pacchetto di regole | Aggiunge al C# le regole di analisi del codice Microsoft .NET (CA); richiede .NET SDK 10 |
| `@qualis/plugin-rubocop` | pacchetto di regole | Aggiunge a Ruby i controlli di RuboCop su errori, sicurezza, Ruby on Rails e prestazioni; richiede [RuboCop](#the-tools-for-ruby) |
| `@qualis/plugin-brakeman` | pacchetto di regole | Aggiunge alle applicazioni Ruby on Rails i controlli di sicurezza di Brakeman; **non attivo in modo predefinito**, richiede [Brakeman](#the-tools-for-ruby) |

Un plugin di **linguaggio** possiede i file con le sue estensioni e li misura; un **pacchetto di regole** aggiunge le regole di un analizzatore esistente ai file di un plugin di linguaggio. Le regole di ogni plugin sono in [Regole](rules/index.html). Per scriverne uno tuo, segui [Scrivere un plugin](plugins.html) e i suoi tutorial.

## Aggiungere un plugin

**Passo 1.** Installa il plugin nel repository, se è un pacchetto npm:

```bash
npm install --save-dev qualis-plugin-yaml   # example name of a plugin published on npm
```

Un plugin può anche essere un qualsiasi programma su disco, scritto in qualsiasi linguaggio: in quel caso non c'è nulla da installare con npm.

**Passo 2.** Elencalo in `qualis.config.json`. L'elenco `plugins` **sostituisce** quello predefinito, quindi elenca anche i plugin inclusi che vuoi tenere:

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

Ogni voce è il nome di un pacchetto, un pacchetto con opzioni (`{ "module": "…", "options": { … } }`), o un comando che avvia un plugin eseguito come programma separato (`{ "command": "…", "args": [ … ], "options": { … } }`). I nomi dei pacchetti si risolvono dall'installazione della CLI, che contiene i plugin inclusi. I moduli indicati con un percorso, i comandi e i pacchetti installati solo nel repository sono codice del progetto: si caricano solo quando il progetto è attendibile (`qualis analyze --trust`, `QUALIS_TRUST=1`, o un sì quando Qualis lo chiede nel terminale), e allora si cerca prima nei `node_modules` del progetto. Vedi [Modello di sicurezza](security.html).

**Passo 3.** Verifica il risultato:

```bash
qualis rules
```

Elenca le regole dei plugin configurati e dice se ciascuna è attiva. Poi esegui `qualis analyze` come al solito.

## Opzioni dei plugin

| Plugin | Opzioni |
|---|---|
| `@qualis/plugin-typescript` | `tsconfig`: percorso della configurazione TypeScript (predefinito `tsconfig.json`). `typeCheck`: `false` disattiva le regole che usano i tipi. |
| `@qualis/plugin-ruby` | `rails`: `true` o `false` attiva o disattiva le regole per Ruby on Rails in ogni file. In modo predefinito si applicano quando un `Gemfile`, `Gemfile.lock`, `gems.rb`, `gems.locked` o `*.gemspec` nella cartella del file, o in una superiore, nomina `rails` o `railties`, e quando il progetto non ha nessuno di questi file. |
| `@qualis/plugin-eslint` | `typeChecked`: esegue le regole di typescript-eslint che usano i tipi (predefinito: quando `tsconfig.json` esiste nella radice del progetto). `dependencyCheck`: `false` disattiva il controllo delle dipendenze mancanti (vedi sotto). |
| `@qualis/plugin-roslyn` | `solution` o `projects`: che cosa caricare (predefinito: il file `.slnx`/`.sln` nella radice, altrimenti ogni `.csproj`). `restore`: `false` salta il `dotnet restore` automatico dei progetti mai ripristinati (un ripristino si ferma dopo 10 minuti). `timeoutMinutes`: quanto può durare l'intera analisi (predefinito 30); ciò che si carica deve stare dentro la cartella analizzata. |
| `@qualis/plugin-rubocop` | `timeoutMinutes`: quanto può durare RuboCop (predefinito 10). |
| `@qualis/plugin-brakeman` | `confidence`: quanto deve essere sicuro Brakeman, `high`, `medium` (predefinito) o `weak`. `timeoutMinutes`: quanto può durare per ogni applicazione (predefinito 15). |

```json title="qualis.config.json"
{
  "plugins": [
    { "module": "@qualis/plugin-typescript", "options": { "tsconfig": "tsconfig.app.json" } },
    "@qualis/plugin-csharp"
  ]
}
```

## Gli strumenti per Ruby

I pacchetti per Ruby eseguono lo strumento installato sulla macchina, cercato nelle cartelle di `PATH`:

```bash
gem install rubocop rubocop-rails rubocop-performance
gem install brakeman
```

- **RuboCop** 1.72 o successivo. Se manca, o se manca una delle sue estensioni, un avviso lo dice e le altre regole vengono eseguite. I controlli sullo stile del codice sono esclusi. Quelli che trovano lo stesso problema di una regola di `@qualis/plugin-ruby` partono disattivati; attivarne uno sostituisce quella regola.
- **Brakeman** segue i dati di una richiesta attraverso l'applicazione, dal controller alla query o alla pagina. È [gratuito per uso non commerciale](https://github.com/presidentbeef/brakeman) e non fa parte di Qualis: controlla che la sua licenza vada bene per te, installalo e aggiungi il plugin all'elenco.

```json title="qualis.config.json"
{
  "plugins": [
    "@qualis/plugin-ruby",
    "@qualis/plugin-rubocop",
    { "module": "@qualis/plugin-brakeman", "options": { "confidence": "high" } }
  ]
}
```

Nessuno dei due legge la propria configurazione dal progetto analizzato, perché `.rubocop.yml` e `config/brakeman.yml` possono indicare codice da caricare: attiva e disattiva le regole in `qualis.config.json`. I commenti `# rubocop:disable` e gli avvisi accettati in `config/brakeman.ignore` valgono. Per usare la configurazione del progetto, esegui tu lo strumento e [importa il suo report](external-issues.html).

## Installare prima le dipendenze

Le regole che usano i tipi hanno bisogno dei tipi dei pacchetti importati dal codice. Analizza un progetto JavaScript o TypeScript **dopo** averne installato le dipendenze (`npm ci`, `pnpm install`): senza, ogni valore importato ha tipo `any`, e regole come `ts-no-unsafe-call` o `ts-no-unsafe-member-access` segnalerebbero codice corretto a migliaia.

Il plugin ESLint lo controlla prima dell'analisi. Quando mancano pacchetti importati o i tipi di cui il codice ha bisogno (`@types/node` per il codice Node.js, i `types` di `tsconfig.json`), scrive un solo avviso che li nomina e salta le regole che segnalano valori di tipo `any` (`ts-no-unsafe-*`, `ts-no-redundant-type-constituents`, `ts-restrict-template-expressions` e poche altre). Le altre regole vengono eseguite come al solito. Installa le dipendenze e analizza di nuovo per riavere quelle regole. Gli alias non sono presi per pacchetti: ogni file è valutato con il `tsconfig.json` più vicino che lo contiene, con ciò che questo `extends` e `references`.

## Risultati di altri strumenti

Per importare i risultati di linter che usi già (SARIF o JSON di ESLint) non serve un plugin: vedi [Segnalazioni esterne](external-issues.html). Per scrivere un plugin tuo, vedi [Scrivere un plugin](plugins.html).
