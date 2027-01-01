---
title: Che cos'è Qualis
description: Qualis è un analizzatore statico di codice aperto, con regole che citano le fonti, metriche pensate per le persone, un formato di report aperto e linguaggi aggiungibili come plugin.
source: 0108127c2e12b587
---
Qualis analizza il codice sorgente di un repository e risponde a una domanda per il team: **questa modifica è abbastanza buona per essere rilasciata?** Controlla sicurezza, affidabilità e manutenibilità, legge i risultati dei test e la copertura, trova il codice duplicato e valuta un quality gate che fa passare o fallire la build. Ogni regola deriva da una fonte ufficiale.

## Le tre parti

| Parte | Che cosa fa | Ti serve? |
|---|---|---|
| **Qualis CLI** | Il comando `qualis`. Analizza un repository, stampa i risultati e li salva come JSON in `.qualis/`. | Sì |
| **Plugin** | Insegnano un linguaggio alla CLI. TypeScript, JavaScript, C# e Ruby sono inclusi. | Inclusi; aggiungine altri quando ti servono |
| **Qualis UI** | Un'applicazione web che mostra i risultati dei tuoi repository: quality gate, segnalazioni, codice, copertura, storico. | Facoltativa |

## Da zero ai risultati

1. **[Installa la CLI](installation.html)**: `npm install --global {{npm-scope}}/qualis`.
2. **[Analizza un repository](usage.html)**: esegui `qualis analyze` nella radice del repository e leggi i risultati nel terminale.
3. **[Aggiungi plugin](add-plugins.html)**, se quelli inclusi non coprono i tuoi linguaggi.
4. **Usa i risultati**: `.qualis/report.json` segue un [formato JSON pubblicato](report-format.html), quindi puoi costruirci sopra le tue pagine o i tuoi strumenti, oppure…
5. **[Installa Qualis UI](ui-install.html)** e **[collega il repository](web-ui.html)** per sfogliare i risultati.

Vuoi estendere Qualis? Vedi [Scrivere un plugin](plugins.html) e [Contribuire](contributing.html).

```text title="Terminal"
$ qualis analyze
Quality gate "Qualis default": FAILED
  ✗ issues (new code) = 3  fails when > 0
  ✓ failedFiles (overall) = 0  fails when > 0

Overall code
  Security        D  1 vulnerabilities
  Reliability     A  0 bugs
  Maintainability A  12 code smells, debt 2.1h (0.4%)
  Coverage        81.4%  lines 84.0%, branches 72.5%
  Duplications     1.2%  3 blocks, 41 lines

Report: .qualis/report.json
```

## Funzionalità

```features
Regole con le fonti | {{rule-count}} regole per TypeScript, JavaScript, C# e Ruby: regole di Qualis derivate da CWE, OWASP, NIST, MDN e Microsoft Learn, più gli analizzatori ESLint, typescript-eslint e Microsoft .NET.
Metriche per le persone | Complessità ciclomatica e cognitiva, annidamento, Halstead e indice di manutenibilità per ogni funzione, con gli hotspot da guardare per primi.
Quality gate | Condizioni su valutazioni, copertura, duplicazioni e test. Un gate non superato termina con il codice 1 e ferma la build.
Codice nuovo | Le righe aggiunte o modificate rispetto al ramo di riferimento sono misurate a parte, così il gate giudica la modifica.
Report aperto | report.json segue un JSON Schema pubblicato: qualsiasi strumento può leggerlo. L'output SARIF alimenta il code scanning.
Qualsiasi linguaggio | I linguaggi sono plugin: un modulo JavaScript, o qualsiasi eseguibile che parli JSON-RPC su stdio.
```

## Come funziona

1. **Trovare i file.** I file tracciati da git (o corrispondenti a `include`) sono assegnati al plugin che gestisce la loro estensione.
2. **Analizzare.** Ogni plugin di linguaggio restituisce segnalazioni, misure, metriche per funzione e token per rilevare le duplicazioni; i pacchetti di regole (ESLint, Roslyn) aggiungono le segnalazioni dei loro analizzatori.
3. **Combinare.** Il core rileva le duplicazioni, importa i report di copertura e di test, calcola le righe di codice nuovo da git e le valutazioni.
4. **Decidere.** Il quality gate valuta le sue condizioni; il report viene scritto come JSON (e SARIF).

## Principi

- **Ogni regola ha una fonte.** Una regola esiste solo se una documentazione ufficiale descrive il problema. La pagina della regola riassume la fonte con parole nostre e la collega; vedi [Fonti](sources.html).
- **Numeri onesti.** Dove una soglia è una convenzione e non uno standard (per esempio l'obiettivo di copertura predefinito), la documentazione lo dice e il valore è configurabile.
- **Contratti aperti.** Il report, la configurazione e il protocollo dei plugin sono JSON Schema con licenza Apache-2.0.
