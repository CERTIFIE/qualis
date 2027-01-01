---
title: Usare Qualis UI
description: Mostra i repository analizzati con il comando qualis: i risultati, le soluzioni a cui appartengono e i preferiti.
source: d5c29abf9e7a4385
---
Qualis UI mostra i risultati del comando `qualis`: progetti, quality gate, segnalazioni, codice, regole e storico. Legge lo stesso [formato di report](report-format.html) che qualsiasi altro strumento può leggere. Per installarla, vedi [Installare Qualis UI](ui-install.html).

## Collegare un repository

**Passo 1.** Analizza il repository con la [CLI](usage.html). Scrive `.qualis/report.json` e conserva le analisi precedenti in `.qualis/history/`:

```bash
cd ~/projects/my-app
qualis analyze
```

**Passo 2.** Nella cartella del repository esegui `qualis-ui start` ([installato da npm](ui-install.html#with-npm)): si apre sui progetti di quella cartella. Con Docker, monta la cartella che contiene i tuoi repository sotto `/workspace`: viene mostrato ogni progetto analizzato al suo interno.

**Passo 3.** È tutto: la UI legge `.qualis/` a ogni visita, quindi ogni nuovo `qualis analyze` appare da solo, con lo storico dei precedenti. La UI non scrive mai nella cartella, né altrove.

## Da dove vengono i progetti

Qualis UI non tiene un elenco di progetti: a ogni visita cerca cartelle `.qualis`, fino a 4 livelli sotto

- le cartelle su cui è stata avviata: `qualis-ui start ~/projects/my-app ~/projects/shop` (`pnpm ui <folder>…` da una copia del repository);
- la cartella radice `QUALIS_BROWSE_ROOT` quando è impostata (`/workspace` in Docker, `--browse-root` con `qualis-ui start`).

Le cartelle nascoste (come `.git`) e `node_modules`, `bin`, `obj`, `dist`, `build`, `target` e `vendor` sono saltate. Chiave e nome di un progetto sono quelli del suo ultimo report; due progetti con la stessa chiave ricevono `-2`, `-3`. Un progetto la cui cartella viene rimossa scompare alla visita successiva.

Un'analisi fatta dove la UI non può vederla, per esempio nella CI, appare quando la sua cartella `.qualis` viene copiata in una cartella che la UI legge.

## Temi

L'ingranaggio in alto a destra apre le impostazioni. Ogni tema mostra gli stessi risultati e ha le stesse funzioni:

| Tema | Che cos'è |
|---|---|
| **Hero** | Una pagina iniziale con gli ultimi progetti, le pagine del progetto a lato (in basso sul telefono), i progetti in una tabella, per prima cosa ciò che blocca il quality gate, e ogni segnalazione accanto all'elenco con il suo codice e la sua regola. Chiaro, scuro o come il sistema. |
| **Read** | Una colonna di schede, semplice, per chi vuole leggere i risultati e nient'altro. Chiaro, scuro o come il sistema. |

La UI si apre con Hero, chiaro o scuro come il sistema. **Linee in movimento** spegne le linee che si illuminano nella pagina iniziale e, sotto il mouse, nella fascia in alto; restano ferme anche quando il sistema chiede meno movimento.

La scelta è salvata in un cookie del browser, `qualis-theme`, così la pagina arriva già disegnata con il tema.

## Lingue

Qualis UI e questa documentazione sono in inglese, italiano, spagnolo, tedesco, hindi, russo, giapponese e cinese semplificato. La lingua si sceglie in alto a destra, accanto alle impostazioni; fino ad allora la UI segue la lingua del browser, o è in inglese quando Qualis non ha quella lingua. La scelta è salvata in un cookie del browser, `qualis-language`.

Sono tradotti anche i nomi e le pagine delle regole incluse; le regole di altri plugin si leggono come le hanno scritte i loro autori. Il comando `qualis`, i suoi report e i messaggi delle segnalazioni sono in inglese.

## Soluzioni

Una soluzione raggruppa progetti collegati, per esempio i servizi e le app di un prodotto. Una cartella che `qualis analyze` ha analizzato come soluzione (`--as solution`, vedi [Più progetti in una cartella](several-projects.html)) ha un `.qualis/solution.json`: la UI la mostra come soluzione dei progetti che elenca, con il suo nome. Quando la cartella è analizzata di nuovo come un solo progetto, il suo `report.json` più recente la fa tornare un progetto.

La scheda e la pagina di una soluzione mostrano metriche combinate delle ultime analisi dei suoi progetti:

| Metrica | Come si combina |
|---|---|
| Segnalazioni, righe di codice, debito tecnico | Somme |
| Copertura | Ponderata sulle righe da coprire |
| Duplicazioni | Ponderate sulle righe |
| Rapporto di debito | Ponderato sulle righe di codice |
| Valutazioni | La peggiore tra i progetti («la peggiore di N progetti») |
| Quality gate | Una soluzione non ne ha una propria: la pagina conta i gate dei suoi progetti («2 su 5 non superati») e nomina quelli non superati; la scheda dice anche perché, con il numero di progetti per ogni motivo |
| Andamento delle segnalazioni | La somma dell'ultimo valore di ogni progetto a ogni data di analisi, dalla data in cui ogni progetto ha un'analisi; non mostrato quando un progetto non ne ha |

Con il tema Read, la scheda di una soluzione nella pagina Progetti è una cartellina: la sua etichetta è l'intera soluzione e i suoi fogli sono i progetti, prima quelli non superati. Scegli un foglio per vedere solo le misure di quel progetto, con un titolo che nomina entrambi, come in **Platform / Platform API**; i fogli restano al loro posto, e l'etichetta della cartellina torna all'intera soluzione. Quando i progetti sono più dei fogli, l'ultimo apre l'elenco di tutti, con la ricerca. I fogli omettono uno scope npm (`@acme/`) comune a tutti i nomi.

Con il tema Read, aprendo un progetto di una soluzione si vede il percorso **Progetti › Soluzione › Progetto**.

## Preferiti

Il segnalibro su un progetto o una soluzione (sulla scheda e accanto al titolo) lo segna come preferito, e **Preferiti** nella pagina Progetti mostra solo quelli. Con il tema Read:

- una soluzione preferita è mostrata per intero, con i suoi progetti preferiti segnati al suo interno;
- un progetto preferito di una soluzione che non lo è viene mostrato da solo, con un link alla soluzione a cui appartiene.

Con il tema Hero la tabella elenca i progetti preferiti e quelli delle soluzioni preferite.

I preferiti e la scelta Tutti / Preferiti sono salvati **nel browser** (local storage): la UI non ha account utente, quindi ogni browser conserva i propri. Dove il local storage non è disponibile, i preferiti durano finché la pagina non viene ricaricata.

## Analisi indietro rispetto al ramo

Per un progetto in un repository git, la UI confronta il commit su cui è stata fatta un'analisi (`analysis.vcs` nel report) con lo stesso ramo nella cartella adesso. Contano solo i commit che toccano la cartella del progetto, così i progetti di un monorepo non sono segnati dalle modifiche altrui.

- Sulla scheda di un progetto, o nella sua riga della tabella, un'etichetta ambra **indietro di N commit** (o **Ramo spostato**, quando il commit analizzato non è più sul ramo dopo un rebase o un reset), e **Aggiornato** quando il ramo non ha commit più recenti nella cartella. Il suggerimento nomina entrambi i commit.
- Sulla scheda di una soluzione, **N di M indietro**, con i progetti nel suggerimento.
- Nell'intestazione del progetto, una fascia sottile sotto i dettagli dice di quanto è indietro l'analisi mostrata e quando è stato fatto il commit più recente, e copia il comando `qualis analyze` per la cartella.

Non si mostra nulla per le analisi senza ramo o commit (HEAD scollegata, niente git), o per un ramo che la cartella non ha. Le risposte sono conservate per 10 secondi.

## La vista del codice

In modo predefinito i report non includono i sorgenti. La vista del file legge il file dalla cartella del progetto e lo confronta con lo `sha256` registrato nel report:

- **invariato**: il codice è mostrato con segnalazioni, copertura e righe duplicate;
- **modificato dopo l'analisi**: il file attuale è mostrato con un avviso, perché le righe potrebbero non corrispondere;
- **non disponibile**: il file non c'è più: segnalazioni e copertura sono elencate per riga.

Un report analizzato con `--include-sources` (`output.includeSources`) contiene il codice stesso e non ha bisogno dei file sorgente.

## Chi può vederla

La UI non ha un login: chi la raggiunge vede i report e il codice dei progetti che mostra. Ascolta solo su questo computer, a meno che tu non scelga altrimenti. Per condividerla, usa una rete in cui tutti possano leggere quei progetti, o mettila dietro un reverse proxy che chieda il login, e aggiungi a `QUALIS_ALLOWED_HOSTS` il nome che le persone digitano: le richieste per nomi host sconosciuti sono rifiutate. Vedi [Installare Qualis UI](ui-install.html#settings) per le impostazioni e [Modello di sicurezza](security.html#the-web-ui) per ciò che la UI rifiuta.

## Documentazione

**Docs**, nell'intestazione o a lato, apre questa documentazione dentro la UI, con una ricerca propria: nelle pagine della documentazione la ricerca dell'intestazione cerca tra le pagine e le regole. Il **?** accanto a quality gate, valutazioni, copertura, test, duplicazioni, debito tecnico e metriche apre la pagina che li spiega, e il **?** accanto al nome di una regola apre la pagina della regola.

L'immagine pubblicata le contiene già.

