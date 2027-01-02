---
title: Formato del report
description: La struttura di report.json, pubblicata come JSON Schema perché chiunque possa costruire un visualizzatore.
source: eadadfd6690f92f7
---
`report.json` è l'unica interfaccia tra l'analizzatore e gli strumenti che ne mostrano i risultati. L'analizzatore lo scrive nella cartella `.qualis/` del progetto, con una copia di ogni analisi recente in `.qualis/history/`. È descritto da [report.schema.json](schemas/report.schema.json) (JSON Schema 2020-12) e versionato con `schemaVersion` (ora `1.2.0`): nelle versioni minori si possono aggiungere campi, mai toglierli o cambiarli. I tipi TypeScript sono esportati da `@qualis/schema`, e `qualis validate` controlla qualunque file.

Tutti i percorsi sono relativi alla radice del progetto e usano la barra normale (non quella rovesciata). Righe e colonne partono da 1, le colonne sono unità di codice UTF-16 ed `endColumn` è esclusa, come in SARIF.

## Primo livello

| Campo | Contenuto |
|---|---|
| `schemaVersion` | Versione del formato del report. |
| `tool` | Versione di Qualis e plugin usati (id, versione, trasporto, linguaggi). |
| `project` | `key` e `name`; `tags`: di che cosa è fatto il progetto (`frontend`, `backend`, `api`, `database`), e `tagFiles`: il file che mostra ciascuno. |
| `analysis` | Id, inizio e fine, durata, revisione e ramo git, riferimento del codice nuovo e merge base; senza codice nuovo, `newCodeStatus` dice perché (`disabled`, `reference-branch` o `unavailable`, con un messaggio); `parameters`: le impostazioni con cui sono state calcolate valutazioni, duplicazioni e copertura (costo di sviluppo per riga, soglie di manutenibilità, soglie di duplicazione, come contano i file assenti dai report di copertura e le impostazioni del controllo delle dipendenze); `phases`: il tempo speso in ogni fase (`commands`, `vcs`, `plugins`, `files`, `external issues`, `duplication`, `coverage`, `tests`, `dependencies`, `measures`), per vedere dove va il tempo di un'analisi lenta. |
| `qualityGate` | Nome, `passed` o `failed`, e ogni condizione con valore effettivo e stato; una condizione senza dati ha anche `reason` e la politica `onNoData` applicata. |
| `measures.overall` | Misure del progetto (vedi sotto). |
| `measures.newCode` | Misure sul codice nuovo, o `null` senza un riferimento. |
| `files` | Una voce per ogni file analizzato. |
| `issues` | Tutte le segnalazioni. |
| `rules` | Le regole attive con documentazione completa, gravità effettiva e parametri. Le regole dei report importati hanno `plugin: "external"` e un oggetto `external` (`tool`, `ruleId`, `helpUri`). |
| `duplications` | Gruppi di duplicazioni e loro occorrenze. |
| `tests` | Suite di test importate, o `null`. |
| `coverageReports` | Report di copertura letti. |
| `externalIssueReports` | Report di segnalazioni esterne letti, se ce ne sono. |
| `environment` | Le [variabili d'ambiente](environment-variables.html) che servono al codice di produzione: `variables` (`name`, `hasDefault`, `isNew` e `references`, ciascuno con `path` e `line`) e `unnamedReads`, i punti che leggono l'ambiente senza scrivere un nome. Mai un valore. Assente nei report delle versioni precedenti. |
| `diagnostics` | Avvisi ed errori dell'analisi (file non interpretabili, regole sconosciute, percorsi di copertura senza corrispondenza…). |
| `fingerprint` | SHA-256 del resto del report (vedi sotto). Assente nei report delle versioni precedenti. |

## Impronta

`fingerprint.value` identifica i dati del report: basta cambiare un valore e non corrisponde più. Per calcolarla, togli il campo `fingerprint`, scrivi il resto come JSON canonico ([RFC 8785](https://www.rfc-editor.org/rfc/rfc8785): senza spazi, chiavi in ordine) e calcola lo SHA-256 del testo in UTF-8. Riformattare il file non la cambia.

Dice che i dati sono gli stessi, non chi li ha prodotti né quando. Chi modifica un report può scriverci anche una nuova impronta, quindi confrontala con una copia conservata altrove: `qualis validate report.json --fingerprint <sha256>`.

`analysis.vcs.history` conta i commit che portano alla revisione analizzata (`commits` senza i merge, `authors`, `authorDays`, `firstDay`, `lastDay`). Non contiene nomi né indirizzi, ed è assente in un clone superficiale (shallow).

## Misure

`measures.overall` contiene dimensioni (`files`, `lines`, `ncloc`, `commentLines`, `commentLinesDensity`, `functions`, `classes`, `statements`), complessità (`complexity`, `cognitiveComplexity`, `complexityDensity`), `functionStats` (medie, massimi, distribuzioni di complessità e manutenibilità), `halstead` (volume, sforzo, bug attesi), `hotspots`, conteggi di `issues` per gravità e tipo, `ratings`, `technicalDebtMinutes`, `debtRatio`, `duplication`, `coverage` e `tests`. `measures.newCode` contiene il sottoinsieme che ha senso sulle righe cambiate.

## File

```json title="files[n]"
{
  "path": "src/orders/service.ts",
  "language": "typescript",
  "plugin": "typescript",
  "measures": { "lines": 120, "ncloc": 96, "complexity": 18, "cognitiveComplexity": 11, "issues": 2, "duplicatedLines": 0, "maintainabilityIndex": 41, "...": "…" },
  "functions": [
    { "name": "OrderService.place", "kind": "method", "range": { "startLine": 12, "startColumn": 3, "endLine": 40, "endColumn": 4 },
      "ncloc": 25, "parameters": 2, "complexity": 7, "cognitiveComplexity": 9, "maxNestingDepth": 3, "maintainabilityIndex": 48, "halstead": { "volume": 812.4, "...": "…" } }
  ],
  "newLines": [14, 15, 22],
  "coverage": { "coveredLines": [12, 13], "uncoveredLines": [22], "partialLines": [{ "line": 15, "covered": 1, "total": 2 }] }
}
```

`newLines` è presente solo quando esiste un riferimento per il codice nuovo; `coverage` solo quando un report copre il file; `source` solo con `--include-sources`. `sha256` è lo SHA-256 del contenuto analizzato (UTF-8, senza byte order mark): un visualizzatore che legge il file dalla cartella del progetto lo confronta per sapere se il file è cambiato dopo l'analisi.

## Segnalazioni

```json title="issues[n]"
{
  "id": "4f1c2a9e0b7d36e85a12",
  "ruleId": "typescript:no-sql-injection",
  "type": "vulnerability",
  "characteristic": "security",
  "severity": "critical",
  "message": "Pass this value as a query parameter instead of inserting it into the SQL text.",
  "path": "src/orders/repository.ts",
  "range": { "startLine": 31, "startColumn": 22, "endLine": 31, "endColumn": 70 },
  "effortMinutes": 30,
  "tags": ["injection", "sql", "cwe-89"],
  "isNew": true
}
```

`id` è un'impronta che resta valida quando le righe si spostano (vedi [Codice nuovo](new-code.html#stable-issues)). La regola dietro `ruleId` è in `rules`, con descrizione, motivazione, esempi e riferimenti, così un visualizzatore può spiegare ogni segnalazione senza altre fonti.

## SARIF

Con `--format sarif` Qualis scrive anche `report.sarif` (SARIF 2.1.0) con regole e segnalazioni, per il code scanning di GitHub, Azure DevOps e gli editor. SARIF non contiene misure, valutazioni o quality gate: per questi usa `report.json`.

## Altri schemi

| Schema | Descrive |
|---|---|
| [report.schema.json](schemas/report.schema.json) | Il report dell'analisi. |
| [config.schema.json](schemas/config.schema.json) | `qualis.config.json`. |
| [plugin-manifest.schema.json](schemas/plugin-manifest.schema.json) | Che cosa dichiara un plugin: linguaggi e regole. |
| [file-analysis.schema.json](schemas/file-analysis.schema.json) | Che cosa restituisce un plugin per ogni file. |
| [plugin-protocol.schema.json](schemas/plugin-protocol.schema.json) | Parametri delle richieste del protocollo stdio. |
| [common.schema.json](schemas/common.schema.json) | Definizioni condivise. |
