---
title: Tutorial: Plugin in beliebiger Sprache
description: Ein Qualis-Plugin als eigenes Programm schreiben, das JSON-RPC über stdin und stdout spricht, Nachricht für Nachricht, mit dem vollständigen Code eines funktionierenden Plugins in Python.
source: 0b04fdf175f980ae
---
Ein Plugin muss kein JavaScript sein. Jedes Programm kann eines sein: Der Host startet es, und beide tauschen über seine Standardein- und -ausgabe Nachrichten in **JSON-RPC 2.0** aus, ein JSON-Objekt je Zeile. Dieses Tutorial schreibt ein Sprach-Plugin für CSV-Dateien in Python, nur mit der Standardbibliothek, und zwei Regeln aus RFC 4180: ein Datensatz mit mehr oder weniger Feldern als die Kopfzeile und ein mit Leerzeichen aufgefülltes Feld. Jede hier gezeigte Datei ist der Code, den die Tests von Qualis ausführen.

Python wird verwendet, weil die meisten Leser ihm folgen können; in C#, Go, Rust oder Java ist das Protokoll dasselbe. Der [Leitfaden für Sprach-Plugins](language-plugins.html#the-process-protocol) ist die vollständige Referenz des Protokolls.

## 1. Das Gespräch

Der Host sendet die Anfragen einzeln und wartet auf jede Antwort. Eine Anfrage hat eine `id`; die Antwort wiederholt sie, mit einem `result` oder einem `error`.

| Schritt | Der Host sendet | Das Plugin antwortet |
|---|---|---|
| 1 | `initialize` `{ apiVersion: 1, host: { name, version } }` | sein Manifest: ID, Name, Version, Sprachen, Regeln |
| 2 | `prepare` `{ baseDir, files, options, rules }` | `null`, nach etwaiger Arbeit am ganzen Projekt |
| 3 | `analyzeFile` `{ file, content, rules }`, einmal je Datei | eine Dateianalyse: Befunde und Messwerte |
| 4 | `shutdown` `{}` | `null` |
| 5 | die Benachrichtigung `exit` (ohne `id`) | der Prozess endet |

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

Drei Regeln halten das Gespräch am Laufen:

- **stdout enthält nur Protokollnachrichten**, eine je Zeile, mit einem Flush nach jeder. Alles andere, was dort geschrieben wird, wird zu einer Warnung im Bericht. Schreibe eigene Protokolle nach stderr oder sende sie dem Host als `log`-Benachrichtigungen (`warning` und `error` erscheinen im Bericht).
- **Beantworte jede Anfrage**, auch die, die du nicht bedienen kannst, mit einem Fehlerobjekt. Ignoriere Benachrichtigungen, die du nicht kennst.
- **Positionen** sind Zeilen und Spalten ab 1, Spalten in UTF-16-Codeeinheiten gezählt, die Endspalte ausgenommen ([Positionen](language-plugins.html#positions)). Deshalb zählt das Plugin unten Spalten mit `width()`: `é` ist eine Einheit, ein Emoji zwei.

## 2. Fehler

Beantworte eine fehlgeschlagene Anfrage mit einem JSON-RPC-Fehler. Der Host zeigt dem Benutzer dessen `message`, also schreib hinein, was zu tun ist.

| Code | Wann |
|---|---|
| `-32700` | Eine Zeile, die kein gültiges JSON ist; antworte mit `"id": null`. |
| `-32601` | Eine Methode, die das Plugin nicht kennt. |
| `-32602` | Parameter, die das Plugin nicht annehmen kann, etwa eine `apiVersion`, die es nicht spricht. |
| `-32603` | Jeder andere Fehler. |

## 3. Das Plugin

Das Manifest oben deklariert die Sprache (Dateien, die auf `.csv` enden) und die beiden Regeln, jede mit Quelle, Begründung und Beispielen, wie im [TypeScript-Tutorial](plugin-tutorial.html#2-describe-the-plugin-and-its-rules). `analyze_file` parst den Text, den es erhält (nie die Datei auf der Festplatte: Positionen beziehen sich auf diesen Text), und `main` ist die Schleife des Protokolls.

{{include:examples/csv-plugin/plugin.py}}

## 4. Von Hand damit sprechen

Ein Prozess-Plugin lässt sich ohne Qualis ausprobieren: Schreibe Anfragen in seine Eingabe und lies seine Antworten.

```bash
printf '%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"apiVersion":1,"host":{"name":"me","version":"1"}}}' \
  'not json' \
  '{"jsonrpc":"2.0","id":2,"method":"analyzeFile","params":{"file":{"path":"a.csv","absolutePath":"/a.csv","language":"csv"},"content":"a,b\n1, 2\n","rules":[{"id":"csv:padded-field","params":{}}]}}' \
  '{"jsonrpc":"2.0","method":"exit"}' | python3 plugin.py
```

Die zweite Antwort ist der Fehler `-32700`; die dritte meldet das aufgefüllte Feld ` 2` in Zeile 2, Spalten 3 bis 5.

## 5. Verwenden und prüfen

Gib den Befehl in der `qualis.config.json` des zu analysierenden Projekts an:

```json title="qualis.config.json"
{
  "plugins": [{ "command": "python3", "args": ["tools/csv-plugin/plugin.py"] }]
}
```

Ein per Befehl gestartetes Plugin ist Code des Projekts: `qualis analyze` fragt, bevor es ihn ausführt (`--trust` antwortet mit Ja). So prüfst du das Plugin gegen den Vertrag (Beispiele jeder Regel, Bereiche, Messwerte, Protokoll):

```bash
qualis plugin check --command python3 tools/csv-plugin/plugin.py
```

Um es weiterzugeben, veröffentliche es mit einem kleinen JavaScript-Modul, das den Befehl zurückgibt, damit Benutzer es wie jedes Plugin mit npm installieren ([Ein Prozess-Plugin auf npm veröffentlichen](plugins.html#publishing-a-process-plugin-on-npm)).
