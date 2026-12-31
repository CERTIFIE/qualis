---
title: Valutazioni e debito tecnico
description: Come le segnalazioni diventano valutazioni da A a E per sicurezza, affidabilità e manutenibilità, e come si stima il debito tecnico.
source: e54965b5cd846124
---
Ogni segnalazione ha un **tipo** e una **gravità**. Il tipo decide quale caratteristica di qualità ne risente; i nomi delle caratteristiche seguono il modello di qualità del prodotto ISO/IEC 25010.

| Tipo | Caratteristica | Effetto |
|---|---|---|
| Vulnerabilità | Sicurezza | Abbassa la valutazione della sicurezza. |
| Hotspot di sicurezza | Sicurezza | Richiede una revisione manuale; viene contato, ma **non** abbassa la valutazione. |
| Bug | Affidabilità | Abbassa la valutazione dell'affidabilità. |
| Code smell | Manutenibilità | Aggiunge debito tecnico. |

Le gravità sono `blocker`, `critical`, `major`, `minor` e `info`. Ogni regola ha una gravità predefinita, che la [configurazione](configuration.html#rules) può cambiare.

## Valutazioni di sicurezza e affidabilità

La valutazione dipende dalla segnalazione peggiore:

| Valutazione | Vulnerabilità (sicurezza) o bug (affidabilità) peggiore |
|---|---|
| A | nessuna, o solo `info` |
| B | almeno una `minor` |
| C | almeno una `major` |
| D | almeno una `critical` |
| E | almeno una `blocker` |

## Debito tecnico

Ogni regola stima il tempo necessario per correggere una segnalazione (`effortMinutes`, mostrato nella pagina di ogni regola; alcune regole lo proporzionano, per esempio a quanto una funzione supera il limite di complessità). Il **debito tecnico** è la somma delle stime di correzione delle segnalazioni di manutenibilità. Esprimere la qualità come costo di correzione è l'idea alla base del metodo SQALE (Letouzey).

## Valutazione della manutenibilità

Il **rapporto di debito** confronta il debito con il costo stimato per scrivere il codice:

```text
debt ratio = technical debt ÷ (lines of code × development cost per line) × 100
```

| Valutazione | Rapporto di debito (soglie predefinite) |
|---|---|
| A | ≤ 5 % |
| B | ≤ 10 % |
| C | ≤ 20 % |
| D | ≤ 50 % |
| E | sopra il 50% |

> [!WARNING]
> Il costo di sviluppo per linea (30 minuti) e le soglie sono convenzioni, non valori fissati da uno standard. Cambiali con `ratings.developmentCostMinutesPerLine` e `ratings.maintainabilityThresholds` se la tua squadra stima diversamente; mantienili stabili nel tempo, così le valutazioni restano confrontabili.

## Sul codice nuovo

Le stesse valutazioni si calcolano sulle segnalazioni del [codice nuovo](new-code.html), usando come dimensione le linee di codice nuove, così una singola modifica può essere giudicata da sola.
