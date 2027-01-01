---
title: Metriche
description: Che cosa misura ogni metrica, come si calcola e come si legge.
source: e5b857232a87f6f9
---
Le metriche descrivono il codice senza giudicarlo; a giudicare sono le regole e il quality gate. Ogni metrica qui sotto è calcolata dal plugin di linguaggio per ogni file e ogni funzione, e aggregata dal nucleo. I plugin scritti da terzi seguono le stesse definizioni, che fanno parte del [contratto dei plugin](plugins.html).

## Dimensione

| Metrica | Definizione |
|---|---|
| Linee | Linee fisiche. Un'interruzione di riga finale non inizia una nuova linea. |
| Linee di codice (`ncloc`) | Linee che contengono almeno un token che non sia un commento. Sono escluse le linee vuote e quelle di soli commenti. |
| Linee di commento | Linee che contengono testo di commento con almeno una lettera o una cifra. Le linee decorative come `/*` o `// -----` non contano. |
| Densità dei commenti | Linee di commento ÷ (linee di codice + linee di commento) × 100. |
| Funzioni | Elementi simili a funzioni dotati di corpo: funzioni, metodi, costruttori, accessori, funzioni locali e lambda. |
| Classi | Classi (TypeScript, JavaScript, Ruby) e classi, struct e record (C#). |
| Istruzioni | Istruzioni eseguibili; i blocchi e le istruzioni vuote non contano. |

## Complessità ciclomatica

La complessità ciclomatica di McCabe conta i cammini linearmente indipendenti attraverso una funzione, che sono anche il numero minimo di casi di test che li copre tutti. Per una funzione è **1 + il numero di punti di decisione**:

| Linguaggio | Punti di decisione |
|---|---|
| TypeScript, JavaScript | `if`, `?:`, `for`, `for…in`, `for…of`, `while`, `do`, ogni `case` (non `default`), `catch`, `&&`, `\|\|`, `??`, `&&=`, `\|\|=`, `??=` |
| C# | `if`, `?:`, `for`, `foreach`, `while`, `do`, ogni etichetta `case`, ogni ramo di un'espressione switch tranne lo scarto `_`, `catch`, `&&`, `\|\|`, `??`, `??=` |
| Ruby | `if`, `unless`, `elsif`, `?:`, `while`, `until`, `for`, ogni valore di un `when`, ogni pattern `in` tranne quello che accetta tutto, `rescue`, `&&`, `\|\|`, `and`, `or`, `&&=`, `\|\|=` |

La complessità di un file è la somma di quella delle sue funzioni più i punti di decisione fuori dalle funzioni. NIST SP 500-235 raccomanda un limite di 10 per funzione; ISO/IEC 5055 segnala le funzioni sopra 20. Qualis raggruppa le funzioni nelle fasce della guida di riferimento SEI C4:

| Fascia | Complessità | Lettura |
|---|---|---|
| Bassa | 1–10 | Semplice, rischio basso |
| Moderata | 11–20 | Più complessa, rischio moderato |
| Alta | 21–50 | Complessa, rischio alto |
| Molto alta | sopra 50 | Rischio molto alto, difficile da testare |

La **densità di complessità** è la complessità ciclomatica per 1000 linee di codice; permette di confrontare progetti di dimensioni diverse.

## Complessità cognitiva

La complessità cognitiva stima quanto una funzione è difficile da *capire*, più che da testare. Segue la definizione di G. Ann Campbell:

- **+1 per ogni interruzione del flusso lineare**: `if`, `else if`, `else`, `?:`, `switch`, cicli, `catch`, `break`/`continue` con etichetta (TypeScript), `goto` (C#), ogni sequenza di operatori logici uguali (`a && b && c` conta 1, `a && b || c` conta 2) e ogni chiamata ricorsiva.
- **+1 per livello di annidamento** per le strutture che annidano (`if`, `?:`, `switch`, cicli, `catch`), ma non per `else if` ed `else`.
- **L'annidamento aumenta** dentro queste strutture e dentro funzioni annidate e lambda; le loro strutture contano per la funzione che le contiene. In Ruby `case` vale come `switch` e `rescue` come `catch`; un blocco normale aumenta l'annidamento senza essere una funzione a sé.
- **Le forme abbreviate sono gratuite**: `?.` e `??` non aggiungono nulla.

Uno `switch` con molti casi costa 1 invece di uno per caso: per questo può avere una complessità ciclomatica alta ma una cognitiva bassa.

## Profondità di annidamento e parametri

La **profondità massima di annidamento** è l'annidamento più profondo di `if`, cicli, `switch` e `try` dentro una funzione (una catena di `else if` conta come un livello). **Parametri** è il numero di parametri dichiarati (escluso il parametro `this` di TypeScript). ISO/IEC 5055 usa 7 parametri come soglia, applicata dalle regole `too-many-parameters`.

## Misure di Halstead

La «software science» di Halstead conta i token di un programma come **operatori** (parole chiave, punteggiatura, operatori) e **operandi** (identificatori, letterali, `this`, `true`, `null`…). Le parentesi di chiusura contano una volta insieme alla loro apertura.

| Misura | Formula |
|---|---|
| Vocabolario *n* | n₁ + n₂ (operatori distinti + operandi distinti) |
| Lunghezza *N* | N₁ + N₂ (operatori totali + operandi totali) |
| Volume *V* | N × log₂ n |
| Difficoltà *D* | (n₁ ÷ 2) × (N₂ ÷ n₂) |
| Sforzo *E* | D × V |
| Tempo *T* | E ÷ 18 secondi |
| Bug previsti *B* | E^(2/3) ÷ 3000 |

Il volume cresce con la quantità di informazione nel codice; la difficoltà cresce quando pochi operandi sono riusati da molti operatori. Le stime di tempo e bug sono modelli storici e grossolani: confrontale tra funzioni, non leggerle come valori assoluti.

## Indice di manutenibilità

L'indice di manutenibilità combina volume, complessità e dimensione in un valore tra 0 e 100. Qualis usa la variante documentata per Visual Studio:

```text
MI = max(0, (171 − 5.2 × ln(V) − 0.23 × CC − 16.2 × ln(LOC)) × 100 ÷ 171)
```

dove *V* è il volume di Halstead, *CC* la complessità ciclomatica e *LOC* le linee di codice della funzione.

| Fascia | Intervallo | Lettura |
|---|---|---|
| Alta | 20–100 | Buona manutenibilità |
| Moderata | 10–19 | Manutenibilità moderata |
| Bassa | 0–9 | Bassa manutenibilità |

L'indice di manutenibilità di un file nel report è il più basso fra quelli delle sue funzioni: è con la funzione più debole che chi mantiene il codice farà fatica.

## Punti critici

Il report elenca le dieci funzioni con la complessità ciclomatica più alta, le dieci con la complessità cognitiva più alta e le dieci con l'indice di manutenibilità più basso. Sono il miglior punto di partenza per un refactoring.
