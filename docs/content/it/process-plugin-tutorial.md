---
title: Tutorial: plugin in qualsiasi linguaggio
description: Scrivere un plugin di Qualis come programma separato che parla JSON-RPC su stdin e stdout, messaggio per messaggio, con il codice completo di un plugin funzionante in Python.
source: 0b04fdf175f980ae
---
Un plugin non deve per forza essere in JavaScript. Può esserlo qualunque programma: l'host lo avvia, e i due si scambiano messaggi **JSON-RPC 2.0** sul suo standard input e output, un oggetto JSON per riga. Questo tutorial scrive un plugin di linguaggio per i file CSV in Python, con la sola libreria standard, e due regole tratte dalla RFC 4180: un record con più o meno campi dell'intestazione, e un campo riempito con spazi. Ogni file mostrato qui è il codice che i test di Qualis eseguono.

Si usa Python perché quasi tutti riescono a seguirlo; il protocollo è lo stesso in C#, Go, Rust o Java. La [Guida ai plugin di linguaggio](language-plugins.html#the-process-protocol) è il riferimento completo del protocollo.

## 1. La conversazione

L'host invia le richieste una alla volta e aspetta ogni risposta. Una richiesta ha un `id`; la risposta lo ripete, con un `result` o un `error`.

| Passo | L'host invia | Il plugin risponde |
|---|---|---|
| 1 | `initialize` `{ apiVersion: 1, host: { name, version } }` | il suo manifest: id, nome, versione, linguaggi, regole |
| 2 | `prepare` `{ baseDir, files, options, rules }` | `null`, dopo l'eventuale lavoro sull'intero progetto |
| 3 | `analyzeFile` `{ file, content, rules }`, una volta per file | un'analisi del file: segnalazioni e misure |
| 4 | `shutdown` `{}` | `null` |
| 5 | la notifica `exit` (senza `id`) | il processo termina |

```text title="stdin / stdout"
→ {"jsonrpc":"2.0","id":1,"method":"initialize","params":{"apiVersion":1,"host":{"name":"qualis","version":"{{version}}"}}}
← {"jsonrpc":"2.0","id":1,"result":{"apiVersion":1,"id":"csv","name":"CSV",…}}
→ {"jsonrpc":"2.0","id":2,"method":"prepare","params":{"baseDir":"/work/repo","files":[…],"options":{},"rules":[…]}}
← {"jsonrpc":"2.0","method":"log","params":{"level":"debug","message":"1 CSV files to analyse"}}
← {"jsonrpc":"2.0","id":2,"result":null}
→ {"jsonrpc":"2.0","id":3,"method":"analyzeFile","params":{"file":{"path":"people.csv",…},"content":"name,age\nAda, 36,London\n","rules":[…]}}
← {"jsonrpc":"2.0","id":3,"result":{"issues":[…],"measures":{…},"codeLines":[1,2]}}
→ {"jsonrpc":"2.0","id":4,"method":"shutdown","params":{}}
← {"jsonrpc":"2.0","id":4,"result":null}
→ {"jsonrpc":"2.0","method":"exit"}
```

Tre regole fanno funzionare la conversazione:

- **stdout trasporta solo messaggi del protocollo**, uno per riga, con un flush dopo ciascuno. Qualunque altra cosa scritta lì diventa un avviso nel report. Scrivi i tuoi log su stderr, o inviali all'host come notifiche `log` (`warning` e `error` compaiono nel report).
- **Rispondi a ogni richiesta**, anche a quelle che non puoi soddisfare, con un oggetto di errore. Ignora le notifiche che non conosci.
- **Le posizioni** sono righe e colonne che partono da 1, con le colonne contate in unità di codice UTF-16 e la colonna finale esclusa ([Posizioni](language-plugins.html#positions)). Per questo il plugin qui sotto conta le colonne con `width()`: `é` è una unità, un'emoji due.

## 2. Errori

A una richiesta che fallisce rispondi con un errore JSON-RPC. L'host ne mostra il `message` all'utente, quindi fai in modo che dica che cosa fare.

| Codice | Quando |
|---|---|
| `-32700` | Una riga che non è JSON valido; rispondi con `"id": null`. |
| `-32601` | Un metodo che il plugin non conosce. |
| `-32602` | Parametri che il plugin non può accettare, come una `apiVersion` che non parla. |
| `-32603` | Qualunque altro errore. |

## 3. Il plugin

Il manifest in alto dichiara il linguaggio (file che finiscono in `.csv`) e le due regole, ciascuna con fonte, motivazione ed esempi, come nel [tutorial in TypeScript](plugin-tutorial.html#2-describe-the-plugin-and-its-rules). `analyze_file` interpreta il testo che riceve (mai il file su disco: le posizioni si riferiscono a questo testo), e `main` è il ciclo del protocollo.

{{include:examples/csv-plugin/plugin.py}}

## 4. Parlargli a mano

Un plugin in un processo separato si può provare senza Qualis: scrivi le richieste sul suo input e leggi le risposte.

```bash
printf '%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"apiVersion":1,"host":{"name":"me","version":"1"}}}' \
  'not json' \
  '{"jsonrpc":"2.0","id":2,"method":"analyzeFile","params":{"file":{"path":"a.csv","absolutePath":"/a.csv","language":"csv"},"content":"a,b\n1, 2\n","rules":[{"id":"csv:padded-field","params":{}}]}}' \
  '{"jsonrpc":"2.0","method":"exit"}' | python3 plugin.py
```

La seconda risposta è l'errore `-32700`; la terza riporta il campo con spazi ` 2` alla riga 2, colonne da 3 a 5.

## 5. Usarlo e controllarlo

Indica il comando nel `qualis.config.json` del progetto da analizzare:

```json title="qualis.config.json"
{
  "plugins": [{ "command": "python3", "args": ["tools/csv-plugin/plugin.py"] }]
}
```

Un plugin avviato da un comando è codice del progetto: `qualis analyze` chiede prima di eseguirlo (`--trust` risponde sì). Per controllare il plugin rispetto al contratto (esempi di ogni regola, intervalli, misure, protocollo):

```bash
qualis plugin check --command python3 tools/csv-plugin/plugin.py
```

Per condividerlo, pubblicalo con un piccolo modulo JavaScript che restituisce il comando, così gli utenti lo installano con npm come qualunque plugin ([Pubblicare su npm un plugin in un processo separato](plugins.html#publishing-a-process-plugin-on-npm)).
