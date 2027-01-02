---
title: Configurazione
description: Il file qualis.config.json: file, plugin, regole, report, codice nuovo, quality gate e output.
source: cb008c5ea880f786
---
Qualis legge `qualis.config.json` (o `.qualis.json`) dalla radice del progetto. Ogni campo è facoltativo; `qualis init` scrive un file di partenza. Il file è validato con [config.schema.json](schemas/config.schema.json), e un file non valido ferma l'analisi con codice di uscita 2.

```json title="qualis.config.json"
{
  "$schema": "{{site-url}}schemas/config.schema.json",
  "project": { "key": "shop", "name": "Shop" },
  "exclude": ["**/generated/**"],
  "coverage": { "reports": ["coverage/lcov.info"] },
  "tests": { "run": "npm test", "reports": ["reports/junit.xml"] },
  "newCode": { "reference": "auto" },
  "rules": {
    "typescript:strict-equality": "off",
    "typescript:cognitive-complexity": { "params": { "max": 20 } }
  },
  "output": { "dir": ".qualis", "formats": ["json", "sarif"] }
}
```

## Di che cosa è fatto un progetto

Qualis guarda i pacchetti, i file e il codice, esclusi i test, e dà al progetto i tag che gli spettano. Sono nel report, nel terminale e nell'[interfaccia web](web-ui.html); una soluzione ha quelli di tutti i suoi progetti.

| Tag | Quando |
|---|---|
| `frontend` | Pagine e stili: un framework per le pagine come React o Blazor, viste (`.cshtml`, `.erb`, `.tsx`…), fogli di stile. |
| `backend` | Un server: Express, Fastify, NestJS, ASP.NET Core, Rails e simili, route di Next.js, un `createServer()`. |
| `api` | Un backend che possono chiamare anche programmi di altri, e non solo le sue pagine. Basta una di queste cose: legge la chiave API di chi chiama, dà token ad altre applicazioni, riceve webhook o risponde alle pagine di qualsiasi sito. Una descrizione OpenAPI conta solo insieme a indirizzi con la versione (`/v1/…`), perché molti server descrivono le loro funzioni per le proprie pagine. |
| `database` | Un driver o un ORM, migrazioni, uno schema o file `.sql`. |

Le regole di sicurezza sulle API non dipendono dai tag: valgono per ogni server. Chi chiama un'API non è sempre scritto nel codice: quando un tag manca o è sbagliato, impostali tutti a mano. L'elenco sostituisce quello che Qualis trova, e `[]` significa nessuno:

```json
{ "project": { "tags": ["backend", "api", "database"] } }
```

## Più progetti

In una cartella che contiene più progetti (un monorepo con workspace, una soluzione .NET con più `.csproj`), il file della radice dice come analizzarla. Vedi [Più progetti in una cartella](several-projects.html).

| Campo | Significato |
|---|---|
| `layout` | `"project"`: un solo report per tutta la cartella. `"solution"`: un report per ogni progetto rilevato. |
| `solution.name` | Nome della soluzione (predefinito: il `.sln`, il nome nel `package.json` della radice, o il nome della cartella). |
| `solution.projects` | Cartelle membro o glob relativi alla radice (`packages/*`, `!packages/docs`); predefinito: i progetti rilevati. Una sezione `solution` implica `"layout": "solution"`. |
| `extends` | `false` nel file di un membro: ignora le impostazioni della radice. Altrimenti un membro usa la configurazione della radice, con le proprie modifiche sopra. |

## File

| Campo | Predefinito | Significato |
|---|---|---|
| `include` | `["**/*"]` | Modelli glob dei file da analizzare, relativi alla radice del progetto. |
| `exclude` | `[]` | Altri modelli da saltare. |
| `respectGitignore` | `true` | Dentro una cartella di lavoro git si considerano solo i file tracciati o non ignorati da git. |

Questi modelli sono sempre esclusi: `node_modules`, `.git`, `.qualis`, `dist`, `out`, `obj`, `*.min.js`, `*.Designer.cs`, `*.g.cs`, `*.g.i.cs`, `vendor/bundle`, `db/schema.rb`. I file oltre 2 MB sono saltati ed elencati nella diagnostica del report. Un file è analizzato solo se un plugin gestisce la sua estensione.

Le cartelle di nome `bin`, `build` e `coverage` possono contenere sorgenti oppure ciò che scrivono gli strumenti, quindi Qualis le valuta una per una. Analizza la cartella quando git traccia dei file al suo interno, o quando non si trova nella radice del progetto né accanto a un manifesto (`package.json`, `*.csproj`, `Gemfile`…), come `src/coverage`. Fuori da git vale solo il secondo caso. In queste cartelle le source map, gli assembly (`*.dll`) e i report di copertura (`lcov.info`…) indicano un output: ciò che sta accanto o sotto di loro viene saltato, anche quando è nel repository. Per saltare un altro output che tieni in git, come un bundle senza source map, aggiungilo a `exclude`.

### Codice di test

`tests.sources` elenca i modelli glob del codice di test. I file di test sono analizzati ed elencati nel report (`"test": true`), ma restano fuori dalle misure di dimensione, complessità, duplicazione e copertura, e le loro linee non contano nel rapporto di debito. La loro dimensione è riportata a parte in `measures.overall.testCode`.

| Campo | Predefinito | Significato |
|---|---|---|
| `tests.sources` | `**/*.test.*`, `**/*.spec.*`, `**/*.cy.*`, `**/__tests__/**`, `**/__mocks__/**`, `**/test/**`, `**/tests/**`, `**/e2e/**`, `**/cypress/**`, `**/*.Tests/**`, `**/*.UnitTests/**`, `**/*.IntegrationTests/**`, `**/*Tests.cs`, `**/spec/**/*.rb`, `**/*_spec.rb`, `**/*_test.rb` | Modelli del codice di test. Sostituisce l'elenco predefinito; `[]` tratta ogni file come codice di produzione. |

I valori predefiniti lasciano fuori cartelle come `testing/`, che possono contenere funzioni di supporto ai test ma anche codice di produzione (una pagina di documentazione, una libreria `*.Testing` distribuita agli utenti). Aggiungile quando sono codice di test:

```json
{ "tests": { "sources": ["**/*.test.*", "**/tests/**", "packages/indexer/src/testing/**"] } }
```


Ogni regola ha un **ambito**: `main` (codice di produzione), `test` (codice di test) o `all`. Le regole che non ne dichiarano uno si applicano a tutto il codice quando riportano bug, altrimenti solo al codice di produzione: convenzioni sui nomi, limiti di complessità e hotspot di sicurezza hanno raramente senso nei test, mentre un bug in un test rende sbagliato il test. Le segnalazioni nel codice di test contano nei totali e nelle valutazioni come le altre. Il catalogo delle regole mostra l'ambito di ciascuna; `scope` nella configurazione della regola lo cambia.

## Plugin

`plugins` elenca i plugin da caricare e sostituisce l'elenco predefinito. Vedi [Aggiungere plugin](add-plugins.html) per i plugin inclusi, le loro opzioni e come aggiungerne altri.

## Regole

Ogni chiave di `rules` è l'id di una regola. Il valore è uno di questi:

| Valore | Effetto |
|---|---|
| `"off"` | Disattiva la regola. |
| `"on"` | Attiva la regola con la sua gravità predefinita. |
| `"blocker"` … `"info"` | Attiva la regola con questa gravità. |
| `{ "enabled", "severity", "params", "exclude", "scope" }` | Forma completa: `params` imposta i parametri della regola, `exclude` elenca i modelli glob dei file a cui la regola non si applica, `scope` (`main`, `test` o `all`) il codice a cui si applica (vedi [Codice di test](#test-code)). |

```json
{
  "rules": {
    "csharp:no-hardcoded-credentials": { "exclude": ["samples/**"] },
    "typescript:no-unsafe-html-sink": { "scope": "all" },
    "typescript:too-many-parameters": { "severity": "minor", "params": { "max": 5 } }
  }
}
```

Gli id di regola e i parametri sconosciuti sono riportati come avvisi nella diagnostica del report. Le regole dei report importati (`external:<tool>:<rule>`, vedi [Segnalazioni esterne](external-issues.html)) accettano le stesse impostazioni, tranne `params`. Il [catalogo delle regole](rules/index.html) elenca ogni regola con i suoi parametri.

Alcune regole sono disattivate in modo predefinito, perché la loro utilità dipende dal progetto: i testi scritti molte volte (`typescript:repeated-text`, `csharp:repeated-text`, `ruby:repeated-text`), i numeri senza nome (`eslint:no-magic-numbers`, `eslint:ts-no-magic-numbers`, `csharp:magic-number`, `ruby:magic-number`), l'output sulla console (`eslint:no-console`, `csharp:console-output`), gli header di sicurezza che un server non invia (`typescript:missing-security-headers`, `csharp:missing-security-headers`) e jQuery dove basta il linguaggio (`typescript:jquery-native-equivalent`). Si attivano con `"on"`, o con i parametri:

```json
{
  "rules": {
    "csharp:magic-number": "on",
    "typescript:repeated-text": { "enabled": true, "params": { "max": 5 } }
  }
}
```

Alcune regole dei pacchetti di regole **sostituiscono** una regola equivalente di Qualis: per esempio `roslyn:ca5351` sostituisce `csharp:no-weak-hash`, e `eslint:no-eval` sostituisce `typescript:no-eval`. La regola sostituita non viene eseguita finché quella che la sostituisce è attiva e il suo pacchetto si è potuto eseguire (un pacchetto Roslyn senza .NET lascia al loro posto le regole C#). Scrivere la regola sostituita in `rules` le mantiene entrambe. La diagnostica del report elenca ogni sostituzione.

### Decide il linter del progetto

Una squadra che ha configurato un linter ha scelto le proprie regole. Quando il progetto analizzato ha una configurazione di ESLint, Oxlint o degli analizzatori .NET, ogni regola di Qualis che rileva lo stesso problema di una delle loro segue l'impostazione del linter, a meno che `rules` non la imposti:

| Il linter imposta la regola equivalente a | La regola di Qualis |
|---|---|
| `off` (ESLint `0`, Oxlint `allow`, .NET `none` o `silent`) | Non viene eseguita. |
| `error` (ESLint `2`, Oxlint `deny`, .NET `error`) | Viene eseguita, con gravità `major` o la propria se più alta. |
| `warn` (ESLint `1`, .NET `warning`) | Viene eseguita, con gravità `minor` o la propria se più bassa. |
| .NET `suggestion` | Viene eseguita, con gravità `info`. |
| Nulla | Mantiene i suoi valori predefiniti. |

Una regola di Qualis disattivata per impostazione predefinita viene eseguita quando il linter attiva la sua equivalente. Quando una regola ha più equivalenti (`no-unused-vars` e `@typescript-eslint/no-unused-vars`), prevale l'impostazione più alta. La pagina di ogni regola nel [catalogo delle regole](rules/index.html) ne elenca le equivalenti, e un valore in `rules` prevale sempre sul linter.

Qualis cerca questi file nella cartella del progetto:

| Linter | Letto senza eseguire codice | Letto solo quando il progetto è [attendibile](security.html) |
|---|---|---|
| ESLint | `.eslintrc.json`, `.eslintrc`, `eslintConfig` nel `package.json` (le `rules` che impostano) | `eslint.config.js` (`.mjs`, `.cjs`, `.ts`, `.mts`, `.cts`), `.eslintrc.js`, `.eslintrc.cjs`: l'ESLint installato nel progetto ne calcola le regole, preset compresi |
| Oxlint | `.oxlintrc.json` | `oxlint.config.ts` (e `.js`, `.mjs`…): `oxlint --print-config` del progetto |
| Analizzatori .NET | `dotnet_diagnostic.<id>.severity` in `.editorconfig`, poi `.globalconfig` | |

Quando il progetto non è attendibile, o una configurazione non si può leggere, Qualis non ne conosce le impostazioni: le regole di Qualis che vi si sovrappongono non sono eseguite, e un avviso nella diagnostica del report dice quante. Esegui con `--trust`, oppure importa il report del linter stesso con [`--external`](external-issues.html).

### Sopprimere una segnalazione

Quando una segnalazione è un'eccezione voluta, scrivi una direttiva in un commento, con il motivo dopo `--`:

```ts
// qualis-ignore-next-line typescript:no-weak-hash -- ETag only, not a security use
const etag = createHash("md5").update(body).digest("hex");

const data = eval(trusted); // qualis-ignore-line typescript:no-eval -- input built above
```

| Direttiva | Ambito |
|---|---|
| `qualis-ignore-line [rule-id …]` | La linea del commento. |
| `qualis-ignore-next-line [rule-id …]` | La linea dopo il commento. |
| `qualis-ignore-file [rule-id …]` | L'intero file. |

Senza id di regole, la direttiva vale per tutte. È meglio indicare l'id della regola, così i nuovi problemi sulla stessa linea sono comunque riportati.

## Report

| Campo | Significato |
|---|---|
| `coverage.reports` | Modelli glob dei file LCOV, Cobertura XML, OpenCover XML, JaCoCo XML, Clover XML o dei profili di copertura Go. Vedi [Copertura e test](coverage-and-tests.html). |
| `coverage.missingFiles` | `"uncovered"` (predefinito) conta come non coperti i file sorgente che nessun report nomina, per i linguaggi presenti nei report; `"ignore"` li esclude. |
| `coverage.exclude` | File da cui non ci si aspetta copertura, oltre al codice di test (predefinito: i file `*.d.ts` e `*.config.*`). Sostituisce l'elenco predefinito. |
| `tests.run` | Riga di comando, o elenco di righe, eseguita nella shell di sistema dalla radice del progetto prima dell'analisi, per esempio `"dotnet test --logger trx"` o `["npm test", "pytest --junitxml=reports/pytest.xml"]`. Un comando che fallisce è un avviso; l'analisi prosegue. Eseguita solo quando il progetto è attendibile (`--trust`, vedi [Modello di sicurezza](security.html)). Vedi [Eseguire i test prima dell'analisi](coverage-and-tests.html#run-the-tests-before-the-analysis). |
| `tests.timeoutMinutes` | Limite di tempo di ogni comando di `tests.run`, in minuti (predefinito 60). Un comando ancora in esecuzione a quel punto è fermato con tutti i processi che ha avviato e riportato come avviso; l'analisi prosegue. |
| `tests.reports` | Modelli glob dei file JUnit XML o TRX di Visual Studio. |
| `externalIssues.reports` | Modelli glob dei report SARIF 2.1.0 o ESLint JSON di altri linter e analizzatori. Vedi [Segnalazioni esterne](external-issues.html). |
| `externalIssues.types` | Tipo di segnalazione per id di regola esterna (`external:<tool>:<rule>`, `*` corrisponde a qualunque testo). Predefinito: code smell, o hotspot di sicurezza per le regole che lo strumento etichetta come sicurezza. |
| `externalIssues.dotnetErrorLogs` | Legge il log degli errori di compilazione (SARIF) di ogni `.csproj` e `.vbproj` per i file di quel progetto (predefinito `true`). Vedi [Log degli errori di compilazione .NET](external-issues.html#net-build-error-logs). |
| `externalIssues.effortMinutes` | Sforzo di correzione di una segnalazione esterna, in minuti (predefinito 5). |
| `dependencies.enabled` | Controlla se le versioni fissate dei pacchetti hanno vulnerabilità note (predefinito `true`). Vedi [Dipendenze vulnerabili](dependencies.html). |
| `dependencies.sources` | Banche dati di avvisi: una o più fra `osv`, `github`, `nvd` (predefinito tutte e tre). |
| `dependencies.offline` | Usa solo la cache degli avvisi (predefinito `false`). |
| `dependencies.cacheDir`, `dependencies.cacheHours` | Cartella di cache (predefinita quella dell'utente; `null` la disattiva) e durata di una risposta (predefinita 24 ore). Per un progetto non attendibile, una cartella fuori dal progetto è sostituita da quella predefinita. |
| `dependencies.privatePackages` | `skip` (predefinito): i pacchetti di un registry privato non sono inviati alle banche dati e sono elencati in una nota; `check`: invia anche quelli. |
| `dependencies.timeoutSeconds` | Limite di tempo di ogni fonte (predefinito 120). |
| `dependencies.exclude` | Nomi di pacchetti (glob) mai inviati alle fonti. |
| `dependencies.ignore` | Vulnerabilità accettate: `{ "id", "reason", "package"?, "until"? }`. |

Le opzioni della riga di comando `--coverage`, `--tests`, `--run-tests` ed `--external` sostituiscono questi elenchi; `--no-run-tests` salta `tests.run`.

## Codice nuovo

`newCode.reference` imposta il riferimento git con cui si confronta il codice nuovo: `"auto"` (predefinito), un ramo, un tag o un commit come `"origin/main"`, oppure `null` per disattivarne il rilevamento. Vedi [Codice nuovo](new-code.html).

## Duplicazioni

| Campo | Predefinito | Significato |
|---|---|---|
| `duplication.enabled` | `true` | Attiva o disattiva il rilevamento delle duplicazioni. |
| `duplication.minTokens` | `100` | Lunghezza minima di un blocco duplicato, in token. |
| `duplication.minLines` | `10` | Numero minimo di linee su cui un blocco deve estendersi. |
| `duplication.exclude` | `[]` | File analizzati ma non controllati per le duplicazioni. |

## Quality gate e valutazioni

`qualityGate` definisce il gate (vedi [Quality gate](quality-gate.html)). `ratings.developmentCostMinutesPerLine` (predefinito 30) e `ratings.maintainabilityThresholds` (predefinito `[5, 10, 20, 50]`) regolano la valutazione della manutenibilità (vedi [Valutazioni e debito tecnico](ratings.html)).

## Soglie

Ogni soglia che Qualis applica per impostazione predefinita, e dove cambiarla. I valori predefiniti seguono quelli usati dalla maggior parte degli strumenti di analisi del codice.

| Soglia | Predefinito | Si cambia con |
|---|---|---|
| Complessità cognitiva di una funzione | 15 | `rules["typescript:cognitive-complexity"].params.max`, `rules["csharp:cognitive-complexity"].params.max`, `rules["ruby:cognitive-complexity"].params.max` |
| Complessità ciclomatica di una funzione (regola disattivata per impostazione predefinita) | 10 | `rules["typescript:function-complexity"].params.max`, `rules["csharp:function-complexity"].params.max`, `rules["ruby:function-complexity"].params.max` |
| Parametri di una funzione | 7 | `rules["typescript:too-many-parameters"].params.max`, `rules["csharp:too-many-parameters"].params.max`, `rules["ruby:too-many-parameters"].params.max` |
| Linee di codice di un file | 1000 | `rules["typescript:file-too-long"].params.max`, `rules["csharp:file-too-long"].params.max`, `rules["ruby:file-too-long"].params.max` |
| Blocco duplicato | 100 token, 10 linee | `duplication.minTokens`, `duplication.minLines` |
| Valutazione della manutenibilità: limiti del rapporto di debito per A, B, C, D | 5, 10, 20, 50 % | `ratings.maintainabilityThresholds` |
| Costo di sviluppo di una linea, per il rapporto di debito | 30 min | `ratings.developmentCostMinutesPerLine` |
| Quality gate sul codice nuovo | 0 segnalazioni nuove, 0 hotspot di sicurezza nuovi, copertura ≥ 80%, linee duplicate ≤ 3% | `qualityGate` |
| Quality gate sull'intero progetto | valutazione della sicurezza C o migliore, 0 test falliti, 0 file non analizzati | `qualityGate` |

Un test del repository verifica questa tabella con i valori predefiniti del codice.

## Output

| Campo | Predefinito | Significato |
|---|---|---|
| `output.dir` | `.qualis` | Cartella dei report, relativa alla radice del progetto. |
| `output.formats` | `["json"]` | `json` scrive `report.json`, `sarif` scrive `report.sarif`. |
| `output.includeSources` | `false` | Incorpora il contenuto dei file in `report.json`, per i visualizzatori che non hanno accesso ai sorgenti. |
| `output.history` | `20` | Analisi conservate in `<dir>/history`, compresa l'ultima; `0` disattiva la cronologia. |
