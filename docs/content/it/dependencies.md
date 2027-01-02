---
title: Dipendenze vulnerabili
description: Controlla le versioni dei pacchetti nei lockfile con OSV.dev, il GitHub Advisory Database e NIST NVD.
source: ff7d0f92ee872f18
---
`qualis analyze` legge le versioni dei pacchetti fissate dal progetto e controlla ciascuna su tre banche dati pubbliche di avvisi. Ogni vulnerabilità trovata è una segnalazione di tipo **vulnerabilità** sulla linea del lockfile (o del file di progetto) che dichiara la versione, quindi conta nella valutazione della sicurezza, nel quality gate, nel report, in SARIF e nella UI web. La scheda **Dipendenze** della UI le elenca con le versioni colpite e quelle corrette.

## Che cosa viene letto

| Ecosistema | Manifesti (dal più preciso) |
| --- | --- |
| npm | `package-lock.json`, `npm-shrinkwrap.json`, `pnpm-lock.yaml` (da v5 a v9), `yarn.lock` (classic e Berry) |
| NuGet | `packages.lock.json`; `obj/project.assets.json` dopo `dotnet restore` (compresi i pacchetti transitivi); altrimenti le versioni `PackageReference` di `*.csproj`/`*.fsproj`/`*.vbproj` con `Directory.Packages.props`; `packages.config` |
| RubyGems | `Gemfile.lock` (o `gems.locked`) |

Un progetto membro di un workspace npm, pnpm o yarn di solito non ha un proprio lockfile: Qualis lo cerca allora nelle cartelle superiori, fino alla radice del workspace (una cartella con `workspaces` nel suo `package.json` o un `pnpm-workspace.yaml`) e mai sopra la cartella di lavoro git, e ne legge solo i pacchetti usati da questo progetto: le sue dipendenze, quelle dei pacchetti del workspace da cui dipende, e le loro, in modo transitivo. Le segnalazioni sono poi poste sul `package.json` del progetto, sulla linea della dipendenza diretta che porta con sé il pacchetto.

I collegamenti, i membri del workspace, le dipendenze `file:` e quelle da git non sono pacchetti pubblicati e vengono saltati. Nient'altro è saltato in silenzio: un `package.json` senza lockfile, un `Gemfile` senza `Gemfile.lock`, un intervallo di versioni NuGet (`[3.0,4.0)`) o un manifesto che non si può leggere è un avviso nella diagnostica.

## Le fonti

| Fonte | Usata per |
| --- | --- |
| [OSV.dev](https://osv.dev/) | Trova le vulnerabilità di ogni versione dei pacchetti (aggrega GitHub, npm, NuGet e altre banche dati; segnala anche i pacchetti malevoli). |
| [GitHub Advisory Database](https://github.com/advisories) | Trova gli avvisi verificati di GitHub per ogni versione dei pacchetti, con gravità, CVSS e prima versione corretta. |
| [NIST NVD](https://nvd.nist.gov/) | Conferma ogni CVE trovata dalle altre due e ne dà il punteggio CVSS e i CWE. NVD indicizza i prodotti per CPE, non per nome del pacchetto: interrogarla per pacchetto darebbe corrispondenze false. |

La stessa vulnerabilità con più id (CVE, GHSA, OSV) è unita in una sola voce che elenca ogni id e le fonti che la riportano. La gravità è la più alta fra quelle indicate dalle fonti; la versione corretta è la più alta fra le prime versioni corrette indicate dalle fonti.

Gravità della segnalazione: critical → critical, high → major, medium → minor, low → info, sconosciuta → major, pacchetto malevolo → blocker. Una gravità impostata per la regola `dependencies:vulnerable-dependency` in `rules` vale per tutte; `"off"` mantiene l'elenco nel report senza segnalazioni.

## Quando una fonte non è raggiungibile

Il report dice sempre che cosa è stato controllato. Ogni fonte ha uno stato in `dependencies.sources` del report (`ok`, `partial`, `failed`, `disabled`), e tutto ciò che non è `ok` è un **avviso** nella diagnostica, stampato anche dalla CLI accanto al riepilogo e mostrato nella scheda Dipendenze. Quando una fonte non funziona si usano le risposte in cache, se ci sono, con un avviso che ne indica la data.

## Cache, uso offline e CI

Le risposte restano per 24 ore nella cartella di cache dell'utente (`$XDG_CACHE_HOME/qualis/advisories`, `~/.cache/qualis/advisories`, `%LOCALAPPDATA%\qualis\advisories`). Nella CI conserva questa cartella tra un'esecuzione e l'altra (per esempio con `actions/cache`) per risparmiare richieste.

- `--offline` (o `"offline": true`) usa solo la cache: i pacchetti che non vi si trovano sono indicati come non controllati.
- `--no-dependencies` (o `"enabled": false`) salta il controllo.
- Dietro un proxy, Node.js usa `HTTPS_PROXY` solo con `NODE_USE_ENV_PROXY=1` (Node.js 22.21 o successivo).

Credenziali facoltative, lette dall'ambiente:

| Variabile | Effetto |
| --- | --- |
| `GITHUB_TOKEN` (o `GH_TOKEN`, `QUALIS_GITHUB_TOKEN`) | Limite di GitHub di 5.000 richieste all'ora invece di 60. Va bene qualsiasi token, senza alcun ambito. |
| `NVD_API_KEY` | Limite di NVD di 50 richieste in 30 secondi invece di 5 ([richiedi una chiave](https://nvd.nist.gov/developers/request-an-api-key)). Senza, un progetto con molte CVE impiega un po' la prima volta. |

## Dati di test, esempi e documentazione

I lockfile nelle cartelle di test, fixture, esempi, campioni e documentazione (`**/test/**`, `**/tests/**`, `**/__tests__/**`, `**/fixtures/**`, `**/__fixtures__/**`, `**/testdata/**`, `**/example(s)/**`, `**/sample(s)/**`, `**/docs/**`) descrivono ciò che un test o un esempio installa, non ciò che il progetto distribuisce: non sono controllati, e una nota li elenca. Imposta `dependencies.skipPaths` su altri glob, oppure su `[]` per controllare ogni lockfile.

Un `package.json` con dipendenze è riportato quando nessun lockfile lo fissa: né il suo né uno di una cartella superiore che indichi la sua cartella come membro del workspace.

## Quando non si è potuto controllare nulla

Le versioni dei pacchetti che nessuna fonte ha potuto controllare sono contate in `measures.overall.uncheckedDependencies`. La valutazione della sicurezza riguarda allora solo il codice e i pacchetti controllati, e il riepilogo lo dice. Una condizione complessiva `securityRating` o `vulnerabilities` del quality gate che sarebbe superata ha dati incompleti e segue `onNoData`: un avviso per impostazione predefinita, un fallimento con `--strict` e nella CI. Vedi [Quality gate](quality-gate.html#no-data).

## Riservatezza

I nomi e le versioni dei pacchetti sono inviati a OSV.dev e GitHub, e gli id delle CVE a NVD; non viene inviato alcun codice sorgente.

I pacchetti di un registry privato non sono mai inviati: quelli il cui URL `resolved` nel lockfile non è il registry npm pubblico (`registry.npmjs.org`, `registry.yarnpkg.com`), e quelli che `.npmrc` (`@acme:registry=…`, `registry=…`) o `.yarnrc.yml` (`npmScopes`, `npmRegistryServer`) indirizzano a un altro registry. Lo stesso vale per le gemme di una fonte diversa da `rubygems.org`. Una nota li nomina; non sono controllati. Imposta `privatePackages` a `"check"` per inviarli comunque. Elenca altri nomi privati in `exclude`.

Il token di GitHub è inviato solo a `api.github.com`. Un token che GitHub rifiuta (HTTP 401) è scartato per quell'esecuzione con un avviso, e si usa l'API anonima.

## Configurazione

```json title="qualis.config.json"
{
  "dependencies": {
    "sources": ["osv", "github", "nvd"],
    "cacheHours": 24,
    "timeoutSeconds": 120,
    "exclude": ["@acme/*"],
    "ignore": [
      { "id": "CVE-2021-23337", "package": "lodash", "reason": "template() is never called", "until": "2027-03-31" }
    ]
  }
}
```

Una vulnerabilità accettata (`ignore`) resta nel report, segnata come accettata, senza segnalazione; dopo `until` torna a essere segnalata, con un avviso. Una voce `ignore` che non corrisponde a nulla viene indicata, così puoi toglierla.
