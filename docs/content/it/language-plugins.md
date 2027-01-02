---
title: Guida ai plugin di linguaggio
description: Il contratto tecnico completo di un plugin di linguaggio di Qualis, per chi aggiunge un nuovo linguaggio di programmazione: protocollo, manifest, regole, segnalazioni, posizioni, soppressioni, tutte le metriche, errori, test, distribuzione e attendibilità.
source: 94d3320cba1805f7
---
Questa guida è il riferimento per chi aggiunge un linguaggio di programmazione a Qualis. Descrive, messaggio per messaggio e campo per campo, che cosa invia l'host, che cosa deve rispondere un plugin di linguaggio e come il core usa ogni valore. [Scrivere un plugin](plugins.html) è l'introduzione breve; questa pagina è il contratto per intero. Ogni affermazione corrisponde al codice dell'host ([`packages/core/src/plugins`]({{tree-url}}/packages/core/src/plugins), [`packages/core/src/analyze.ts`]({{tree-url}}/packages/core/src/analyze.ts)), al pacchetto dell'API ([`packages/plugin-api`]({{tree-url}}/packages/plugin-api)) e agli schemi ([`packages/schema/schemas`]({{tree-url}}/packages/schema/schemas)) di questa versione.

Un plugin di linguaggio è corretto quando, per ogni file che possiede, restituisce solo segnalazioni delle regole attive, in posizioni esatte, rispetta i commenti di soppressione e restituisce misure conformi alle definizioni qui sotto, così un file nel tuo linguaggio viene misurato come un file TypeScript o C#.

## Che cosa fa il plugin e che cosa fa il core

| Il plugin | Il core |
|---|---|
| Dichiara gli id dei linguaggi, le estensioni dei file e le regole (il manifest). | Trova i file, assegna ciascuno a un plugin in base all'estensione e lo legge (UTF-8, senza BOM). |
| Interpreta ogni file ed esegue su di esso le regole attive. | Decide quali regole sono attive, con parametri, gravità e ambito (codice di produzione o di test). |
| Applica i commenti di soppressione `qualis-ignore-*`. | Scarta le segnalazioni di regole disattivate o escluse per quel file, o fuori ambito per il codice di test. |
| Restituisce le misure del file e di ogni funzione, i conteggi di Halstead, le righe di codice, le righe eseguibili e i token per le duplicazioni. | Calcola tutto il resto: duplicazioni, copertura, test, codice nuovo, valutazioni, debito tecnico, indice di manutenibilità, hotspot, quality gate e report. |

Il plugin non vede altra configurazione che le proprie opzioni, non legge mai la copertura né git, e non calcola mai valutazioni. Fagli fare solo l'interpretazione e la misura.

## Scegliere un trasporto

| | Modulo nello stesso processo | Processo separato |
|---|---|---|
| Scritto in | JavaScript o TypeScript | Qualsiasi linguaggio |
| Viene eseguito | Dentro il processo Node.js di Qualis | Come processo figlio; JSON-RPC 2.0 su stdin/stdout |
| Punto di ingresso | Esportazione predefinita di un pacchetto npm: un oggetto plugin, o una funzione (anche asincrona) che ne restituisce uno | Qualunque eseguibile, avviato con `command` e `args` configurati |
| Validazione dei risultati | Il manifest sempre; i risultati dei file solo con `--strict-plugins` | Il manifest e ogni risultato, sempre |
| Uso tipico | Un parser disponibile su npm (compilatore TypeScript, tree-sitter in WebAssembly) | Il compilatore o il parser del linguaggio stesso (Roslyn per C#, `ast` per Python, `go/parser` per Go) |
| Riferimento | [`plugins/csharp`]({{tree-url}}/plugins/csharp) (tree-sitter), [`plugins/typescript`]({{tree-url}}/plugins/typescript) | [`plugins/roslyn/dotnet`]({{tree-url}}/plugins/roslyn/dotnet) |

In entrambi i casi preferisci il parser ufficiale del linguaggio: le misure valgono quanto l'albero sintattico. Un parser che tollera gli errori di sintassi (tree-sitter, Roslyn, il compilatore TypeScript) permette al plugin di misurare anche un file che non compila.

## Ciclo di vita

Ogni analisi carica una volta ciascun plugin configurato, poi:

1. **initialize** (solo plugin in un processo separato; un modulo viene letto direttamente): l'host chiede il manifest e lo valida.
2. **prepare**, una volta, con tutti i file assegnati al plugin e le regole attive. Viene chiamato solo quando il plugin possiede almeno un file in questa analisi.
3. **analyzeFile**, una volta per file, **una richiesta alla volta**, con i file nell'ordine in cui sono stati trovati. Plugin diversi lavorano in parallelo tra loro, ma un plugin non riceve mai due richieste insieme.
4. **shutdown** (`dispose()` per un modulo), una volta alla fine, anche quando l'analisi fallisce. Un processo riceve poi la notifica `exit`.

Tra una richiesta e l'altra si può conservare lo stato: costruisci in `prepare` un modello dell'intero progetto (tipi, tabelle dei simboli, una compilazione) e riusalo per ogni file. Il plugin viene riavviato a ogni analisi, quindi una cache non deve sopravvivere tra le esecuzioni. Con una soluzione (più progetti in una cartella), ogni progetto è un'analisi separata con una propria istanza del plugin.

## Il protocollo dei processi

L'host avvia `command args` con la cartella di lavoro `cwd` (relativa alla radice del progetto, che è anche il valore predefinito) e l'ambiente di Qualis più `env`. Poi parla **JSON-RPC 2.0** ([specifica](https://www.jsonrpc.org/specification)) sui flussi standard del processo figlio:

- **stdin e stdout trasportano solo messaggi del protocollo**: un oggetto JSON per riga, UTF-8, terminato da `\n`. Non formattare il JSON su più righe e non scrivere altro su stdout: ogni riga che non è JSON diventa un avviso nella diagnostica del report ("wrote a non-JSON line to stdout"). Fai un flush dopo ogni messaggio.
- **stderr è libero** per i tuoi log. L'host ne conserva gli ultimi 8 KB e li mostra se il processo termina in modo inatteso.
- Gli id delle richieste sono interi scelti dall'host. Rispondi a ogni richiesta con lo stesso `id`, con `result` oppure `error`, mai entrambi.
- Ignora le notifiche che non conosci (messaggi senza `id`); alle richieste sconosciute rispondi con l'errore `-32601` (metodo non trovato).

### initialize

```json title="request"
{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"apiVersion":1,"host":{"name":"qualis","version":"0.1.1"}}}
```

| Parametro | Tipo | Significato |
|---|---|---|
| `apiVersion` | `1` | Versione del contratto parlata dall'host. Se non è una versione che implementi, rispondi con l'errore `-32602` (parametri non validi) e un messaggio chiaro. |
| `host.name`, `host.version` | stringa | Solo per i tuoi log. |

**Risultato**: il manifest (vedi [Il manifest](#the-manifest)). Limite di tempo: 30 s. Un manifest non valido ferma l'analisi con un errore che elenca le violazioni dello schema.

### prepare

```json title="request"
{"jsonrpc":"2.0","id":2,"method":"prepare","params":{"baseDir":"/work/repo","files":[{"path":"src/app.py","absolutePath":"/work/repo/src/app.py","language":"python"}],"options":{"strict":true},"rules":[{"id":"python:bare-except","params":{}}]}}
```

| Parametro | Tipo | Significato |
|---|---|---|
| `baseDir` | stringa | Percorso assoluto della radice del progetto. |
| `files[]` | `{ path, absolutePath, language }` | Tutti i file assegnati a questo plugin in questa analisi. `path` è relativo a `baseDir`, con barre normali; è l'identità del file nel report. `language` è uno degli id dei tuoi linguaggi. |
| `options` | oggetto | Le `options` della voce di questo plugin in `qualis.config.json`, così come sono scritte (`{}` quando mancano). Validale tu. |
| `rules[]` | `{ id, params }` | Le regole di questo plugin attive in questa analisi (lo stesso elenco che riceve ogni `analyzeFile`). |

**Risultato**: `null`. Limite di tempo: 30 min, per i plugin che compilano o ripristinano un progetto. Usa `prepare` per il lavoro sull'intero progetto, mai per lavoro sui singoli file che l'utente aspetterebbe due volte.

### analyzeFile

```json title="request"
{"jsonrpc":"2.0","id":3,"method":"analyzeFile","params":{"file":{"path":"src/app.py","absolutePath":"/work/repo/src/app.py","language":"python"},"content":"def f(x):\n    ...\n","rules":[{"id":"python:bare-except","params":{}}]}}
```

| Parametro | Tipo | Significato |
|---|---|---|
| `file` | `{ path, absolutePath, language }` | Come in `prepare`. |
| `content` | stringa | Il testo del file decodificato come UTF-8, senza byte order mark. Analizza questa stringa, non il file su disco: ogni posizione che restituisci si riferisce a essa. |
| `rules[]` | `{ id, params }` | Regole attive con i parametri effettivi: ogni parametro dichiarato è presente, con il valore della configurazione quando è del tipo dichiarato, altrimenti con quello predefinito. |

**Risultato**: un'analisi del file (vedi [L'analisi del file](#the-file-analysis)). Limite di tempo: 2 min per file. I file più grandi di 2 MB non vengono mai inviati (il core li salta come codice generato o minificato).

### shutdown ed exit

`shutdown` (parametri `{}`, limite di tempo 10 s) chiede al plugin di rilasciare le sue risorse; rispondi `null`. Segue la notifica `exit`: termina il processo. Se dopo 2 s non è terminato, l'host lo chiude forzatamente.

### log (dal plugin all'host)

```json title="notification"
{"jsonrpc":"2.0","method":"log","params":{"level":"warning","message":"pyproject.toml not found: using Python 3.12 grammar"}}
```

Inviala in qualunque momento. `warning` ed `error` diventano diagnostica del report attribuita all'id del tuo plugin; `debug` e `info` vengono stampati solo con `qualis analyze --verbose`. Per un problema legato a un file, preferisci una voce `diagnostics` nel risultato di quel file: contiene il percorso del file.

### Errori

A una richiesta fallita rispondi con un oggetto di errore JSON-RPC standard; l'host mostra `message` all'utente, quindi rendilo specifico.

| Codice | Uso |
|---|---|
| `-32700` | Una riga che non è JSON valido (rispondi con `id: null`). |
| `-32601` | Metodo sconosciuto. |
| `-32602` | Parametri non validi, come una `apiVersion` non supportata o `options` non valide. |
| `-32603` | Qualunque altro errore. |

### Uno scambio completo

```text title="stdin / stdout"
→ {"jsonrpc":"2.0","id":1,"method":"initialize","params":{"apiVersion":1,"host":{"name":"qualis","version":"0.1.1"}}}
← {"jsonrpc":"2.0","id":1,"result":{"apiVersion":1,"id":"python","name":"Python","version":"0.1.0","languages":[{"id":"python","name":"Python","extensions":[".py"]}],"rules":[…]}}
→ {"jsonrpc":"2.0","id":2,"method":"prepare","params":{"baseDir":"/work/repo","files":[…],"options":{},"rules":[{"id":"python:bare-except","params":{}}]}}
← {"jsonrpc":"2.0","id":2,"result":null}
→ {"jsonrpc":"2.0","id":3,"method":"analyzeFile","params":{"file":{…},"content":"…","rules":[…]}}
← {"jsonrpc":"2.0","method":"log","params":{"level":"debug","message":"parsed src/app.py in 4 ms"}}
← {"jsonrpc":"2.0","id":3,"result":{"issues":[…],"measures":{…},"functions":[…],"halstead":{…},"codeLines":[…],"executableLines":[…],"cpdTokens":[…]}}
→ {"jsonrpc":"2.0","id":4,"method":"shutdown","params":{}}
← {"jsonrpc":"2.0","id":4,"result":null}
→ {"jsonrpc":"2.0","method":"exit"}
```

`runStdioPlugin(plugin)` di `@qualis/plugin-api` ([`packages/plugin-api/src/stdio.ts`]({{tree-url}}/packages/plugin-api/src/stdio.ts)) è l'implementazione di riferimento del lato plugin, in 90 righe; [`plugins/roslyn/dotnet/Qualis.Roslyn/PluginServer.cs`]({{tree-url}}/plugins/roslyn/dotnet/Qualis.Roslyn/PluginServer.cs) è lo stesso ciclo in C#.

## Il pacchetto dell'API

`@qualis/plugin-api` contiene i tipi del contratto e le funzioni di supporto usate da un plugin nello stesso processo:

| Esportazione | Che cos'è |
|---|---|
| `definePlugin`, `defineRule`, `PLUGIN_API_VERSION` | Tipizzano l'oggetto plugin (plugin di linguaggio o pacchetto di regole) e la definizione di una regola; la versione dell'API, `1`. |
| `PluginManifest`, `RuleDefinition`, `Reference`, `RuleParameter`, `LanguageDescriptor` | Il manifest e le sue parti. |
| `AnalyzeFileRequest`, `PrepareContext`, `EnabledRule` | Che cosa ricevono `analyzeFile` e `prepare`. |
| `FileAnalysis`, `RulePackAnalysis`, `FileMeasures`, `PluginIssue`, `TextRange`, `SecondaryLocation`, `PluginDiagnostic`, `FunctionMetrics`, `HalsteadCounts`, `CpdToken` | Che cosa restituiscono. |
| `LineIndex` | Posizioni di riga e colonna degli offset in un testo, con le [convenzioni sulle righe](#positions). |
| `Suppressions`, `CommentInfo` | Le direttive di soppressione dei commenti di un file. |
| `HalsteadCounter` | Conta operatori e operandi per le misure di Halstead. |
| `runStdioPlugin` | Serve un oggetto plugin con il protocollo dei processi. |

## L'interfaccia nello stesso processo

L'esportazione predefinita di un modulo è un oggetto plugin o una funzione che ne restituisce uno (la funzione non riceve argomenti; le opzioni arrivano in `prepare`). L'oggetto è il manifest più tre metodi; i tipi vengono da `@qualis/plugin-api`:

```ts title="src/index.ts"
import { definePlugin, LineIndex, PLUGIN_API_VERSION, Suppressions, type FileAnalysis } from "@qualis/plugin-api";
import { RULES } from "./rules.js";

export default async function createPlugin() {
  const parser = await loadParser(); // once per process
  return definePlugin({
    apiVersion: PLUGIN_API_VERSION,
    id: "go",
    name: "Go",
    version: "1.0.0",
    languages: [{ id: "go", name: "Go", extensions: [".go"] }],
    rules: RULES.map((r) => r.definition),
    prepare({ baseDir, files, options, rules, log }) {
      // project-wide work; throw to report that the plugin cannot run
    },
    analyzeFile({ file, content, rules }): FileAnalysis {
      const tree = parser.parse(content);
      const lines = new LineIndex(content);
      // … issues, measures, functions, halstead, codeLines, executableLines, cpdTokens
    },
    dispose() {
      parser.delete();
    },
  });
}
```

`prepare` e `analyzeFile` possono essere sincroni o restituire una promise. `log.log(level, message)` in `prepare` si comporta come la notifica `log`. Un modulo può invece restituire `{ command, args, env }` per essere avviato come processo (vedi [Distribuzione](#packaging)).

## Il manifest

Schema: [`plugin-manifest.schema.json`](schemas/plugin-manifest.schema.json). L'host lo valida quando il plugin viene caricato e rifiuta il plugin a ogni violazione.

| Campo | Obbligatorio | Regole |
|---|---|---|
| `apiVersion` | sì | `1`. |
| `kind` | no | `language` (predefinito) o `rule-pack`. Questa guida riguarda `language`. |
| `id` | sì | `^[a-z][a-z0-9-]*$`, per esempio `go`, `python`, `kotlin`. È il prefisso di ogni id di regola e identifica il plugin nel report. Due plugin caricati con lo stesso id fermano l'analisi. |
| `name` | sì | Nome da mostrare: `Go`. |
| `version` | sì | Versione del plugin (consigliato semver), registrata nel report in `tool.plugins`. |
| `description`, `homepage` | no | Informazioni da mostrare. |
| `languages[]` | sì, almeno uno | `{ id, name, extensions }`. `id` corrisponde a `^[a-z][a-z0-9+#.-]*$`; le `extensions` sono in minuscolo e iniziano con un punto (`^\.[a-z0-9.+-]+$`). |
| `rules[]` | sì (può essere vuoto) | Definizioni delle regole (vedi [Regole](#rules)). Ogni id deve iniziare con `<plugin id>:` ed essere unico. |

**Come vengono assegnati i file.** Il core converte in minuscolo il percorso di ogni file e sceglie l'estensione registrata **più lunga** con cui finisce, quindi `.d.ts` potrebbe essere richiesta separatamente da `.ts`, e `App.GO` appartiene a `.go`. Quando due plugin di linguaggio richiedono la stessa estensione, la ottiene il primo elencato nella configurazione e il report riceve un avviso. Scegli con cura l'id del linguaggio: i pacchetti di regole si riferiscono ai file con l'id del linguaggio, quindi `go` deve significare Go per ogni plugin che vi aggiungerà regole. I file si richiedono solo per estensione: un file che si chiama esattamente come un'estensione (`.env`) è compreso, ma i nomi senza un'estensione comune (`Dockerfile`, `.env.local`) oggi non si possono richiedere.

## Regole

Schema: `RuleDefinition` in [`common.schema.json`](schemas/common.schema.json). I metadati delle regole sono ciò che gli utenti leggono in `qualis rules`, nel report e nel catalogo delle regole, quindi fanno parte del prodotto, non sono un ornamento.

| Campo | Obbligatorio | Significato |
|---|---|---|
| `id` | sì | `<plugin id>:<rule name>`, che corrisponde a `^[a-z][a-z0-9-]*:[a-z0-9][a-z0-9-]*$`, per esempio `go:unchecked-error`. Non rinominare mai un id pubblicato: vi fanno riferimento configurazioni e commenti di soppressione. |
| `name` | sì | Una frase che enuncia ciò che ci si aspetta: "Errors returned by functions should be checked". |
| `languages` | sì | Id dei linguaggi a cui si applica la regola. **L'host non filtra in base a questo campo**: un plugin con più linguaggi riceve le stesse regole attive per ogni file e deve saltare quelle che non si applicano a `file.language`. |
| `type` | sì | `bug` (affidabilità), `vulnerability` (sicurezza), `security-hotspot` (codice di sicurezza che una persona deve esaminare) o `code-smell` (manutenibilità). Il tipo decide la valutazione su cui incide la segnalazione e se conta come debito tecnico (solo i code smell). |
| `severity` | sì | `blocker`, `critical`, `major`, `minor`, `info`. La gravità peggiore dei bug determina la valutazione di affidabilità (blocker E, critical D, major C, minor B, info A), e lo stesso vale per vulnerabilità e sicurezza; il quality gate predefinito non è superato con un blocker qualsiasi. Gli utenti possono cambiarla. |
| `tags` | sì (può essere vuoto) | Parole chiave in minuscolo; includi la CWE (`cwe-396`) quando c'è. |
| `enabledByDefault` | sì | `true` per le regole con pochi falsi positivi che ogni progetto dovrebbe seguire; `false` per quelle opinabili o rumorose. |
| `effortMinutes` | sì | Tempo tipico per correggere una segnalazione. Per i code smell è il debito tecnico, che determina la valutazione di manutenibilità. Una segnalazione può avere un proprio `effortMinutes` quando lo sforzo dipende dal caso (per esempio proporzionale a quanto una funzione supera una soglia). |
| `scope` | no | `main` (codice di produzione), `test` o `all`. Predefinito: `all` per i bug, `main` per gli altri tipi. Lo applica il core; il plugin analizza i file di test come tutti gli altri. |
| `description` | sì | Che cosa riporta la regola, in una o due frasi. |
| `rationale` | sì | Perché è importante, **con parole tue**, in accordo con i riferimenti. |
| `exceptions` | no | Casi che la regola di proposito non riporta. |
| `noncompliantExample`, `compliantExample` | no, ma atteso | Frammenti completi e interpretabili nel linguaggio del plugin. I tuoi test devono verificare che il primo faccia scattare la regola e il secondo no. |
| `params[]` | no | `{ name, description, type, default }`; `name` corrisponde a `^[a-zA-Z][a-zA-Z0-9]*$`, `type` è `integer`, `number`, `string` o `boolean`. Il core controlla il tipo del valore configurato e, se non va bene, usa quello predefinito con un avviso. |
| `references[]` | sì, almeno uno | `{ publisher, id?, title, url }`, `url` deve iniziare con `https://`. |
| `supersedes[]` | no | Id delle regole sostituite da questa quando viene eseguita. Pensato per i pacchetti di regole (vedi [Scrivere un plugin](plugins.html#language-plugins-and-rule-packs)). |

### Riferimenti

Ogni regola cita almeno una fonte pubblicata da un'autorità in materia, con il link alla sezione esatta:

- la specifica del linguaggio o la documentazione del produttore (la specifica di Go, il Python Language Reference e le PEP, Microsoft Learn, docs.oracle.com);
- uno standard: MITRE CWE, ISO/IEC 5055 (OMG ASCQM), NIST, le RFC dell'IETF, i cheat sheet di OWASP per la sicurezza;
- l'articolo originale per una metrica (McCabe per la complessità ciclomatica, Campbell per la complessità cognitiva).

Non citare come autorità blog, siti di domande e risposte o la documentazione di un analizzatore concorrente, e non copiarne il testo: scrivi tu la motivazione. Preferisci un `security-hotspot` a una `vulnerability` quando solo una persona può dire se il codice è sfruttabile. Tieni i riferimenti di un plugin in un solo modulo ([`plugins/csharp/src/references.ts`]({{tree-url}}/plugins/csharp/src/references.ts) è il modello) e controlla ogni URL una volta aprendolo.

### Regole sulle metriche

Le regole che giudicano una metrica (complessità delle funzioni, parametri, lunghezza dei file) leggono gli stessi valori che restituisci in `functions` e `measures`, con un parametro per la soglia. Usa i valori predefiniti dei plugin inclusi, così i linguaggi vengono giudicati allo stesso modo: complessità cognitiva per funzione oltre 15 (attiva in modo predefinito), complessità ciclomatica oltre 10 (NIST SP 500-235, disattivata in modo predefinito), più di 7 parametri (ISO/IEC 5055).

## L'analisi del file

Schema: [`file-analysis.schema.json`](schemas/file-analysis.schema.json).

| Campo | Obbligatorio | Il core lo usa per |
|---|---|---|
| `issues` | sì | Segnalazioni, valutazioni, debito tecnico, segnalazioni sul codice nuovo. |
| `measures` | sì | Misure di dimensione, complessità e commenti del file e del progetto. |
| `functions` | no, ma atteso | Statistiche sulle funzioni, distribuzione della complessità, hotspot, indice di manutenibilità. |
| `halstead` | no, ma atteso | Volume, sforzo e bug attesi di Halstead per il file e il progetto. |
| `codeLines` | no, ma atteso | Righe di codice del codice nuovo; righe da coprire dei file assenti dai report di copertura. |
| `executableLines` | no | Righe da coprire dei file assenti dai report di copertura. |
| `cpdTokens` | no, ma atteso | Rilevamento delle duplicazioni. |
| `diagnostics` | no | Avvisi mostrati con il file nel report. |

Un campo assente non è uguale a uno vuoto: senza `functions` i file non contribuiscono alle statistiche sulle funzioni; senza `cpdTokens` il file non viene mai confrontato per le duplicazioni; senza `codeLines` il core ripiega sulle righe non vuote, includendo a torto le righe di commento nel codice nuovo. Un plugin di linguaggio completo le restituisce tutte.

### Posizioni

Ogni posizione nel contratto segue il `TextRange` di [`common.schema.json`](schemas/common.schema.json):

| Proprietà | Convenzione |
|---|---|
| Linee | Partono da 1. |
| Colonne | Partono da 1 e si contano in **unità di codice UTF-16** (come le stringhe JavaScript, LSP e SARIF). |
| `endColumn` | **Esclusa**: la colonna subito dopo l'ultimo carattere. Un token di un carattere alla colonna 5 è `startColumn: 5, endColumn: 6`. |
| Fine riga | `\r\n`, `\n` e `\r`, e solo questi. Un terminatore finale non inizia una nuova riga. |
| Limiti | Dentro `content`; un intervallo vuoto (`end` = `start`) è ammesso, `end` prima di `start` no. |

Converti con attenzione quando il tuo parser conta in altro modo:

| Il parser restituisce | Conversione in colonna UTF-16 |
|---|---|
| Byte UTF-8 (`ast.col_offset` di Python, da 0; `token.Position.Column` di Go, da 1; i binding C, Rust e Go di tree-sitter, da 0) | Prendi l'offset in byte da 0 nella riga, decodifica quel prefisso e conta le unità UTF-16: in Python, `len(line_bytes[:offset].decode("utf-8").encode("utf-16-le")) // 2 + 1`. |
| Code point (stringhe Python, `char` di Rust) | Conta due volte i caratteri oltre U+FFFF. |
| Colonne da 0 | Aggiungi 1. |

Conta anche come si dividono le righe: `str.splitlines()` di Python divide anche su `\v`, `\f`, `\x1c`–`\x1e`, `\x85`, U+2028 e U+2029, quindi può restituire più righe di quante ne conta Qualis; dividi invece su `\r\n|\r|\n`. In JavaScript, `LineIndex` di `@qualis/plugin-api` implementa esattamente queste convenzioni (`range(startOffset, endOffset)`, `position(offset)`, `lineText(line)`, `lineCount`).

Le posizioni sbagliate non sono un difetto estetico: il core attribuisce una segnalazione al codice nuovo in base a `startLine`, evidenzia `range` nella UI e in SARIF, e ricava l'id stabile della segnalazione dal testo della sua prima riga.

### Segnalazioni

```json
{
  "ruleId": "go:unchecked-error",
  "message": "Check the error returned by \"os.Remove\".",
  "range": { "startLine": 12, "startColumn": 2, "endLine": 12, "endColumn": 22 },
  "secondaryLocations": [{ "range": { "startLine": 8, "startColumn": 6, "endLine": 8, "endColumn": 9 }, "message": "declared here" }],
  "effortMinutes": 5
}
```

| Campo | Regole |
|---|---|
| `ruleId` | Uno degli id delle **tue** regole, attiva nella richiesta. Una segnalazione per una regola sconosciuta, disattivata o altrui viene scartata con un avviso nella diagnostica. |
| `message` | Dice che cosa cambiare in questo punto, all'imperativo, nominando l'elemento ("Check the error returned by …"). Non è il nome della regola ripetuto. |
| `range` | L'intervallo più piccolo che identifica il problema: la chiamata, la condizione, il nome della funzione, non l'intero corpo della funzione. |
| `secondaryLocations` | Altri punti **dello stesso file** che spiegano la segnalazione, ciascuno con un messaggio facoltativo. |
| `effortMinutes` | Sostituisce lo sforzo della regola per questo punto. |

Lo schema vieta ogni altra proprietà in una segnalazione. Riporta ogni problema una volta sola; quando due tue regole riporterebbero la stessa cosa, fai in modo che una si fermi.

**Id stabili.** Il core dà a ogni segnalazione un id ricavato dall'id della regola, dal percorso del file, dal testo della prima riga della segnalazione senza spazi ai bordi e dalla posizione tra segnalazioni identiche su righe identiche. L'id resta lo stesso quando il codice si sposta, così la UI e la cronologia seguono una segnalazione tra le analisi, finché il plugin continua a riportarla sulla stessa riga di codice.

**Ambito ed esclusioni spettano al core.** Restituisci segnalazioni per ogni regola attiva in ogni file, compresi quelli di test: il core scarta quelle fuori dallo `scope` della regola e nei file che l'utente ha escluso per quella regola.

### Commenti di soppressione

Gli utenti sopprimono le segnalazioni con i commenti. **Li applica il plugin, non il core.** La sintassi è la stessa in ogni linguaggio, scritta nei commenti di quel linguaggio:

| Direttiva | Sopprime |
|---|---|
| `qualis-ignore-line [ruleId, …] [-- reason]` | Le segnalazioni la cui `startLine` è la riga in cui inizia il commento. |
| `qualis-ignore-next-line [ruleId, …] [-- reason]` | Le segnalazioni la cui `startLine` è la riga dopo quella in cui finisce il commento. |
| `qualis-ignore-file [ruleId, …] [-- reason]` | Le segnalazioni in qualunque punto del file. |

Senza id di regole, la direttiva si applica a tutte le regole. Gli id delle regole si riconoscono dallo schema `[a-z][a-z0-9-]*:[a-z0-9][a-z0-9-]*` prima di un `--` facoltativo, dopo il quale tutto è un motivo libero; id e motivo possono essere separati da spazi o virgole. Le direttive si trovano in qualunque punto di un commento, anche nei commenti a blocchi, mai nelle stringhe. Più direttive per la stessa riga si sommano.

```go title="example.go"
// qualis-ignore-next-line go:unchecked-error -- best effort cleanup
os.Remove(tmp)
os.Remove(lock) // qualis-ignore-line
```

In JavaScript, raccogli ogni commento, anche quelli alla fine di una riga di codice, come `{ startLine, endLine, text }`, dove `text` è il commento com'è scritto, compresi i suoi delimitatori (`#`, `//`, `/* */`), e usa `Suppressions.parse(comments).isSuppressed(ruleId, range.startLine)` prima di aggiungere una segnalazione. In un altro linguaggio, implementa la grammatica della tabella: trova `qualis-ignore-(file|line|next-line)` nel testo del commento, prendi ciò che segue fino alla fine del commento o a un `--`, dividilo su ogni carattere che non può far parte dell'id di una regola (qualunque cosa tranne `a-z`, `0-9`, `:` e `-`), e tieni le parole che corrispondono allo schema degli id; nessuna significa tutte le regole.

### Misure del file

Tutti gli otto valori sono obbligatori e sono interi non negativi. Seguono [Metriche](metrics.html); i dettagli qui sotto sono ciò che serve a un'implementazione.

| Misura | Definizione |
|---|---|
| `lines` | Righe fisiche, con le [convenzioni sulle righe](#positions). File vuoto: 0. `"a\n"`: 1. `"a\nb"`: 2. |
| `ncloc` | Righe che contengono almeno un carattere di un token che non è un commento. Un token su più righe (una stringa multiriga) conta su ogni riga in cui ha testo non vuoto. Sono escluse le righe vuote, quelle di solo commento e quelle che contengono solo gli spazi di un token multiriga. |
| `commentLines` | Righe in cui un commento ha testo con almeno una lettera o una cifra (classi Unicode L e N). `/*`, `*/`, `//` e `// ------` da soli non contano. Ogni riga di un commento a blocchi viene giudicata per conto suo. Una riga con codice e commento conta sia in `ncloc` sia in `commentLines`. I commenti di documentazione sono commenti. |
| `functions` | Numero di elementi simili a funzioni **con un corpo**: funzioni, metodi, costruttori e distruttori, accessori di proprietà, operatori, funzioni locali e annidate, lambda e funzioni anonime. Le dichiarazioni astratte e di interfaccia senza corpo non contano. Deve essere uguale a `functions.length` quando restituisci `functions`. |
| `classes` | Classi e loro equivalenti che contengono stato e comportamento (classi, struct, record; tipi struct di Go, struct ed enum di Rust con blocchi impl, classi Python). Interfacce, trait, protocolli e alias di tipo non contano. Indica nel README del plugin la scelta fatta per il linguaggio. |
| `statements` | Istruzioni eseguibili e dichiarazioni di variabili locali. Blocchi, istruzioni vuote e dichiarazioni di funzioni annidate non contano. |
| `complexity` | Complessità ciclomatica del file: la **somma della `complexity` di ogni funzione** (comprese quelle annidate, ciascuna con i soli propri punti di decisione) **più i punti di decisione fuori da qualunque funzione**. |
| `cognitiveComplexity` | Complessità cognitiva del file: la **somma sulle sole funzioni di primo livello** (il valore di una funzione comprende già quelle annidate) **più gli incrementi del codice fuori da qualunque funzione**. |

### Linguaggi senza codice

Un linguaggio di configurazione o di dati (`.properties`, `.env`, CSV, YAML) non ha funzioni, classi o decisioni. Restituisci:

- `functions`, `classes`, `complexity`, `cognitiveComplexity`: 0, e nessun campo `functions` o `halstead`;
- `ncloc` e `codeLines`: le righe che contengono una voce (una chiave con il valore, un record), comprese quelle di continuazione di un valore su più righe;
- `statements`: uno per voce;
- `executableLines`: `[]`. Nel file non viene eseguito nulla, quindi non c'è nulla da coprire. Senza il campo, un progetto che importa report di copertura conterebbe come non coperta ogni riga di codice del file;
- `cpdTokens`: solo se nel linguaggio vale la pena riportare come duplicazione i blocchi ripetuti; altrimenti omettilo.

### Funzioni

Una voce per ogni elemento simile a una funzione contato in `measures.functions`, compresi quelli annidati, nell'ordine del sorgente:

| Campo | Definizione |
|---|---|
| `name` | Ciò che uno sviluppatore cercherebbe. Qualifica i metodi con il loro tipo: `Type.Method`; gli accessori come `Property.get` / `Property.set`; i costruttori con il nome del tipo; le funzioni anonime `<lambda>`; le funzioni annidate con il loro nome. |
| `kind` | `function` (funzione libera), `method`, `constructor` (costruttori e distruttori), `accessor` (getter, setter, corpi di proprietà), `lambda` (lambda, closure, funzioni anonime), `local-function` (funzione con nome dichiarata dentro un'altra). |
| `range` | L'intera dichiarazione, firma e corpo compresi. |
| `ncloc` | Righe di codice (come `ncloc`) dentro `range`, comprese le funzioni annidate. |
| `parameters` | Parametri dichiarati, con un variadico contato una volta; esclusi i receiver e `this`/`self` impliciti (`self` e `cls` di Python sono scritti ma sono receiver: escludili). Una lambda con un parametro implicito conta 1. |
| `complexity` | Complessità ciclomatica: 1 + i punti di decisione del corpo della funzione stessa, **senza** contare quelli dentro le funzioni annidate. |
| `cognitiveComplexity` | Complessità cognitiva, **comprese** le strutture delle funzioni annidate e delle lambda (con il loro incremento di annidamento). |
| `maxNestingDepth` | Annidamento più profondo di `if`, cicli, `switch`/`match` e `try` nel corpo (il corpo stesso è profondità 0; una catena di `else if` conta come un livello; non si entra nelle funzioni annidate). |
| `halstead` | Conteggi di Halstead dei token dentro `range` (comprese le funzioni annidate). Necessari per l'indice di manutenibilità della funzione. |

L'asimmetria tra ciclomatica (funzioni annidate escluse) e cognitiva (incluse) è voluta: è come McCabe conta i percorsi per routine e come Campbell misura ciò che chi legge deve tenere a mente, ed è come fanno i plugin inclusi. Seguila, così totali e hotspot sono confrontabili tra i linguaggi.

### Complessità ciclomatica

1 + uno per ogni punto di decisione. Riconduci ogni costrutto del tuo linguaggio all'elenco qui sotto, e documenta il risultato nel README del plugin:

| Conta +1 | Esempi |
|---|---|
| Istruzione o espressione condizionale | `if`, `elif`/`else if` (ciascuno), ternario `?:`, espressioni condizionali (`a if c else b`), `guard` |
| Ciclo | `for`, `foreach`, `for … in`, `while`, `do … while`, `loop`, il `for` di una comprehension e ciascuno dei suoi filtri `if` |
| Ogni caso scelto da un valore | ogni etichetta `case`, ogni ramo di un'espressione `switch`/`match`; non `default` né il ramo generico (`_`, `else`) |
| Gestore di eccezioni | ogni `catch`/`except`/`rescue` |
| Operatore con cortocircuito | ogni `&&`, `\|\|`, `and`, `or`, `??`, e le assegnazioni `&&=`, `\|\|=`, `??=` |

Non contano: `else`, `default`, `finally`, `try`, `return`, `break`, `continue`, `goto`, il semplice `?.`. Gli esempi di riferimento nei test dei plugin inclusi sono i criteri di accettazione: in C#, `if (x > 0) … else if (x < 0 && a && b || c) … return y ?? 2;` ha complessità 7.

### Complessità cognitiva

Implementa la specifica di G. Ann Campbell ([Cognitive Complexity: An Overview and Evaluation](https://doi.org/10.1145/3194164.3194186), TechDebt 2018):

| Regola | Dettaglio |
|---|---|
| **Incremento strutturale +1, più il livello di annidamento corrente** | `if`, ternario, `switch`/`match` (una volta per l'intera istruzione, non per caso), ogni ciclo, ogni `catch`. |
| **Incremento ibrido +1, senza maggiorazione per l'annidamento** | `else if`/`elif` ed `else`. |
| **Incremento fondamentale +1** | `goto`, `break`/`continue` verso un'etichetta, ogni **sequenza di operatori logici uguali** (`a && b && c` è +1; `a && b \|\| c` è +2; le parentesi non separano una sequenza), ogni **chiamata ricorsiva** diretta della funzione a sé stessa. |
| **Il livello di annidamento aumenta** | dentro il corpo delle strutture qui sopra, e dentro funzioni annidate e lambda: le loro strutture contano per la funzione che le contiene, con quel livello in più. |
| **Gratis** | `?.`, `??`, i blocchi `try` e `finally`, `return`, `break`/`continue` anticipati senza etichetta, semplici sequenze di istruzioni. |

Esempi di accettazione, dal documento originale e dai test di C# ([`plugins/csharp/test/metrics.test.ts`]({{tree-url}}/plugins/csharp/test/metrics.test.ts)): `sumOfPrimes` (due cicli annidati, un `if`, un `continue` con etichetta) vale 7, `getWords` (uno `switch` con quattro casi) vale 1, e la funzione `if / else if (… && && ||) / else` qui sopra vale 5. Porta questi esempi nel tuo linguaggio e verifica che il plugin restituisca gli stessi numeri.

### Conteggi di Halstead

```json
{ "distinctOperators": 18, "distinctOperands": 25, "totalOperators": 74, "totalOperands": 61 }
```

Percorri in ordine i token del file (o del `range` della funzione), esclusi commenti e spazi:

- **Operandi**: identificatori, letterali (numeri, stringhe, caratteri; una stringa semplice è un solo operando, mentre le espressioni dentro una stringa interpolata contano come token a sé), e le parole chiave che indicano valori: `this`, `self`, `super`, `base`, `true`, `false`, `null`, `nil`, `None`.
- **Operatori**: ogni altro token: parole chiave (`if`, `return`, `func`), operatori, punteggiatura, parentesi aperte.
- **Le parentesi chiuse** `)`, `]`, `}` si saltano: una coppia conta una volta, attraverso la parentesi aperta.
- I conteggi distinti confrontano il **testo** dei token: `x` usato tre volte è 1 operando distinto, 3 in totale.

Il core ricava vocabolario, lunghezza, volume, difficoltà, sforzo, tempo e bug attesi, e l'indice di manutenibilità di ogni funzione con `halstead` (dal suo volume, da `complexity` e da `ncloc`). Il conteggio lo fa `HalsteadCounter` in `@qualis/plugin-api`.

### Righe di codice e righe eseguibili

| Campo | Contenuto |
|---|---|
| `codeLines` | I numeri di riga ordinati che compongono `ncloc`, quindi `codeLines.length` è uguale a `ncloc`. |
| `executableLines` | Le righe che uno strumento di copertura per il linguaggio strumenterebbe: istruzioni, delimitatori del corpo delle funzioni dove lo strumento li conta, inizializzatori di campi e proprietà. Le dichiarazioni senza codice (interfacce, alias di tipo, membri astratti, import) non ne hanno. Un file di sole dichiarazioni restituisce `[]`. |

Quando il progetto ha report di copertura e l'utente mantiene `coverage.missingFiles: "uncovered"` (il valore predefinito), un file sorgente assente da tutti i report conta le sue `executableLines` come non coperte (o le sue `codeLines` quando `executableLines` manca). Restituire solo le righe che gli strumenti di copertura del linguaggio contano davvero mantiene equa la copertura di un progetto con file non testati.

### Token per le duplicazioni

```json
[{ "image": "func", "startLine": 3, "endLine": 3 }, { "image": "Load", "startLine": 3, "endLine": 3 }, { "image": "(", "startLine": 3, "endLine": 3 }]
```

Il core trova i cloni di tipo 1 (sequenze di token identiche, ignorando impaginazione e commenti) calcolando l'hash di finestre di `duplication.minTokens` token (predefinito 100) su tutti i file di produzione; un blocco viene riportato quando occupa anche `duplication.minLines` righe (predefinito 10). Vedi [Duplicazioni](duplications.html). Il plugin fornisce il flusso di token:

- ogni token nell'**ordine del sorgente**, con il testo esatto in `image` e le righe in cui inizia e finisce;
- **nessun** commento e nessuno spazio;
- **senza** le dichiarazioni di import del linguaggio (`import`, `using`, `package`, `#include`, `require` al primo livello, `use`): elenchi di import simili non sono duplicazione;
- non rinominare gli identificatori e non normalizzare i letterali: il core riporta solo copie esatte, e due file devono dare le stesse immagini per lo stesso codice.

### Diagnostica

`{ level: "error" | "warning" | "info", message }`, mostrata nel report con il percorso del file. Usa un avviso quando il file ha errori di sintassi e i risultati possono essere incompleti ("Syntax error near line 42; results for this file may be incomplete."), e un errore quando una singola regola è fallita su questo file ma il resto dell'analisi è valido.

## Invarianti

L'host valida lo schema, non il significato. Controlla questi punti nei tuoi test:

| Invariante | Perché |
|---|---|
| `ncloc ≤ lines`, `commentLines ≤ lines` | Altrimenti densità oltre il 100 %. |
| `codeLines.length == ncloc`, ogni valore in `1..lines` | Dimensione e copertura del codice nuovo si calcolano da `codeLines`. |
| `executableLines ⊆ codeLines` | Una riga senza codice non può essere eseguita. |
| `functions.length == measures.functions` | Totali e medie coincidono. |
| `complexity` == Σ `functions[].complexity` + decisioni fuori dalle funzioni | Il totale del file non viene contato due volte. |
| `functions[].complexity ≥ 1`, `cognitiveComplexity ≥ 0` | Ogni funzione ha almeno un percorso. |
| Intervalli dentro il contenuto, `start ≤ end` | Le segnalazioni fuori dal file non vengono mostrate, o finiscono sul codice sbagliato. |
| Il `ruleId` di ogni segnalazione è tra le `rules` della richiesta e non è soppresso | Altrimenti viene scartata con un avviso, o ricompaiono segnalazioni soppresse. |
| Stesso contenuto → stesso risultato | Le analisi si confrontano nel tempo; non dipendere da ora, casualità o ordine di iterazione. |

## Errori e che cosa vedono gli utenti

| Che cosa succede | Effetto |
|---|---|
| Manifest non valido, `apiVersion` non supportata, id di regola duplicato, due plugin con lo stesso id | L'analisi si ferma con un errore (codice di uscita 2). |
| Il comando non può partire | L'analisi si ferma: "Cannot start plugin …". |
| `prepare` solleva un'eccezione o risponde con un errore | Diagnostica di errore; **nessun file del plugin viene analizzato**. |
| `analyzeFile` solleva un'eccezione, risponde con un errore, supera il limite di tempo o restituisce un risultato non valido | Diagnostica di errore per quel file, e **il file viene escluso del tutto dal report**: nessuna segnalazione e nessuna misura. L'analisi prosegue e il suo codice di uscita non cambia. |
| Il processo termina o si blocca | Ogni richiesta in corso o successiva fallisce: tutti i file rimanenti del plugin vengono esclusi, ciascuno con una diagnostica di errore che comprende la fine di stderr. |
| Una riga su stdout che non è JSON | Diagnostica di avviso, riga ignorata. |
| Una segnalazione per una regola sconosciuta o disattivata | Segnalazione scartata, diagnostica di avviso. |

Quindi **non sollevare eccezioni per un problema in un solo file** quando puoi ancora misurarlo: interpretalo recuperando dagli errori, restituisci ciò che è affidabile e aggiungi una diagnostica di avviso. Esegui ogni regola nel suo `try`/`catch` e trasforma un'eccezione in una diagnostica `error`, come fa [`plugins/csharp/src/index.ts`]({{tree-url}}/plugins/csharp/src/index.ts), così una regola difettosa non toglie mai un file dalle misure. Solleva un'eccezione solo quando non puoi restituire nulla di affidabile.

## Configurazione e opzioni

Gli utenti attivano il plugin in `qualis.config.json` (vedi [Aggiungere plugin](add-plugins.html)); l'elenco `plugins` sostituisce quello predefinito:

```json title="qualis.config.json"
{
  "plugins": [
    "@qualis/plugin-typescript",
    { "module": "qualis-plugin-go", "options": { "goVersion": "1.23" } },
    { "command": "python3", "args": ["tools/qualis_python.py"], "cwd": "tools", "env": { "PYTHONUTF8": "1" }, "options": { "strict": true } }
  ],
  "rules": {
    "go:unchecked-error": "critical",
    "go:function-complexity": { "params": { "max": 15 }, "exclude": ["**/*_gen.go"] }
  }
}
```

| Voce | Campi |
|---|---|
| Nome del pacchetto | `"qualis-plugin-go"` |
| Modulo con opzioni | `module`, `options` |
| Comando | `command`, `args`, `cwd` (relativa alla radice del progetto), `env` (aggiunto all'ambiente di Qualis), `options` |

Le `options` arrivano al plugin solo in `prepare`. Tienile poche, da' a ciascuna un valore predefinito che funzioni, documentale nel README, e fai fallire `prepare` con l'errore `-32602` e un messaggio preciso quando una non è valida. Le impostazioni delle regole (`on`/`off`, gravità, `params`, `scope`, `exclude`) le risolve il core: il plugin vede sempre e solo l'elenco `rules` che ne risulta.

## Distribuzione

| Forma | Come la indicano gli utenti | Note |
|---|---|---|
| Pacchetto npm, nello stesso processo | `"qualis-plugin-go"` | `"type": "module"`, esportazione predefinita, `@qualis/plugin-api` come dipendenza (fuori da questo repository: `npm install @qualis/plugin-api@npm:{{npm-scope}}/qualis-plugin-api`). Distribuisci JavaScript compilato e gli eventuali file di grammatica o WebAssembly in `files`. |
| Pacchetto npm che avvia un processo | `"qualis-plugin-go"` | L'esportazione predefinita restituisce `{ command, args, env }`; l'host lo avvia e parla il protocollo. Controlla i prerequisiti nel modulo (come [`plugins/roslyn/src/index.ts`]({{tree-url}}/plugins/roslyn/src/index.ts) controlla .NET 10) e restituisci un plugin sostitutivo il cui `prepare` spiega che cosa manca, invece di fallire al caricamento. |
| Un programma nel repository | `{ "command": …, "args": […] }` | Non c'è nulla da installare, ma il progetto deve essere [attendibile](#security-and-trust). |

Chiama `qualis-plugin-<language>` un pacchetto pubblicato. Dichiara `engines.node` (Qualis richiede Node.js 20.19 o successivo; un plugin pubblicato distribuisce JavaScript, quindi funziona anche lì, mentre per eseguire direttamente i sorgenti TypeScript serve Node.js 22.18). Tieni la `version` del plugin nel manifest uguale a quella del pacchetto (i plugin inclusi la leggono da `package.json`), e aggiungi un README con linguaggi ed estensioni, opzioni, scelte sulle metriche per il linguaggio (che cosa conta come classe, punto di decisione, riga eseguibile) ed elenco delle regole. Un plugin donato a questo repository va in `plugins/<name>` con i suoi test (vedi [Contribuire](contributing.html)); le sue regole compaiono poi nel [catalogo delle regole](rules/index.html) generato.

## Sicurezza e attendibilità

Un plugin viene eseguito con i permessi di chi esegue `qualis`. Un repository che indica codice proprio come plugin potrebbe eseguire qualunque cosa sulla macchina che lo analizza, quindi l'host carica il codice fornito dal progetto **solo quando il progetto è attendibile**:

| Riferimento | Caricato senza attendibilità? |
|---|---|
| Nome di un pacchetto installato con la CLI (i plugin inclusi, o uno installato accanto) | Sì, risolto prima dall'installazione della CLI, quindi una copia in `node_modules` del progetto non può sostituirlo. |
| Nome di un pacchetto installato solo nel progetto analizzato | No. |
| Modulo indicato con un percorso (`./tools/plugin.js`) | No. |
| `command` | No, mai. |

L'attendibilità si dà con `qualis analyze --trust` (anche `qualis rules --trust`), con `QUALIS_TRUST=1`, o con un sì quando Qualis chiede in un terminale. Senza, l'analisi si ferma con "… runs only when the project is trusted". Quando il progetto contiene una propria copia di un plugin incluso, Qualis usa quella installata e aggiunge al report un avviso di sicurezza.

Che cosa significa per chi scrive plugin:

- Di' agli utenti nel README che il plugin richiede `--trust` quando viene indicato con un percorso o un comando, e come eseguirlo nella CI (`QUALIS_TRUST=1` in una pipeline che analizza il proprio repository).
- Tratta `content` e ogni file del progetto come **input non attendibile**: non valutare, importare o eseguire mai codice del progetto analizzato, e non eseguirne mai gli script di build, a meno che sia lo scopo documentato del plugin e un'opzione lo attivi.
- Non usare la rete durante un'analisi; le analisi devono funzionare offline e non devono inviare codice da nessuna parte.
- Scrivi solo in una cartella temporanea che crei e rimuovi tu, mai nel progetto.
- Leggi file solo sotto `baseDir`; il core rifiuta già i link simbolici che escono dal progetto, non seguirli tu.
- Limita il lavoro per file (ricorsione profonda, letterali enormi), così un file ostile non può bloccare il plugin oltre il limite di 2 minuti.

## Test e validazione

### 1. Test unitari su frammenti

Analizza stringhe di codice con tutte le regole attive e i loro parametri predefiniti, come fa [`plugins/csharp/test/helpers.ts`]({{tree-url}}/plugins/csharp/test/helpers.ts):

```ts title="test/helpers.ts"
import type { FileAnalysis } from "@qualis/plugin-api";
import createPlugin from "../src/index.js";

export async function analyzeSnippet(code: string, params: Record<string, Record<string, number | string | boolean>> = {}): Promise<FileAnalysis> {
  const plugin = await createPlugin(); // a default export that is the plugin object itself: use it as it is
  const rules = plugin.rules.map((r) => ({
    id: r.id,
    params: { ...Object.fromEntries((r.params ?? []).map((p) => [p.name, p.default])), ...params[r.id] },
  }));
  return plugin.analyzeFile({ file: { path: "snippet.go", absolutePath: "/virtual/snippet.go", language: "go" }, content: code, rules });
}
```

Copri almeno:

- **Gli esempi di ogni regola**: quello non conforme fa scattare la regola, quello conforme no ([`plugins/csharp/test/rules.test.ts`]({{tree-url}}/plugins/csharp/test/rules.test.ts), "rule examples").
- **I metadati delle regole**: almeno un riferimento `https://` per regola e una vera motivazione.
- **Le metriche rispetto a valori di riferimento**: gli esempi di complessità cognitiva del documento originale, i conteggi ciclomatici per costrutto, `lines`/`ncloc`/`commentLines` su un file con righe vuote, commenti a blocchi, commenti decorativi, una stringa multiriga, terminatori `\r\n`, e un file senza fine riga finale ([`plugins/csharp/test/metrics.test.ts`]({{tree-url}}/plugins/csharp/test/metrics.test.ts)).
- **Le posizioni**: una segnalazione dopo testo non ASCII (`"é"`, un'emoji) sulla stessa riga, per provare le colonne UTF-16.
- **Le soppressioni**: ogni direttiva, con e senza id di regole, con un motivo.
- **I parametri**: una soglia cambiata con `params` cambia il risultato.
- **Gli errori di sintassi**: un file rotto restituisce comunque le misure e una diagnostica di avviso.

### 2. Test del contratto attraverso l'host

Carica il plugin con lo stesso caricatore della CLI. `PluginLoader.load` di `@qualis/core` (fuori da questo repository: `npm install @qualis/core@npm:{{npm-scope}}/qualis-core`) valida il manifest, e con `validateModuleResults: true` valida ogni risultato con lo schema, per i moduli come per i processi:

```js title="contract.mjs"
import { PluginLoader } from "@qualis/core";

const log = { log: (level, message) => console.error(level, message) };
const plugin = await PluginLoader.load(
  { command: "python3", args: ["qualis_python.py"] }, // or "qualis-plugin-go", or { module: "./dist/index.js" }
  { baseDir: process.cwd(), trustProject: true, validateModuleResults: true, log },
);
try {
  const rules = plugin.manifest.rules.map((r) => ({ id: r.id, params: Object.fromEntries((r.params ?? []).map((p) => [p.name, p.default])) }));
  const file = { path: "sample.py", absolutePath: `${process.cwd()}/sample.py`, language: "python" };
  await plugin.prepare(process.cwd(), [file], rules, log);
  const result = await plugin.analyzeFile({ file, content: "try:\n    x()\nexcept:\n    pass\n", rules });
  console.log(result.issues.map((i) => i.ruleId), result.measures);
} finally {
  await plugin.dispose();
}
```

Un risultato non valido solleva un `PluginError` che elenca ogni violazione con il suo JSON pointer, per esempio `/issues/0/range/startColumn must be >= 1`.

### 3. Il controllo del contratto

`qualis plugin check <module>`, o `qualis plugin check --command <program> [args…]` per un plugin in un processo separato, carica il plugin come fa la CLI e, per ogni regola, ne analizza gli esempi: quello non conforme deve far scattare la regola (in un tipo di file qualsiasi del suo linguaggio), quello conforme no. Una regola che guarda più file li nomina nei suoi esempi: ciascuno inizia con un commento che contiene solo il percorso (`// order.ts`, `# order.rb`). Controlla ogni risultato con gli schemi e le [invarianti](#invariants) (misure coerenti, segnalazioni dentro il contenuto e delle regole attive, lo stesso risultato due volte), ed elenca ciò che ha trovato; una regola senza esempi è un avviso. Termina con 1 quando il plugin viola il contratto, quindi può essere usato nella tua CI. Esegue il plugin senza la domanda sull'attendibilità, perché sei tu a indicare il tuo codice; non usarlo su un plugin di cui non ti fidi. Controlla solo ciò che gli esempi mettono alla prova: il significato di una misura (se una riga di commento ha testo), le soppressioni e le posizioni dopo testo non ASCII spettano ai tuoi test. I plugin inclusi e gli esempi dei tutorial lo superano nei test di questo repository.

### 4. Prova rapida del protocollo

Per un plugin in un processo separato, controlla a mano lo scambio: una riga in ingresso, una in uscita, nient'altro su stdout.

```bash
printf '%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"apiVersion":1,"host":{"name":"test","version":"0"}}}' \
  '{"jsonrpc":"2.0","id":2,"method":"initialize","params":{"apiVersion":2,"host":{"name":"test","version":"0"}}}' \
  '{"jsonrpc":"2.0","id":3,"method":"nope"}' \
  '{"jsonrpc":"2.0","id":4,"method":"shutdown","params":{}}' \
  '{"jsonrpc":"2.0","method":"exit"}' | python3 qualis_python.py
```

Aspettati quattro righe: il manifest, l'errore `-32602`, l'errore `-32601` e `null`; poi il processo termina.

### 5. Dall'inizio alla fine su repository reali

```bash
qualis rules --trust                                       # the rules load, with their default state
qualis analyze --trust --strict-plugins --verbose --issues
qualis validate                                            # the report matches report.schema.json
```

`--strict-plugins` valida anche i risultati dei plugin nello stesso processo; `--verbose` stampa i tuoi log `debug` e `info`. Poi leggi `diagnostics` nel report: non ci devono essere `analysis failed` né voci `ignored`. Eseguilo su diversi progetti open source reali del linguaggio, tra cui uno grande (tempo per file ben sotto il limite) e uno con errori di sintassi, e confronta a mano alcuni file con gli strumenti del linguaggio: i conteggi delle righe con `cloc` o `scc`, la complessità con il linter più affermato, le righe eseguibili con il suo strumento di copertura.

## Lista di controllo prima del rilascio

- [ ] Manifest valido; id conformi agli schemi; estensioni in minuscolo.
- [ ] Ogni regola ha nome preciso, descrizione, motivazione con parole tue, almeno un riferimento autorevole ed esempi testati.
- [ ] `qualis plugin check` passa.
- [ ] Riportano solo le regole attive; le regole vengono saltate per i linguaggi che non elencano.
- [ ] Commenti di soppressione rispettati, in tutte e tre le forme.
- [ ] Posizioni da 1, colonne UTF-16, fine esclusa, righe `\r\n`/`\n`/`\r`.
- [ ] Tutte e otto le misure, più `functions` (con `halstead`), `halstead`, `codeLines`, `executableLines`, `cpdTokens`.
- [ ] Complessità ciclomatica e cognitiva riproducono gli esempi di riferimento; le [invarianti](#invariants) valgono.
- [ ] Un file con errori di sintassi viene misurato e riceve una diagnostica di avviso; l'eccezione di una regola diventa una diagnostica di errore.
- [ ] Solo messaggi del protocollo su stdout; errori come errori JSON-RPC; `apiVersion` non supportata rifiutata.
- [ ] Niente rete, nessuna esecuzione di codice del progetto, nessuna scrittura nel progetto.
- [ ] `qualis analyze --trust --strict-plugins` su repository reali: nessun `analysis failed`, nessuna segnalazione ignorata.
- [ ] README: linguaggi, estensioni, opzioni, scelte sulle metriche, elenco delle regole, requisito di attendibilità.
