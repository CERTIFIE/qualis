---
title: Prove di compliance
description: Un documento per clienti e auditor, legato da un'impronta ai dati dell'analisi, con i punti di contatto con la NIS2 e altri quadri normativi.
source: a9cce867990684a4
---
`qualis evidence` trasforma l'ultima analisi in un documento da dare a un cliente o a un auditor: il risultato, ciò che mostra rispetto ai requisiti della NIS2 e di altri testi, i limiti dell'analisi e l'impronta SHA-256 dei dati da cui proviene.

```bash
qualis analyze
qualis evidence
```

Scrive una cartella in `.qualis/evidence/`, con il nome dell'impronta:

| File | Contenuto |
|---|---|
| `evidence.pdf`, `evidence.html` | Il documento. |
| `report.json` | I dati a cui si riferisce l'impronta. Consegnalo insieme al documento. |

Per il PDF serve Chrome, Chromium o Edge sul computer. `QUALIS_BROWSER=<program>` ne indica uno che Qualis non trova; con `--format html` non serve. Le opzioni sono in [Riga di comando](cli.html#qualis-evidence).

## Sfogliare le evidenze nel tempo

Un'analisi successiva non sovrascrive mai un'evidenza: ognuna ha la propria cartella. Quando un progetto ne ha, [Qualis UI](web-ui.html) mostra una pagina **Evidenze** con l'ultimo documento davanti e i precedenti dietro. Tornando indietro nel tempo, con i pulsanti, le frecce sinistra e destra o una data sulla linea, ognuno viene avanti. Da lì puoi aprire il documento e scaricare il PDF e `report.json`.

La pagina Evidenze di una soluzione mette i documenti di tutti i suoi progetti su un'unica linea. La UI non trova le evidenze scritte altrove con `--output`.

## Che cosa prova, e che cosa no

Il documento **non è un certificato di conformità**, e nessun organismo accreditato lo rilascia. Raccoglie prove per una valutazione che fa qualcun altro. L'impronta prova che `report.json` non è cambiato da quando il documento è stato creato. Non prova chi ha eseguito l'analisi, né quando.

Analizza un commit senza modifiche locali: così il documento indica la versione del codice di cui parla. Se non può farlo, lo segnala.

## Verificare un documento

```bash
qualis validate report.json --fingerprint <the fingerprint printed on the document>
```

Il comando termina con `2` quando i dati sono altri. [Il calcolo dell'impronta](report-format.html#fingerprint) è pubblico, quindi anche altri strumenti possono verificarla.

## I requisiti

Ogni requisito ha uno stato che dice quanto l'analisi lo ha coperto, non se l'esito è buono. L'esito è accanto, in cifre. Il documento è in inglese, e così i nomi degli stati.

| Stato | Significato |
|---|---|
| Evidence (prova) | L'analisi ha coperto il punto. |
| Partial evidence (prova parziale) | Ne ha coperto una parte: alcuni pacchetti non sono stati controllati, oppure il requisito chiede anche ciò che un'analisi del codice non può vedere. |
| No evidence (nessuna prova) | Non ha dati sul punto. |

| Testo | Requisiti con un punto di contatto |
|---|---|
| [NIS2, direttiva (UE) 2022/2555](https://eur-lex.europa.eu/eli/dir/2022/2555/oj) | Art. 21, par. 2, lett. d) ed e) |
| [Regolamento di esecuzione (UE) 2024/2690](https://eur-lex.europa.eu/eli/reg_impl/2024/2690/oj), per i fornitori digitali che elenca | Allegato, 6.2, 6.5 e 6.10 |
| [Misure di base ACN](https://www.acn.gov.it/portale/nis), NIS2 in Italia | PR.PS-06, ID.RA-01, ID.RA-08, ID.AM-02, GV.SC-07 |
| [Cyber Resilience Act, regolamento (UE) 2024/2847](https://eur-lex.europa.eu/eli/reg/2024/2847/oj) | Allegato I, parte I, punto 2, lett. a), parte II, punti 1 e 3 |
| [DORA, regolamento delegato (UE) 2024/1774](https://eur-lex.europa.eu/eli/reg_del/2024/1774/oj) | Art. 16, par. 3 e 8 |
| [ISO/IEC 27001:2022](https://www.iso.org/standard/27001) | A.5.21, A.8.8, A.8.25, A.8.28, A.8.29 |

I riferimenti sono stati verificati il 30 dicembre 2026. Gli altri requisiti di questi testi, come la gestione degli incidenti, i backup, il controllo degli accessi e la formazione, sono fuori da un'analisi del codice.

## Costo stimato di ricostruzione

`--estimate` aggiunge una sezione a parte: quanto potrebbe costare riscrivere il software da zero con un team tradizionale. Non è il valore di mercato del software, né una prova di conformità. Gli stessi dati e la stessa tariffa danno sempre le stesse cifre.

- **COCOMO II.2000**, modello Post-Architecture con ogni fattore al valore nominale: mesi-persona = 2,94 × (dimensione / 1.000)^1,0997, con 19 giorni di 8 ore al mese ([manuale di definizione del modello](https://student.cs.uwaterloo.ca/~cs430/CII_modelman2000.0.pdf)). Il modello conta le istruzioni logiche con le loro dichiarazioni. Qualis conta le istruzioni eseguibili, che sono meno, e le linee di codice, che sono di più: il risultato è quindi un intervallo tra le due. Il codice di test è escluso.
- **La cronologia git**, come confronto: un giorno-persona è un giorno in cui un autore ha fatto almeno un commit. Con un clone superficiale (shallow) il confronto manca.

La tariffa è di 500 dollari al giorno; `--day-rate 650` la cambia. Più linee danno una stima più alta anche quando il codice è peggiore, e il codice generato, da uno strumento o dall'IA, la alza molto: un grande divario rispetto alla cronologia git può esserne un segno.

## Il tuo template

`--template <file>` usa un'altra pagina HTML, con il tuo marchio. Parti dal [template di Qualis]({{tree-url}}/packages/cli/templates/evidence.html). La sintassi è un piccolo sottoinsieme di Mustache, e un template non esegue codice:

| Tag | |
|---|---|
| `{{project.name}}` | Scrive un valore. Ogni valore passa per l'escape. |
| `{{#findings.issues}}…{{/findings.issues}}` | Ripete il contenuto per ogni elemento di un elenco, o lo mostra quando il valore c'è. |
| `{{^analysis.commit}}…{{/analysis.commit}}` | Mostra il contenuto quando il valore manca, è vuoto o è zero. |

Un nome sconosciuto ferma il comando con un errore. Conserva l'impronta e la frase che dice che il documento non è un certificato.
