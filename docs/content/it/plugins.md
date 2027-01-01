---
title: Scrivere un plugin
description: Che cosa serve e i passi per scrivere un plugin di Qualis, come modulo JavaScript o come programma in qualunque linguaggio, e il protocollo completo.
source: 3777be7e2f2324a3
---
Un plugin dichiara i linguaggi e le regole che supporta e, per ogni file, restituisce segnalazioni (e, se è un plugin di linguaggio, misure). Tutto il resto (rilevamento delle duplicazioni, copertura, test, codice nuovo, valutazioni, quality gate, report) lo fa il core, quindi un plugin resta piccolo.

> [!TIP]
> Aggiungi un nuovo linguaggio di programmazione? La [Guida ai plugin di linguaggio](language-plugins.html) è il contratto tecnico completo: ogni messaggio del protocollo, posizioni, soppressioni, la definizione esatta di ogni metrica, gestione degli errori, test, distribuzione e attendibilità.

## Che cosa serve

| Per scriverlo in… | Serve |
|---|---|
| JavaScript o TypeScript | Node.js 20.19 (22.18 per eseguire i sorgenti TypeScript senza compilarli) e il pacchetto `@qualis/plugin-api`, che fornisce `definePlugin` e funzioni di supporto. |
| Qualunque altro linguaggio | Solo un programma che legge e scrive messaggi JSON-RPC 2.0 su stdin/stdout, uno per riga. |

In entrambi i casi ogni regola ha bisogno di almeno un riferimento a una fonte ufficiale, e di un esempio conforme e uno non conforme (vedi [Le regole hanno bisogno di fonti](#rules-need-sources)).

## Passi

**Passo 1. Scegli il tipo.** Un *plugin di linguaggio* possiede i file in base all'estensione e li misura; un *pacchetto di regole* aggiunge regole ai file di un plugin di linguaggio esistente. Vedi [sotto](#language-plugins-and-rule-packs).

**Passo 2. Segui un tutorial.** Ciascuno costruisce un plugin completo e testato da una cartella vuota: [in TypeScript](plugin-tutorial.html), o [in qualunque linguaggio](process-plugin-tutorial.html) (l'esempio è in Python). Fuori da questo repository installa l'API con il nome che ha nei sorgenti, così gli import funzionano senza modifiche: `npm install @qualis/plugin-api@npm:{{npm-scope}}/qualis-plugin-api` (da npmjs).

**Passo 3. Definisci le regole e analizza ogni file.** Restituisci le segnalazioni delle regole attive e, per un plugin di linguaggio, le misure del file (vedi [Il contratto](#the-contract)).

**Passo 4. Controllalo e provalo.** `qualis plugin check <module>` (o `qualis plugin check --command <program> [args…]`) esegue gli esempi di ogni regola e controlla ogni risultato rispetto al contratto. Poi aggiungi il plugin a `plugins` nel `qualis.config.json` di un repository (vedi [Aggiungere plugin](add-plugins.html)) ed esegui `qualis rules` e `qualis analyze`.

**Passo 5. Pubblicalo.** In un tuo repository, per esempio come `qualis-plugin-<language>` su npm, o con una pull request a questo repository in `plugins/<name>` (vedi [Contribuire](contributing.html)).

## Plugin di linguaggio e pacchetti di regole

| Tipo | Possiede file | Restituisce | Esempi |
|---|---|---|---|
| `language` (predefinito) | sì: i file con le sue estensioni | segnalazioni e misure | `@qualis/plugin-typescript`, `@qualis/plugin-csharp`, `@qualis/plugin-ruby` |
| `rule-pack` | no: riceve i file dei linguaggi che elenca, posseduti da plugin di linguaggio | solo segnalazioni | `@qualis/plugin-eslint`, `@qualis/plugin-roslyn`, `@qualis/plugin-rubocop`, `@qualis/plugin-brakeman` |

Un pacchetto di regole integra un analizzatore esistente (ESLint, Roslyn, Semgrep, i controlli di un team) senza reimplementare le metriche. Una regola può dichiarare `supersedes: ["other-plugin:rule"]`: finché è attiva e il suo pacchetto si è preparato correttamente, la regola sostituita non viene eseguita, così lo stesso problema non viene riportato due volte. Quando un pacchetto solleva un'eccezione in `prepare` (per esempio perché il progetto non compila), le sue regole vengono saltate con un avviso e quelle sostituite vengono eseguite come al solito.

## Il contratto

Un plugin pubblica un **manifest** ([schema](schemas/plugin-manifest.schema.json)):

| Campo | Significato |
|---|---|
| `apiVersion` | `1`. |
| `kind` | `language` (predefinito) o `rule-pack`. |
| `id` | Id in minuscolo; gli id delle regole devono iniziare con `id:`. |
| `name`, `version`, `description` | Informazioni da mostrare. |
| `languages` | Id dei linguaggi ed estensioni dei file (`.py`), in minuscolo. |
| `rules` | Definizioni delle regole: id, nome, linguaggi, tipo, gravità, tag, stato predefinito, sforzo di correzione, descrizione, motivazione, esempi, parametri e **almeno un riferimento**. |

Per ogni file un plugin di linguaggio restituisce un'**analisi del file** ([schema](schemas/file-analysis.schema.json)); un pacchetto di regole restituisce solo `issues` e `diagnostics`:

| Campo | Obbligatorio | Significato |
|---|---|---|
| `issues` | sì | Id della regola, messaggio, intervallo, posizioni secondarie e sforzo facoltativi. Possono riportare solo le regole attive. |
| `measures` | sì | `lines`, `ncloc`, `commentLines`, `functions`, `classes`, `statements`, `complexity`, `cognitiveComplexity`, come definite in [Metriche](metrics.html). |
| `functions` | no | Metriche per funzione; servono per le statistiche sulle funzioni, gli hotspot e l'indice di manutenibilità. |
| `halstead` | no | Conteggi di Halstead a livello di file. |
| `codeLines` | no | Righe che contengono codice; servono a misurare con precisione il codice nuovo. |
| `executableLines` | no | Righe che uno strumento di copertura conterebbe come eseguibili; sono le righe da coprire dei file assenti dai report di copertura. |
| `cpdTokens` | no | Token nell'ordine del sorgente, con testo e righe, per il rilevamento delle duplicazioni. |
| `diagnostics` | no | Avvisi, come gli errori di sintassi. |

## Plugin nello stesso processo (JavaScript)

Un pacchetto npm la cui esportazione predefinita è un oggetto plugin o una funzione che ne restituisce uno ([Tutorial: plugin in TypeScript](plugin-tutorial.html) ne costruisce uno completo):

```ts title="index.ts"
import { definePlugin, LineIndex, PLUGIN_API_VERSION } from "@qualis/plugin-api";

export default definePlugin({
  apiVersion: PLUGIN_API_VERSION,
  id: "yaml",
  name: "YAML",
  version: "1.0.0",
  languages: [{ id: "yaml", name: "YAML", extensions: [".yml", ".yaml"] }],
  rules: [/* rule definitions with references */],
  analyzeFile({ content, rules }) {
    const lines = new LineIndex(content);
    return {
      issues: [],
      measures: { lines: lines.lineCount, ncloc: 0, commentLines: 0, functions: 0, classes: 0, statements: 0, complexity: 0, cognitiveComplexity: 0 },
    };
  },
});
```

`prepare({ baseDir, files, options, rules, log })`, facoltativo, viene eseguito una volta prima dei file (`rules` elenca le regole attive del plugin; il plugin TypeScript vi costruisce il suo programma) e `dispose()` una volta alla fine. `@qualis/plugin-api` fornisce anche `HalsteadCounter`, `Suppressions` (le direttive `qualis-ignore-*`) e `LineIndex`.

## Plugin in un processo separato (qualunque linguaggio)

Qualunque eseguibile può essere un plugin. L'host lo avvia con il comando configurato e parla **JSON-RPC 2.0** sul suo standard input e output, **un messaggio JSON per riga** (UTF-8, terminato da `\n`). Lo standard error è libero per i log.

```json title="qualis.config.json"
{ "plugins": [{ "command": "dotnet", "args": ["tools/MyPlugin.dll"], "options": { "strict": true } }] }
```

| Passo | Messaggio | Risposta |
|---|---|---|
| 1 | richiesta `initialize` `{ apiVersion: 1, host: { name, version } }` | il manifest |
| 2 | richiesta `prepare` `{ baseDir, files: [{ path, absolutePath, language }], options, rules: [{ id, params }] }` | `null` |
| 3 | richiesta `analyzeFile` `{ file, content, rules: [{ id, params }] }`, una per file | un'analisi del file |
| 4 | richiesta `shutdown` `{}` | `null` |
| 5 | notifica `exit` | il processo termina |

In qualunque momento il plugin può inviare la notifica `log` `{ level: "debug" | "info" | "warning" | "error", message }`; avvisi ed errori compaiono nella diagnostica del report. Agli errori si risponde con un oggetto di errore JSON-RPC standard. Le richieste vengono inviate una alla volta.

```text title="stdin / stdout"
→ {"jsonrpc":"2.0","id":1,"method":"initialize","params":{"apiVersion":1,"host":{"name":"qualis","version":"0.1.0"}}}
← {"jsonrpc":"2.0","id":1,"result":{"apiVersion":1,"id":"python","name":"Python","version":"0.1.0","languages":[…],"rules":[…]}}
→ {"jsonrpc":"2.0","id":2,"method":"prepare","params":{"baseDir":"/repo","files":[…],"options":{}}}
← {"jsonrpc":"2.0","id":2,"result":null}
→ {"jsonrpc":"2.0","id":3,"method":"analyzeFile","params":{"file":{"path":"app.py",…},"content":"…","rules":[{"id":"python:bare-except","params":{}}]}}
← {"jsonrpc":"2.0","id":3,"result":{"issues":[…],"measures":{…}}}
```

L'host valida il manifest e ogni risultato con gli schemi e rifiuta le risposte non valide con un errore chiaro. Limiti di tempo: 30 s per `initialize`, 30 min per `prepare`, 2 min per ogni `analyzeFile`, 10 s per `shutdown`.

### Pubblicare su npm un plugin in un processo separato

Un modulo JavaScript può chiedere all'host di avviare un processo invece di restituire un oggetto plugin, così un plugin scritto in un altro linguaggio si installa e si indica come qualunque pacchetto:

```js title="index.js"
import { fileURLToPath } from "node:url";

export default () => ({ command: "dotnet", args: [fileURLToPath(new URL("./bin/MyPlugin.dll", import.meta.url))] });
```

`@qualis/plugin-roslyn` funziona così: il suo modulo controlla che .NET 10 sia installato e restituisce il comando del suo programma .NET di supporto, o un pacchetto di regole sostitutivo che spiega in `prepare` perché non può essere eseguito.

`@qualis/plugin-rubocop` e `@qualis/plugin-brakeman` restano nel processo di Qualis ed eseguono in `prepare` un programma della macchina, con `runTool` di `@qualis/plugin-api`. Il programma è cercato solo nelle cartelle di `PATH` ed eseguito in una cartella del plugin: nel progetto analizzato un programma potrebbe leggere impostazioni che indicano codice da caricare.

> [!TIP]
> [Tutorial: plugin in qualsiasi linguaggio](process-plugin-tutorial.html) costruisce un plugin completo in Python in un processo separato, messaggio per messaggio. Il pacchetto di regole Roslyn (`plugins/roslyn/dotnet`) è un esempio più grande in C#, e `runStdioPlugin()` di `@qualis/plugin-api` serve qualunque plugin JavaScript con lo stesso protocollo.

## Le regole hanno bisogno di fonti

Lo schema richiede almeno un riferimento per regola. Perché il catalogo resti affidabile:

- Basa ogni regola su documentazione pubblicata dall'autorità in materia: il produttore del linguaggio o della piattaforma, uno standard (CWE, ISO, NIST, IETF) o OWASP.
- Spiega il problema **con parole tue** in `rationale`, e collega la sezione esatta in `references`. Quando l'autorità definisce il formato ma non l'insidia (la specifica di un formato di file raramente dice che cosa fa una chiave duplicata), collega la sezione che definisce il comportamento da cui nasce il problema, e spiega la conseguenza in `rationale`.
- Fornisci un esempio non conforme e uno conforme, e verifica con un test che il primo faccia scattare la regola e il secondo no.
- Preferisci un hotspot di sicurezza a una vulnerabilità quando solo una persona può giudicare il codice.
