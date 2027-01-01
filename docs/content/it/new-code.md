---
title: Codice nuovo
description: Come Qualis decide quali linee sono nuove e che cosa misura su di esse.
source: 75193f25309c753a
---
Il codice nuovo è ogni linea **aggiunta o modificata** rispetto al riferimento, comprese le modifiche non ancora in un commit nella cartella di lavoro. I file non ancora tracciati da git sono nuovi per intero. Le linee eliminate non sono codice nuovo.

## Scegliere il riferimento

| `newCode.reference` | Comportamento |
|---|---|
| `"auto"` (predefinito) | In una pull request, il ramo di destinazione dalle variabili della CI (`GITHUB_BASE_REF`, `SYSTEM_PULLREQUEST_TARGETBRANCH`, `CI_MERGE_REQUEST_TARGET_BRANCH_NAME`). Altrimenti il ramo predefinito: `origin/HEAD`, poi `origin/main`, `origin/master`, `main`, `master`. Se `origin/HEAD` non ha commit in comune con `HEAD`, come dopo una riscrittura della cronologia, vale il primo degli altri che ne ha uno. Sul ramo predefinito stesso non c'è codice nuovo. |
| `"origin/main"`, un tag o un commit | Confronta con questo riferimento. Se non esiste, l'analisi fallisce con codice di uscita 2. |
| `null` | Disattiva il rilevamento del codice nuovo. |

Qualis confronta con la **merge base** di `HEAD` e del riferimento (`git merge-base`), quindi i commit aggiunti al ramo di destinazione dopo la creazione del ramo non contano come nuovi.

## Checkout nella CI

Il codice nuovo richiede il ramo di riferimento e abbastanza cronologia per trovare la merge base. Molti checkout della CI sono **superficiali** (shallow; `actions/checkout` scarica un solo commit per impostazione predefinita) e mancano di entrambi. In quel caso Qualis non può sapere quali linee sono nuove: lo dice in un avviso (`New code cannot be determined: …`), registra il motivo in `analysis.newCodeStatus` del report, e le condizioni del quality gate sul codice nuovo non hanno dati (vedi [Nessun dato](quality-gate.html#no-data)). Casi rilevati:

- il ramo di destinazione indicato dalla variabile della CI non è nel clone;
- `HEAD` e il riferimento non hanno commit in comune nel clone (cronologia tagliata da `--depth`);
- un clone superficiale di un solo ramo diverso da `main` o `master`, in cui `origin/HEAD` punta al ramo clonato stesso;
- il progetto non è in una cartella di lavoro git.

Scarica la cronologia completa (`fetch-depth: 0` con `actions/checkout`, `fetchDepth: 0` su Azure DevOps, `git fetch --unshallow`), oppure imposta `newCode.reference` in modo esplicito. Esegui con `--strict`, così un checkout incompleto fa fallire il gate invece di superarlo senza controlli.

## Che cosa si misura

| Misura | Significato |
|---|---|
| Linee, linee di codice | Linee aggiunte o modificate, e quelle fra queste che contengono codice. |
| Segnalazioni | Segnalazioni la cui prima linea è nuova (`isNew: true` nel report). |
| Valutazioni, debito | Calcolati sulle segnalazioni nuove e sulle linee di codice nuove. |
| Copertura | Copertura delle linee nuove che il report di copertura conosce. |
| Duplicazioni | Linee nuove che appartengono a un blocco duplicato. |

## Segnalazioni stabili

Ogni segnalazione ha un'impronta costruita dalla regola, dal file, dal testo della linea in questione e dalla sua posizione fra le linee identiche. Una segnalazione mantiene lo stesso id quando sopra di essa vengono inserite linee estranee: così i visualizzatori possono seguirla da un'analisi all'altra.
