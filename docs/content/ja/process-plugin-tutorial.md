---
title: チュートリアル：任意の言語のプラグイン
description: Qualis のプラグインを、stdin と stdout を通じて JSON-RPC で通信する独立したプログラムとして、メッセージごとに解説しながら、動作する Python プラグインの完全なコードとともに作成します。
source: 0b04fdf175f980ae
---
プラグインは JavaScript である必要はありません。どのようなプログラムでもプラグインになれます。ホストがプログラムを起動し、標準入出力を通じて **JSON-RPC 2.0** のメッセージを、1 行に 1 つの JSON オブジェクトとしてやり取りします。このチュートリアルでは、標準ライブラリだけを使った Python で CSV ファイル用の言語プラグインを作り、RFC 4180 に基づく 2 つのルールを加えます。ヘッダーよりフィールドが多い、または少ないレコードと、空白で埋められたフィールドです。ここに示すファイルはすべて、Qualis のテストが実行しているコードです。

Python を使うのは、ほとんどの読者が理解できるからです。C#、Go、Rust、Java でもプロトコルは同じです。プロトコルの完全なリファレンスは[言語プラグインガイド](language-plugins.html#the-process-protocol)です。

## 1. 対話

ホストはリクエストを 1 つずつ送り、それぞれの応答を待ちます。リクエストには `id` があり、応答は同じ id とともに `result` か `error` を返します。

| 段階 | ホストの送信 | プラグインの応答 |
|---|---|---|
| 1 | `initialize` `{ apiVersion: 1, host: { name, version } }` | マニフェスト：id、名前、バージョン、言語、ルール |
| 2 | `prepare` `{ baseDir, files, options, rules }` | `null`。プロジェクト全体に対する作業があれば、それを終えてから |
| 3 | `analyzeFile` `{ file, content, rules }`、ファイルごとに 1 回 | ファイル解析：指摘と測定値 |
| 4 | `shutdown` `{}` | `null` |
| 5 | `exit` 通知（`id` なし） | プロセスが終了 |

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

対話を成り立たせるルールは 3 つです。

- **stdout にはプロトコルのメッセージだけを流します**。1 行に 1 つで、そのたびにフラッシュします。それ以外の出力はレポートの警告になります。自分のログは stderr に書くか、`log` 通知としてホストに送ります（`warning` と `error` はレポートに表示されます）。
- **すべてのリクエストに応答します**。対応できないリクエストにも、エラーオブジェクトで応答します。知らない通知は無視します。
- **位置** は 1 から始まる行と列で、列は UTF-16 コード単位で数え、終了列は含みません（[位置](language-plugins.html#positions)）。以下のプラグインが `width()` で列を数えるのはこのためです。`é` は 1 単位、絵文字は 2 単位です。

## 2. エラー

失敗したリクエストには JSON-RPC エラーで応答します。ホストはその `message` をユーザーに表示するので、何をすればよいかを書きます。

| コード | 使う場面 |
|---|---|
| `-32700` | 有効な JSON ではない行。`"id": null` で応答します。 |
| `-32601` | プラグインが知らないメソッド。 |
| `-32602` | プラグインが受け付けられないパラメーター。対応していない `apiVersion` など。 |
| `-32603` | その他の失敗。 |

## 3. プラグイン

先頭のマニフェストは、言語（`.csv` で終わるファイル）と 2 つのルールを宣言します。それぞれに出典、根拠、例があるのは、[TypeScript のチュートリアル](plugin-tutorial.html#2-describe-the-plugin-and-its-rules)と同じです。`analyze_file` は受け取ったテキストを解析します（ディスク上のファイルは決して読みません。位置はこのテキストに対するものだからです）。`main` はプロトコルのループです。

{{include:examples/csv-plugin/plugin.py}}

## 4. 手作業で対話する

プロセスプラグインは Qualis なしでも試せます。入力にリクエストを書き込み、応答を読み取ります。

```bash
printf '%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"apiVersion":1,"host":{"name":"me","version":"1"}}}' \
  'not json' \
  '{"jsonrpc":"2.0","id":2,"method":"analyzeFile","params":{"file":{"path":"a.csv","absolutePath":"/a.csv","language":"csv"},"content":"a,b\n1, 2\n","rules":[{"id":"csv:padded-field","params":{}}]}}' \
  '{"jsonrpc":"2.0","method":"exit"}' | python3 plugin.py
```

2 番目の応答はエラー `-32700` です。3 番目は、2 行目の 3～5 列にある、空白で埋められたフィールド ` 2` を報告します。

## 5. 使用して検査する

解析するプロジェクトの `qualis.config.json` でコマンドを指定します。

```json title="qualis.config.json"
{
  "plugins": [{ "command": "python3", "args": ["tools/csv-plugin/plugin.py"] }]
}
```

コマンドで起動されるプラグインはプロジェクトのコードです。`qualis analyze` は実行する前に確認します（`--trust` は「はい」と答えたことになります）。プラグインを契約に照らして検査するには（各ルールの例、範囲、測定値、プロトコル）：

```bash
qualis plugin check --command python3 tools/csv-plugin/plugin.py
```

共有するには、コマンドを返す小さな JavaScript モジュールとともに公開します。そうすれば、ユーザーはほかのプラグインと同じように npm でインストールできます（[プロセスプラグインを npm で公開する](plugins.html#publishing-a-process-plugin-on-npm)）。
