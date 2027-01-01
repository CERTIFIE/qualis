---
title: Duplicazioni
description: Come si rileva e si misura il codice duplicato.
source: 888c0500fed9e77c
---
Il codice duplicato è una debolezza di manutenibilità (CWE-1041, Use of Redundant Code): una correzione applicata a una copia si dimentica facilmente nelle altre.

## Rilevamento

Qualis trova i **cloni di tipo 1** nella classificazione di Roy e Cordy: frammenti di codice identici, ignorando impaginazione e commenti.

1. Ogni plugin trasforma un file in un flusso di token. Commenti e spazi non sono token; le dichiarazioni di importazione (TypeScript), le direttive `using` (C#) e le righe `require` (Ruby) sono escluse, perché elenchi di importazioni simili non sono duplicazione.
2. Il nucleo calcola l'hash di ogni finestra di `minTokens` token consecutivi (hash scorrevole di Karp-Rabin) su tutti i file.
3. Le finestre corrispondenti sono estese ai blocchi comuni più lunghi e verificate token per token.
4. Un blocco è riportato quando ha almeno `minTokens` token (predefinito 100) e si estende per almeno `minLines` linee (predefinito 10) in ogni occorrenza. Le occorrenze che si sovrappongono nello stesso file sono scartate.

## Misure

| Misura | Definizione |
|---|---|
| Blocchi duplicati | Numero di occorrenze dei blocchi duplicati. |
| Linee duplicate | Linee che appartengono ad almeno un'occorrenza. |
| File duplicati | File con almeno una linea duplicata. |
| Densità di linee duplicate | Linee duplicate ÷ linee × 100. |

Ogni gruppo di duplicazione nel report elenca le sue occorrenze con file e intervallo di linee.

Si confronta solo il codice di produzione: il codice di test (`tests.sources`) e `duplication.exclude` sono esclusi, e in una soluzione ogni progetto è confrontato con sé stesso, non con gli altri. Una densità dello 0% significa che nessun blocco di almeno `minTokens` token e `minLines` linee si ripete; la UI dice con quali soglie e quanti file l'analisi ha confrontato. Le copie di funzioni di supporto più brevi (una funzione di 20 linee ha spesso meno di 100 token) richiedono un `minTokens` più basso. Quando `duplication.enabled` è false la UI dice che il rilevamento è disattivato, invece di mostrare 0%.

## Regolazione

Alza `duplication.minTokens` per riportare solo le copie grandi; elenca in `duplication.exclude` il codice generato o di terzi per mantenerlo nell'analisi ma fuori dalle misure di duplicazione.
