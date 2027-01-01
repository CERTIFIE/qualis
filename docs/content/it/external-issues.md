---
title: Segnalazioni esterne
description: Importa le segnalazioni dei linter e degli analizzatori che un progetto usa già (SARIF, ESLint JSON).
source: 7b00874bdf0e0a6b
---
Qualis può aggiungere ai propri i risultati di altri strumenti: l'ESLint del progetto con la sua configurazione e i suoi plugin, il compilatore e gli analizzatori .NET, Semgrep, Ruff, RuboCop, Brakeman, golangci-lint, CodeQL o qualsiasi strumento che scriva SARIF. Qualis non esegue questi strumenti: legge i report che producono, come fa per la copertura. Configurali con `externalIssues.reports` (modelli glob) oppure con `--external`.

```json
{
  "externalIssues": {
    "reports": ["reports/eslint.json", "**/*.sarif"],
    "types": { "external:eslint:react-hooks/*": "bug" },
    "effortMinutes": 5
  }
}
```

## Formati

| Formato | Prodotto da |
|---|---|
| SARIF 2.1.0 e 1.0 | `eslint -f @microsoft/eslint-formatter-sarif`, `dotnet build -p:ErrorLog=build.sarif`, `semgrep --sarif`, `ruff check --output-format sarif`, `golangci-lint run --out-format sarif`, CodeQL, molti altri |
| ESLint JSON | `eslint -f json -o reports/eslint.json` |

Il formato si riconosce dal contenuto. I percorsi dei file possono essere assoluti, URI `file://`, relativi a una radice SARIF `originalUriBaseIds`, oppure relativi alla radice del progetto. Esegui lo strumento sulla stessa revisione dell'analisi: una segnalazione su una linea oltre la fine del file è scartata con un avviso.

Qualis salta questi risultati:

- risultati SARIF con `kind` `pass`, `notApplicable` o `informational`, con `baselineState` `absent`, oppure soppressi nel sorgente o accettati come soppressi;
- segnalazioni su file fuori dal progetto, o su file che nessun plugin di linguaggio analizza (per esempio Python senza un plugin Python); la diagnostica del report li conta;
- errori di parsing di ESLint, e gli errori "Definition for rule … was not found" dei commenti `eslint-disable` che nominano una regola non caricata dalla configurazione; entrambi sono riportati in un avviso.

## Log degli errori di compilazione .NET

I compilatori C# e Visual Basic scrivono ogni diagnostica di una build in un file SARIF, il log degli errori. Comprende gli avvisi del compilatore (`CS…`), gli analizzatori .NET (`CA…`, `IDE…`) e i pacchetti di analizzatori del progetto, come StyleCop o Roslynator, configurati dall'`.editorconfig` del progetto. Qualis legge il log degli errori di ogni `.csproj` e `.vbproj` che trova, senza configurazione:

```bash
dotnet build -p:ErrorLog=build.sarif
```

1. **Dove.** Qualis cerca prima la proprietà `ErrorLog` dichiarata nel file di progetto, o altrimenti nel suo `Directory.Build.props`, per esempio `<ErrorLog>$(MSBuildProjectDirectory)/build.sarif,version=2.1</ErrorLog>`. Se non c'è, legge i file `*.sarif` nella cartella del progetto; `-p:ErrorLog=build.sarif` sulla riga di comando scrive lì, perché un percorso relativo è risolto rispetto alla cartella di ciascun progetto. `$(MSBuildProjectDirectory)`, `$(MSBuildProjectName)` e `$(MSBuildThisFileDirectory)` sono espansi; qualsiasi altra proprietà corrisponde a qualunque testo. Le condizioni non sono valutate. Un log fuori dalla cartella analizzata, come `artifacts/` di una soluzione quando analizzi uno dei suoi progetti, è letto solo quando il progetto è [attendibile](security.html).
2. **Quali file.** Il log degli errori di un progetto conta solo per i file di quel progetto, cioè quelli il cui file di progetto più vicino verso l'alto è quello del progetto, come con gli elementi `Compile` predefiniti dell'SDK. I risultati su file di un altro progetto, come un progetto annidato o un file collegato, sono ignorati e contati nella diagnostica. Del file si leggono solo le esecuzioni del compilatore.
3. **Freschezza.** Quando un file sorgente del progetto è stato modificato dopo la scrittura del log, un avviso chiede di ricompilare il progetto.

Le regole si chiamano `external:roslyn:<id>`, per esempio `external:roslyn:CA1822`. Anche il pacchetto di regole `@qualis/plugin-roslyn` esegue le regole CA raccomandate; quando entrambi riportano la stessa regola sulla stessa linea, resta solo la sua segnalazione. Imposta `externalIssues.dotnetErrorLogs` a `false` per non leggere più i log degli errori. Un log che corrisponde anche a `externalIssues.reports` è letto una sola volta, limitato al suo progetto.

## Regole

Ogni regola di uno strumento diventa una regola `external:<tool>:<rule>` nel report, per esempio `external:eslint:react-hooks/exhaustive-deps` o `external:semgrep-oss:js.eval-injection`. `<tool>` è il nome dello strumento in minuscolo (`ESLint` diventa `eslint`). I compilatori .NET diventano `roslyn`.

| Proprietà | Valore |
|---|---|
| Tipo | `code-smell`. Una regola che lo strumento etichetta come `security`, o che ha un `security-severity`, è un `security-hotspot`, da esaminare. Usa `externalIssues.types` per assegnare altri tipi: le chiavi sono id di regole, in cui `*` corrisponde a qualunque testo. |
| Gravità | Livello `error` → major, `warning` → minor, `note` → info. La gravità 2 di ESLint è un errore e la 1 un avviso. Vale il livello più alto riportato per la regola. |
| Sforzo | `externalIssues.effortMinutes` per segnalazione (predefinito 5), contato nel debito tecnico come per ogni code smell. |
| Ambito | Come per le regole di Qualis: i bug si applicano anche al codice di test, gli altri tipi solo al codice di produzione. |
| Riferimenti | La pagina di documentazione della regola indicata dallo strumento, se c'è. |

Le regole esterne accettano le stesse impostazioni `rules` di quelle di Qualis, tranne `params`:

```json
{
  "rules": {
    "external:eslint:no-console": "off",
    "external:eslint:react-hooks/exhaustive-deps": { "severity": "major", "exclude": ["src/legacy/**"] }
  }
}
```

Le segnalazioni delle regole esterne contano nelle valutazioni, nel quality gate e nel codice nuovo come tutte le altre. Qualis non le verifica, e le loro regole non hanno riferimenti verificati. Cambiare il tipo di una regola con `types` cambia la valutazione su cui incide: una `vulnerability` abbassa la valutazione della sicurezza.

## Sovrapposizione con i pacchetti di regole

Il pacchetto di regole `@qualis/plugin-eslint` esegue le regole raccomandate di ESLint con la propria configurazione, non con quella del progetto. Quando la stessa regola è riportata da un plugin di Qualis e da un report importato sulla stessa linea, per esempio `eslint:no-eval` e `external:eslint:no-eval`, resta solo la segnalazione di Qualis. Per affidarti solo all'ESLint del progetto, togli `@qualis/plugin-eslint` da `plugins`.
