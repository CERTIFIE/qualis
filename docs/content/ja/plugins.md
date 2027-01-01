---
title: プラグインを書く
description: Qualis のプラグインを、JavaScript モジュールとして、または任意の言語のプログラムとして書くために必要なものと手順、そしてプロトコルの全体。
source: 3777be7e2f2324a3
---
プラグインは、対応する言語とルールを宣言し、ファイルごとに指摘（言語プラグインなら測定値も）を返します。それ以外（重複の検出、カバレッジ、テスト、新しいコード、評価、品質ゲート、レポート）はすべてコアが行うので、プラグインは小さいままです。

> [!TIP]
> 新しいプログラミング言語を追加しますか？[言語プラグインガイド](language-plugins.html)は完全な技術的契約です。すべてのプロトコルメッセージ、位置、抑制、各メトリクスの正確な定義、エラー処理、テスト、パッケージ化、信頼を扱っています。

## 必要なもの

| 使う言語 | 必要なもの |
|---|---|
| JavaScript または TypeScript | Node.js 20.19（TypeScript のソースをコンパイルせずに実行するには 22.18）と、`definePlugin` と補助関数を提供する `@qualis/plugin-api` パッケージ。 |
| そのほかの言語 | stdin/stdout で JSON-RPC 2.0 のメッセージを 1 行に 1 つずつ読み書きするプログラムだけ。 |

どちらの場合も、すべてのルールに、公式の情報源への参考資料が少なくとも 1 つと、準拠の例と非準拠の例が必要です（[ルールには出典が必要](#rules-need-sources)を参照）。

## 手順

**手順 1. 種類を選ぶ**。 *言語プラグイン* は拡張子に応じてファイルを受け持ち、測定します。*ルールパック* は、既存の言語プラグインのファイルにルールを追加します。[下記](#language-plugins-and-rule-packs)をご覧ください。

**手順 2. チュートリアルに沿って進める**。 どれも、空のフォルダーからテスト済みの完全なプラグインを作ります：[TypeScript](plugin-tutorial.html)、または[任意の言語](process-plugin-tutorial.html)（例は Python）。このリポジトリの外では、インポートをそのまま使えるように、API をソースでの名前でインストールしてください：`npm install @qualis/plugin-api@npm:{{npm-scope}}/qualis-plugin-api`（npmjs から）。

**手順 3. ルールを定義し、各ファイルを解析する**。 有効なルールの指摘を返します。言語プラグインの場合は、ファイルの測定値も返します（[契約](#the-contract)を参照）。

**手順 4. 検査して試す**。 `qualis plugin check <module>`（または `qualis plugin check --command <program> [args…]`）は、すべてのルールの例を実行し、すべての結果を契約に照らして検査します。次に、リポジトリの `qualis.config.json` の `plugins` にプラグインを追加し（[プラグインを追加する](add-plugins.html)を参照）、`qualis rules` と `qualis analyze` を実行します。

**手順 5. 公開する**。 自分のリポジトリで、たとえば npm の `qualis-plugin-<language>` として公開するか、このリポジトリの `plugins/<name>` へのプルリクエストとして提出します（[貢献する](contributing.html)を参照）。

## 言語プラグインとルールパック

| 種別 | ファイルの受け持ち | 返すもの | 例 |
|---|---|---|---|
| `language`（既定） | あり：自身の拡張子を持つファイル | 指摘と測定値 | `@qualis/plugin-typescript`, `@qualis/plugin-csharp`、`@qualis/plugin-ruby` |
| `rule-pack` | なし：記載した言語のファイルを受け取ります。ファイルは言語プラグインが受け持ちます | 指摘のみ | `@qualis/plugin-eslint`, `@qualis/plugin-roslyn`, `@qualis/plugin-rubocop`, `@qualis/plugin-brakeman` |

ルールパックは、メトリクスを実装し直すことなく、既存のアナライザー（ESLint、Roslyn、Semgrep、チーム独自の検査）を組み込みます。ルールは `supersedes: ["other-plugin:rule"]` を宣言できます。そのルールが有効で、パックの準備が成功しているあいだ、置き換えられたルールは実行されないので、同じ問題が二重に報告されることはありません。パックが `prepare` で例外を投げた場合（たとえばプロジェクトがビルドできないとき）、そのルールは警告を出して飛ばされ、置き換えられたルールは通常どおり実行されます。

## 契約

プラグインは **マニフェスト** を公開します（[スキーマ](schemas/plugin-manifest.schema.json)）：

| フィールド | 意味 |
|---|---|
| `apiVersion` | `1`. |
| `kind` | `language`（既定）または `rule-pack`。 |
| `id` | 小文字の id。ルールの id は `id:` で始まる必要があります。 |
| `name`, `version`, `description` | 表示用の情報。 |
| `languages` | 言語の id とファイルの拡張子（`.py`）。小文字で書きます。 |
| `rules` | ルールの定義：id、名前、言語、種類、重大度、タグ、既定の状態、修正工数、説明、根拠、例、パラメーター、そして **少なくとも 1 つの参考資料**。 |

言語プラグインは、ファイルごとに **ファイル解析** を返します（[スキーマ](schemas/file-analysis.schema.json)）。ルールパックは `issues` と `diagnostics` だけを返します：

| フィールド | 必須 | 意味 |
|---|---|---|
| `issues` | はい | ルールの id、メッセージ、範囲、任意で副次的な位置と工数。報告できるのは有効なルールだけです。 |
| `measures` | はい | `lines`、`ncloc`、`commentLines`、`functions`、`classes`、`statements`、`complexity`、`cognitiveComplexity`。定義は[メトリクス](metrics.html)にあります。 |
| `functions` | いいえ | 関数ごとのメトリクス。関数の統計、ホットスポット、保守性指数に必要です。 |
| `halstead` | いいえ | ファイル単位の Halstead の計数。 |
| `codeLines` | いいえ | コードを含む行。新しいコードを正確に測定するために使います。 |
| `executableLines` | いいえ | カバレッジツールが実行可能とみなす行。カバレッジのレポートにないファイルでは、これがカバー対象の行になります。 |
| `cpdTokens` | いいえ | 重複の検出に使う、ソースの順に並んだトークンと、そのテキストと行。 |
| `diagnostics` | いいえ | 構文エラーなどの警告。 |

## 同じプロセスで動くプラグイン（JavaScript）

既定のエクスポートが、プラグインオブジェクト、またはそれを返す関数である npm パッケージ（[チュートリアル：TypeScript プラグイン](plugin-tutorial.html)で完全なものを作ります）：

```ts title="index.ts"
import { definePlugin, LineIndex, PLUGIN_API_VERSION } from "@qualis/plugin-api";

export default definePlugin({
  apiVersion: PLUGIN_API_VERSION,
  id: "yaml",
  name: "YAML",
  version: "1.0.0",
  languages: [{ id: "yaml", name: "YAML", extensions: [".yml", ".yaml"] }],
  rules: [/* rule definitions with references */],
  analyzeFile({ content, rules }) {
    const lines = new LineIndex(content);
    return {
      issues: [],
      measures: { lines: lines.lineCount, ncloc: 0, commentLines: 0, functions: 0, classes: 0, statements: 0, complexity: 0, cognitiveComplexity: 0 },
    };
  },
});
```

任意の `prepare({ baseDir, files, options, rules, log })` は、ファイルの前に 1 回実行されます（`rules` には、有効なプラグインのルールが入ります。TypeScript プラグインはここでプログラムを構築します）。`dispose()` は最後に 1 回実行されます。`@qualis/plugin-api` は、`HalsteadCounter`、`Suppressions`（`qualis-ignore-*` ディレクティブ）、`LineIndex` も提供します。

## 別プロセスで動くプラグイン（任意の言語）

どの実行可能ファイルもプラグインになれます。ホストは設定されたコマンドでそれを起動し、標準入出力を通じて **JSON-RPC 2.0** で、**1 行に 1 つの JSON メッセージ** をやり取りします（UTF-8、末尾は `\n`）。標準エラーはログに自由に使えます。

```json title="qualis.config.json"
{ "plugins": [{ "command": "dotnet", "args": ["tools/MyPlugin.dll"], "options": { "strict": true } }] }
```

| 段階 | メッセージ | 応答 |
|---|---|---|
| 1 | リクエスト `initialize` `{ apiVersion: 1, host: { name, version } }` | マニフェスト |
| 2 | リクエスト `prepare` `{ baseDir, files: [{ path, absolutePath, language }], options, rules: [{ id, params }] }` | `null` |
| 3 | リクエスト `analyzeFile` `{ file, content, rules: [{ id, params }] }`、ファイルごとに 1 回 | ファイル解析 |
| 4 | リクエスト `shutdown` `{}` | `null` |
| 5 | 通知 `exit` | プロセスが終了 |

プラグインはいつでも通知 `log` `{ level: "debug" | "info" | "warning" | "error", message }` を送信できます。警告とエラーはレポートの診断に表示されます。エラーには、標準の JSON-RPC エラーオブジェクトで応答します。リクエストは 1 つずつ送信されます。

```text title="stdin / stdout"
→ {"jsonrpc":"2.0","id":1,"method":"initialize","params":{"apiVersion":1,"host":{"name":"qualis","version":"0.1.0"}}}
← {"jsonrpc":"2.0","id":1,"result":{"apiVersion":1,"id":"python","name":"Python","version":"0.1.0","languages":[…],"rules":[…]}}
→ {"jsonrpc":"2.0","id":2,"method":"prepare","params":{"baseDir":"/repo","files":[…],"options":{}}}
← {"jsonrpc":"2.0","id":2,"result":null}
→ {"jsonrpc":"2.0","id":3,"method":"analyzeFile","params":{"file":{"path":"app.py",…},"content":"…","rules":[{"id":"python:bare-except","params":{}}]}}
← {"jsonrpc":"2.0","id":3,"result":{"issues":[…],"measures":{…}}}
```

ホストは、マニフェストとすべての結果をスキーマで検証し、無効な応答は明確なエラーで拒否します。制限時間：`initialize` は 30 秒、`prepare` は 30 分、`analyzeFile` は 1 回につき 2 分、`shutdown` は 10 秒。

### プロセスプラグインを npm で公開する

JavaScript モジュールは、プラグインオブジェクトを返す代わりに、プロセスの起動をホストに依頼できます。そのため、ほかの言語で書いたプラグインも、通常のパッケージと同じようにインストールして指定できます：

```js title="index.js"
import { fileURLToPath } from "node:url";

export default () => ({ command: "dotnet", args: [fileURLToPath(new URL("./bin/MyPlugin.dll", import.meta.url))] });
```

`@qualis/plugin-roslyn` はこの仕組みで動きます。モジュールは .NET 10 がインストールされているかを確認し、.NET の補助プログラムのコマンドを返すか、実行できない理由を `prepare` で説明する代替のルールパックを返します。

`@qualis/plugin-rubocop` と `@qualis/plugin-brakeman` は Qualis のプロセス内にとどまり、`@qualis/plugin-api` の `runTool` を使って、`prepare` でマシンのプログラムを実行します。プログラムは `PATH` のフォルダーだけから探し、プラグインのフォルダーで実行します。分析対象プロジェクトの中では、読み込むコードを指定する設定をプログラムが読むおそれがあるためです。

> [!TIP]
> [チュートリアル：任意の言語のプラグイン](process-plugin-tutorial.html)では、完全なプロセスプラグインを Python で、メッセージを 1 つずつ追いながら作ります。Roslyn ルールパック（`plugins/roslyn/dotnet`）は C# で書かれた、より大きな例です。`@qualis/plugin-api` の `runStdioPlugin()` を使うと、どの JavaScript プラグインも同じプロトコルで提供できます。

## ルールには出典が必要

スキーマでは、ルールごとに少なくとも 1 つの参考資料が必須です。カタログの信頼性を保つために：

- どのルールも、その分野の権威が公開したドキュメントに基づかせてください。言語やプラットフォームの提供元、標準（CWE、ISO、NIST、IETF）、または OWASP です。
- 問題は `rationale` で **自分の言葉で** 説明し、`references` では該当する節に直接リンクします。権威ある資料が形式を定義していても落とし穴に触れていない場合（ファイル形式の仕様が、重複したキーの扱いを述べていることはまれです）は、問題の原因となる動作を定義している節にリンクし、その結果を `rationale` で説明します。
- 非準拠の例と準拠の例を 1 つずつ示し、前者でルールが指摘を出し、後者では出さないことをテストします。
- コードの良し悪しを人しか判断できない場合は、脆弱性よりセキュリティホットスポットを選びます。
