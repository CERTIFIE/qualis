---
title: Modello di sicurezza
description: Che cosa Qualis esegue e legge quando analizza un repository, e come analizzare codice di cui non ti fidi.
source: ff328e2a5ffec498
---
Qualis legge un repository per misurarlo. Leggerlo non deve dare al repository il controllo della macchina, perché di solito il repository non è tuo e non puoi darlo per attendibile: una pull request da un fork, un progetto scaricato per valutarlo, una dipendenza da esaminare. Questa pagina dice che cosa fa Qualis per impostazione predefinita e che cosa permetti con `--trust`.

## Il codice del progetto analizzato viene eseguito solo se lo consideri attendibile

Cinque cose in un repository sono codice che Qualis potrebbe eseguire:

| Che cosa | Esempio in `qualis.config.json` | Senza attendibilità | Con attendibilità |
|---|---|---|---|
| I comandi [`tests.run`](coverage-and-tests.html#run-the-tests-before-the-analysis) | `"tests": { "run": "npm test" }` | Non eseguiti. Un avviso in `diagnostics` del report li elenca. | Eseguiti nella shell di sistema, dalla radice del progetto. |
| Plugin indicati con un percorso o un comando | `{ "module": "./tools/plugin.js" }`, `{ "command": "python3", "args": ["tools/plugin.py"] }` | L'analisi si ferma con un errore che nomina il plugin (codice di uscita 2). | Caricati o avviati. |
| Pacchetti di plugin installati nel progetto | `node_modules/@qualis/plugin-typescript` inserito nel repository, o un plugin elencato solo nelle dipendenze del progetto | Ignorati: i nomi dei pacchetti si risolvono solo dall'installazione di Qualis. Un pacchetto trovato solo nel progetto ferma l'analisi con un errore. | La cartella `node_modules` del progetto viene cercata per prima, come farebbe Node.js. |
| Una configurazione eseguibile dei linter | `eslint.config.js`, `oxlint.config.ts` | Non letta: le regole di Qualis che vi si sovrappongono non vengono eseguite, e un avviso lo dice (vedi [Decide il linter del progetto](configuration.html#the-projects-linter-decides)). | Il linter installato nel progetto ne calcola le regole. |
| La build di un progetto .NET, per le regole Roslyn | `Directory.Build.props`/`.targets`, target e funzioni di proprietà del `.csproj`, feed di `nuget.config` e file di build dei loro pacchetti, generatori di sorgenti | Il pacchetto di regole Roslyn non parte: eseguirebbe `dotnet restore` e caricherebbe i progetti con MSBuild, che esegue tutto questo. Al suo posto vengono eseguite le regole sintattiche per C#, e un avviso lo dice. | `dotnet restore` e MSBuild caricano i progetti, e le regole Roslyn vengono eseguite. |

I plugin inclusi e quelli installati accanto alla CLI non richiedono attendibilità per essere caricati, ma un plugin incluso che dovrebbe compilare il progetto (Roslyn) lo compila solo se il progetto è attendibile. Un plugin sa se il progetto è attendibile quando viene creato (`PluginFactoryContext.trustProject` in `@qualis/plugin-api`), e in caso contrario non deve eseguire il codice del progetto.

RuboCop e Brakeman, eseguiti dai pacchetti per Ruby, leggono soltanto il codice del progetto e non richiedono fiducia: sono eseguiti fuori dal progetto, senza i suoi `.rubocop.yml` e `config/brakeman.yml`, che possono indicare codice da caricare.

Puoi considerare attendibile un progetto in uno di tre modi:

- `qualis analyze --trust` (anche `qualis rules --trust`);
- la variabile d'ambiente `QUALIS_TRUST=1`, per esempio in una pipeline che compila solo i tuoi rami;
- in un terminale, Qualis chiede prima di eseguire qualunque cosa indicata dalla configurazione, di compilare il progetto o di leggere una configurazione eseguibile dei linter, e la elenca esattamente, tra virgolette e con i caratteri di controllo mostrati come sequenze di escape (`\x1b`), così il testo non può nascondere una parte di sé. In una pipeline (`CI` impostata) o quando l'input non è un terminale nessuno può rispondere, quindi il progetto non è attendibile. Lo stesso vale quando l'input finisce prima della risposta (Ctrl+D): il progetto non è attendibile e non viene ricordato nulla.

La risposta data in un terminale viene ricordata per quella cartella, con il suo percorso reale, nel tuo `qualis.config.json`: `~/.config/qualis/` (`$XDG_CONFIG_HOME/qualis/` quando è impostata a un percorso assoluto, `%APPDATA%\qualis\` su Windows), che solo tu puoi leggere. Vale finché resta uguale ciò che verrebbe eseguito: quando cambia un comando `tests.run`, un plugin o il suo codice, una build o il contenuto di una configurazione eseguibile dei linter, Qualis chiede di nuovo. `qualis trust list` mostra le risposte ricordate e `qualis trust revoke [dir]` ne dimentica una. `--trust` e `QUALIS_TRUST=1` valgono per una sola esecuzione e non ricordano nulla.

Il codice di un plugin è la sua cartella, o il suo pacchetto quando sopra c'è un `package.json`, i file e le cartelle del progetto che il suo codice nomina con un percorso relativo (`"../shared/x.js"`) e i pacchetti che importa, con i loro. Conta anche la copia di un plugin incluso presente nel progetto, perché un progetto attendibile la carica per prima. Tieni un plugin in una cartella sua: nella radice del progetto conta ogni file, quindi ogni modifica fa ripetere la domanda. Quando il codice non può essere letto per intero, Qualis chiede ogni volta e dice che la risposta non viene ricordata: un comando che non nomina alcun file (`python3 -m plugin`), un link o un import che esce dalla cartella analizzata, oppure più di 10.000 file o 128 MB.

Due cose che la risposta ricordata non segue, quindi esaminale quando aggiorni un repository che hai considerato attendibile:

- **Gli script dietro un comando `tests.run`** e i file importati da una configurazione eseguibile dei linter: per `npm test` conta il testo del comando, non lo script `test` di `package.json` né i test che esegue.
- **Il codice che un plugin trova con un nome calcolato** fuori dalla sua cartella: un percorso composto durante l'esecuzione, un pacchetto non nominato in un `import` o `require`.

L'attendibilità non viene mai letta dal repository analizzato: una chiave `trust` nel `qualis.config.json` di un progetto rende non valida la configurazione, e l'analisi si ferma.

I comandi che passi tu con `--run-tests <command>` vengono sempre eseguiti: vengono da te, non dal repository. `--no-run-tests` salta comunque ogni comando.

## Vieni avvisato ogni volta

Qualis non ti protegge mai in silenzio: ogni volta che rifiuta qualcosa del repository, lo dice.

- Ogni caso qui sopra, e ogni link saltato descritto più sotto, è un **avviso di sicurezza** in `diagnostics` del report (`"source": "security"`, con il file quando c'è).
- La CLI stampa questi avvisi su stderr dopo l'analisi, anche con `--quiet`, e il riepilogo li conta. In GitHub Actions ciascuno è anche un'annotazione `::warning`, mostrata nell'esecuzione e nella pull request.
- Un plugin rifiutato ferma l'analisi con un errore che lo nomina (codice di uscita 2), in GitHub Actions anche come annotazione `::error`.
- Una copia di un plugin incluso trovata nel progetto (per esempio un `node_modules/@qualis/plugin-typescript` inserito nel repository) non viene caricata e viene segnalata: la copia di un plugin in un repository può eseguire qualunque codice, quindi controlla da dove viene.
- Qualis UI mostra gli avvisi di sicurezza in cima alla panoramica del progetto.

## La configurazione git del repository non esegue nulla

Qualis esegue `git` per elencare i file, trovare il codice nuovo e descrivere la revisione. Il `.git/config` di una cartella fa parte di ciò che analizzi, non della tua macchina: un archivio scaricato o un'area di lavoro condivisa può impostare `core.fsmonitor`, driver di filtro (`filter.<name>.clean`, `process`), driver di diff (`textconv`, `diff.external`), hook o il trasporto di un clone parziale, che git eseguirebbe. Ogni chiamata a git di Qualis, nell'analisi e nella UI web, li sostituisce, legge un sottomodulo solo dal suo commit, non scarica nulla e non scambia per un repository una cartella del progetto disposta come una cartella git, quindi nessuno di essi viene eseguito; quando un driver non può essere disattivato (il suo nome contiene `=`), git non viene usato per quella cartella. Inoltre `git` viene cercato solo in `PATH`, mai nella cartella analizzata (su Windows, altrimenti, verrebbe eseguito un `git.exe` inserito nel progetto).

## I file fuori dal progetto non vengono mai letti né scritti

L'analisi legge solo file normali dentro la cartella analizzata. Un link simbolico viene seguito solo quando anche la sua destinazione è dentro la cartella; un link che ne esce (verso `~/.ssh/id_rsa`, verso `/proc/self/environ` con i segreti della pipeline) viene saltato con un avviso di sicurezza, così il suo contenuto non può arrivare nel report, nemmeno con `--include-sources`. I report di copertura, test e linter trovati dalla configurazione seguono la stessa regola, e anche i percorsi dei file scritti in quei report devono essere dentro il progetto.

La scrittura segue la stessa regola per un progetto non attendibile. La cartella di output della sua configurazione (`output.dir`), una cartella `.qualis` o `.qualis/history` inserita nel repository come link e `dependencies.cacheDir` devono portare dentro il progetto:

- una cartella di output che porta fuori ferma l'analisi prima che venga scritto qualcosa (codice di uscita 2): scegli tu la cartella con `--output <dir>`, o passa `--trust`;
- una cartella di cache che porta fuori viene sostituita da quella predefinita, con un avviso di sicurezza.

## Che cosa invia il controllo delle dipendenze

Il [controllo delle dipendenze](dependencies.html) invia nomi e versioni dei pacchetti a OSV.dev, al GitHub Advisory Database e a NVD. I pacchetti che vengono da un registro privato non vengono mai inviati: quelli il cui URL `resolved` nel lockfile non è il registro npm pubblico, e quelli il cui scope (o l'intera cartella) è indirizzato a un altro registro da `.npmrc` o `.yarnrc.yml`. Una nota li elenca. Imposta `dependencies.privatePackages` a `"check"` per inviarli comunque, elenca altri nomi in `dependencies.exclude`, o disattiva il controllo con `--no-dependencies`.

- Il token GitHub (`GITHUB_TOKEN`, `GH_TOKEN`, `QUALIS_GITHUB_TOKEN`) viene inviato solo all'API di GitHub: un link di paginazione che punta a un altro host non viene seguito. Un token rifiutato da GitHub viene scartato per quell'esecuzione, con un avviso, e si usa l'API anonima.
- Il testo degli avvisi di vulnerabilità viene mostrato come testo semplice (le sequenze di escape del terminale vengono rimosse), e si mantengono solo i link `https://`.

## Analizzare le pull request nella CI

- Esegui l'analisi in un job senza segreti e con un token di sola lettura, con `on: pull_request` su GitHub. Non fare mai il checkout del codice della pull request in un workflow `pull_request_target` o in un job che contiene segreti: la build e i test della pull request ne eseguono il codice, qualunque cosa faccia Qualis.
- Esegui i test in un passo a parte, con i comandi del tuo workflow, e dai i report a Qualis (`--tests`, `--coverage`). Non fare affidamento su `tests.run` della configurazione della pull request: un fork può cambiarla. Non impostare `--trust` o `QUALIS_TRUST` per le pull request da fork.
- Installa la CLI dalla pipeline (con una versione fissata) e non dal lockfile della pull request, quando questa può venire da un fork: `npm ci` sul lockfile di un fork esegue già codice scelto dal fork.
- `--include-sources` copia nel report i file analizzati. Pubblica questi report solo dove il codice sorgente può essere letto.

## La UI web

Qualis UI non ha login: mostra i progetti delle sue cartelle, con il loro codice, a chiunque possa raggiungerla. Non scrive nulla. Quindi:

- È in ascolto su `127.0.0.1` per impostazione predefinita (`qualis-ui start`, `pnpm ui`). Metterla in ascolto su un altro indirizzo (`--host 0.0.0.0`, `QUALIS_HOST`) dà lo stesso accesso a tutti sulla rete.
- Risponde solo alle richieste per `localhost`, un indirizzo di loopback o IP, o un nome elencato in `QUALIS_ALLOWED_HOSTS`. Questo blocca il DNS rebinding, in cui una pagina web fa puntare il proprio nome al tuo computer per leggere la UI.
- Le richieste diverse dalla lettura devono venire dall'origine della UI stessa, quindi un'altra pagina web non può inviarle (cross-site request forgery).
- Esegue solo i propri script (una Content-Security-Policy con un nonce per richiesta). I documenti delle [evidenze di conformità](compliance-evidence.html) vengono dal progetto, quindi sono mostrati in un riquadro che non esegue script e non carica nulla.
- Le sue pagine non possono essere incorniciate da un altro sito.
- `pnpm ui` in una copia del repository ricompila la UI quando i sorgenti sono più recenti della build, così non viene servita una vecchia build senza queste protezioni.

Dietro un reverse proxy o con un nome host proprio (l'immagine Docker su un server), imposta `QUALIS_ALLOWED_HOSTS` a quel nome, e proteggi la UI con l'autenticazione del proxy se può raggiungerla qualcun altro oltre a te.

## Limiti

Le regole di sicurezza sono sintattiche: trovano chiamate e schemi pericolosi, senza seguire i dati da dove entrano nel programma a dove vengono usati. Una valutazione di sicurezza A significa che nessuno di questi schemi è stato trovato, non che il codice sia sicuro. Quando la sicurezza è importante, usa anche uno strumento SAST dedicato.

## Segnalare una vulnerabilità

Vedi [SECURITY.md](https://github.com/CERTIFIE/qualis/blob/main/SECURITY.md).
