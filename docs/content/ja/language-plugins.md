---
title: 言語プラグインガイド
description: 新しいプログラミング言語を追加する作者のための、Qualis 言語プラグインの完全な技術契約です。プロトコル、マニフェスト、ルール、指摘、位置、抑制、すべてのメトリクス、エラー、テスト、パッケージ化、信頼を扱います。
source: 94d3320cba1805f7
---
このガイドは、Qualis にプログラミング言語を追加する作者のためのリファレンスです。ホストが何を送り、言語プラグインが何を応答しなければならず、コアがそれぞれの値をどう使うかを、メッセージごと、フィールドごとに説明します。[プラグインを書く](plugins.html)は短い入門で、このページは契約の全体です。ここに書かれていることはすべて、このバージョンのホストのコード（[`packages/core/src/plugins`]({{tree-url}}/packages/core/src/plugins)、[`packages/core/src/analyze.ts`]({{tree-url}}/packages/core/src/analyze.ts)）、API パッケージ（[`packages/plugin-api`]({{tree-url}}/packages/plugin-api)）、スキーマ（[`packages/schema/schemas`]({{tree-url}}/packages/schema/schemas)）と一致しています。

正しい言語プラグインは、担当する各ファイルについて、有効なルールの指摘だけを正確な位置で返し、抑制コメントに従い、以下の定義どおりの測定値を返します。これにより、その言語のファイルは TypeScript や C# のファイルと同じ方法で測定されます。

## プラグインの役割とコアの役割

| プラグイン | コア |
|---|---|
| 言語 id、ファイル拡張子、ルールを宣言します（マニフェスト）。 | ファイルを見つけ、拡張子によって 1 つのプラグインに割り当て、読み取ります（UTF-8、BOM は除去）。 |
| 各ファイルを構文解析し、有効なルールを実行します。 | どのルールを有効にするか、そのパラメーター、重大度、スコープ（本番コードかテストコードか）を決めます。 |
| `qualis-ignore-*` の抑制コメントを適用します。 | 無効なルール、そのファイルで除外されたルール、テストコードでは対象外のルールの指摘を取り除きます。 |
| ファイルと各関数の測定値、Halstead の数、コード行、実行可能行、重複検出用のトークンを返します。 | それ以外のすべてを計算します：重複、カバレッジ、テスト、新しいコード、評価、技術的負債、保守性指数、ホットスポット、品質ゲート、レポート。 |

プラグインから見える設定は自分のオプションだけです。カバレッジや git を読むことも、評価を計算することもありません。構文解析と測定だけに専念させてください。

## 通信方式を選ぶ

| | 同じプロセスのモジュール | 別プロセス |
|---|---|---|
| 記述する言語 | JavaScript または TypeScript | あらゆる言語 |
| 実行場所 | Qualis の Node.js プロセスの中 | 子プロセス。stdin/stdout を通じた JSON-RPC 2.0 |
| エントリーポイント | npm パッケージの既定のエクスポート：プラグインオブジェクト、またはそれを返す関数（非同期でも可） | 設定された `command` と `args` で起動される任意の実行ファイル |
| 結果の検証 | マニフェストは常に検証。ファイルの結果は `--strict-plugins` の場合のみ | マニフェストとすべての結果を常に検証 |
| 主な用途 | npm で入手できるパーサー（TypeScript コンパイラ、WebAssembly 版の tree-sitter） | その言語自身のコンパイラやパーサー（C# は Roslyn、Python は `ast`、Go は `go/parser`） |
| 参考実装 | [`plugins/csharp`]({{tree-url}}/plugins/csharp)（tree-sitter）、[`plugins/typescript`]({{tree-url}}/plugins/typescript) | [`plugins/roslyn/dotnet`]({{tree-url}}/plugins/roslyn/dotnet) |

どちらの場合も、その言語の公式パーサーを選んでください。測定値の質は構文木の質で決まります。構文エラーに強いパーサー（tree-sitter、Roslyn、TypeScript コンパイラ）なら、コンパイルできないファイルでも測定できます。

## ライフサイクル

解析のたびに、設定された各プラグインが 1 回読み込まれ、その後次のように進みます。

1. **initialize**（プロセスプラグインのみ。モジュールは直接読み取られます）：ホストがマニフェストを要求し、検証します。
2. **prepare** は 1 回だけ、プラグインに割り当てられた全ファイルと有効なルールを渡して呼び出されます。この解析でプラグインが 1 つ以上のファイルを担当する場合にだけ呼び出されます。
3. **analyzeFile** はファイルごとに 1 回、**一度に 1 リクエストずつ**、ファイルが見つかった順に呼び出されます。異なるプラグインは互いに並行して動きますが、1 つのプラグインが同時に 2 つのリクエストを受け取ることはありません。
4. **shutdown**（モジュールでは `dispose()`）は、解析が失敗した場合も含め、最後に 1 回呼び出されます。プロセスにはその後 `exit` 通知が届きます。

リクエスト間で状態を保持してもかまいません。`prepare` でプロジェクト全体のモデル（型、シンボルテーブル、コンパイル）を構築し、各ファイルで再利用してください。プラグインは解析のたびに起動し直されるため、キャッシュを実行間で残す必要はありません。ソリューション（1 つのフォルダーに複数のプロジェクト）では、各プロジェクトがそれぞれ独立した解析となり、独自のプラグインインスタンスを持ちます。

## プロセスプロトコル

ホストは、作業ディレクトリ `cwd`（プロジェクトのルートからの相対パス。既定値もルート）と、Qualis の環境変数に `env` を加えたもので `command args` を起動します。その後、子プロセスの標準ストリームを通じて **JSON-RPC 2.0**（[仕様](https://www.jsonrpc.org/specification)）で通信します。

- **stdin と stdout にはプロトコルのメッセージだけを流します**。1 行に 1 つの JSON オブジェクトを、UTF-8 で、末尾に `\n` を付けて送ります。JSON を複数行に整形したり、stdout にほかのものを書いたりしないでください。JSON ではない行はすべて、レポートの診断の警告になります（"wrote a non-JSON line to stdout"）。メッセージごとにフラッシュしてください。
- **stderr は自由に使えます**。自分のログに使ってください。ホストは最後の 8 KB を保持し、プロセスが予期せず終了したときに表示します。
- リクエスト id はホストが選ぶ整数です。すべてのリクエストに同じ `id` で、`result` か `error` のどちらか一方だけを付けて応答します。
- 知らない通知（`id` のないメッセージ）は無視し、知らないリクエストにはエラー `-32601`（メソッドが見つからない）で応答します。

### initialize

```json title="request"
{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"apiVersion":1,"host":{"name":"qualis","version":"0.1.1"}}}
```

| パラメーター | 種類 | 意味 |
|---|---|---|
| `apiVersion` | `1` | ホストが使う契約のバージョン。実装していないバージョンの場合は、エラー `-32602`（パラメーターが無効）と明確なメッセージで応答します。 |
| `host.name`, `host.version` | 文字列 | 自分のログ用のみ。 |

**結果**：マニフェスト（[マニフェスト](#the-manifest)を参照）。タイムアウト：30 秒。マニフェストが無効な場合、スキーマ違反を列挙したエラーで解析が止まります。

### prepare

```json title="request"
{"jsonrpc":"2.0","id":2,"method":"prepare","params":{"baseDir":"/work/repo","files":[{"path":"src/app.py","absolutePath":"/work/repo/src/app.py","language":"python"}],"options":{"strict":true},"rules":[{"id":"python:bare-except","params":{}}]}}
```

| パラメーター | 種類 | 意味 |
|---|---|---|
| `baseDir` | 文字列 | プロジェクトのルートの絶対パス。 |
| `files[]` | `{ path, absolutePath, language }` | この解析でこのプラグインに割り当てられたすべてのファイル。`path` は `baseDir` からの相対パスで、スラッシュ区切りです。レポートでファイルを識別するものです。`language` は宣言した言語 id のいずれかです。 |
| `options` | オブジェクト | `qualis.config.json` にあるこのプラグインのエントリの `options` を、書かれたとおりに渡します（ない場合は `{}`）。検証はプラグイン側で行ってください。 |
| `rules[]` | `{ id, params }` | この解析で有効な、このプラグインのルール（各 `analyzeFile` が受け取るものと同じリスト）。 |

**結果**：`null`。タイムアウト：30 分。プロジェクトをビルドまたは復元するプラグインのためです。`prepare` はプロジェクト全体の作業に使い、ユーザーを二重に待たせるファイル単位の作業には決して使わないでください。

### analyzeFile

```json title="request"
{"jsonrpc":"2.0","id":3,"method":"analyzeFile","params":{"file":{"path":"src/app.py","absolutePath":"/work/repo/src/app.py","language":"python"},"content":"def f(x):\n    ...\n","rules":[{"id":"python:bare-except","params":{}}]}}
```

| パラメーター | 種類 | 意味 |
|---|---|---|
| `file` | `{ path, absolutePath, language }` | `prepare` と同じ。 |
| `content` | 文字列 | UTF-8 としてデコードしたファイルのテキスト。バイトオーダーマークは含みません。ディスク上のファイルではなく、この文字列を解析してください。返す位置はすべてこの文字列に対するものです。 |
| `rules[]` | `{ id, params }` | 有効なルールと、実際に適用されるパラメーター。宣言されたパラメーターはすべて含まれ、設定の値が宣言された型であればその値、そうでなければ既定値になります。 |

**結果**：ファイル解析（[ファイル解析](#the-file-analysis)を参照）。タイムアウト：ファイルごとに 2 分。2 MB を超えるファイルは送られません（コアが、生成または圧縮されたコードとしてスキップします）。

### shutdown と exit

`shutdown`（パラメーター `{}`、タイムアウト 10 秒）は、リソースを解放するようプラグインに求めます。`null` で応答してください。続いて `exit` 通知が届くので、プロセスを終了します。2 秒たっても終了しない場合は、ホストが強制終了します。

### log（プラグイン → ホスト）

```json title="notification"
{"jsonrpc":"2.0","method":"log","params":{"level":"warning","message":"pyproject.toml not found: using Python 3.12 grammar"}}
```

いつでも送信できます。`warning` と `error` は、プラグイン id に関連付けられたレポートの診断になります。`debug` と `info` は `qualis analyze --verbose` の場合だけ出力されます。1 つのファイルに関する問題であれば、そのファイルの結果の `diagnostics` に加えるほうが適切です。ファイルのパスが含まれるからです。

### エラー

失敗したリクエストには標準の JSON-RPC エラーオブジェクトで応答します。ホストは `message` をユーザーに表示するので、具体的に書いてください。

| コード | 用途 |
|---|---|
| `-32700` | 有効な JSON ではない行（`id: null` で応答）。 |
| `-32601` | 不明なメソッド。 |
| `-32602` | 無効なパラメーター。対応していない `apiVersion` や無効な `options` など。 |
| `-32603` | その他の失敗。 |

### 一連のやり取り

```text title="stdin / stdout"
→ {"jsonrpc":"2.0","id":1,"method":"initialize","params":{"apiVersion":1,"host":{"name":"qualis","version":"0.1.1"}}}
← {"jsonrpc":"2.0","id":1,"result":{"apiVersion":1,"id":"python","name":"Python","version":"0.1.0","languages":[{"id":"python","name":"Python","extensions":[".py"]}],"rules":[…]}}
→ {"jsonrpc":"2.0","id":2,"method":"prepare","params":{"baseDir":"/work/repo","files":[…],"options":{},"rules":[{"id":"python:bare-except","params":{}}]}}
← {"jsonrpc":"2.0","id":2,"result":null}
→ {"jsonrpc":"2.0","id":3,"method":"analyzeFile","params":{"file":{…},"content":"…","rules":[…]}}
← {"jsonrpc":"2.0","method":"log","params":{"level":"debug","message":"parsed src/app.py in 4 ms"}}
← {"jsonrpc":"2.0","id":3,"result":{"issues":[…],"measures":{…},"functions":[…],"halstead":{…},"codeLines":[…],"executableLines":[…],"cpdTokens":[…]}}
→ {"jsonrpc":"2.0","id":4,"method":"shutdown","params":{}}
← {"jsonrpc":"2.0","id":4,"result":null}
→ {"jsonrpc":"2.0","method":"exit"}
```

`@qualis/plugin-api` の `runStdioPlugin(plugin)`（[`packages/plugin-api/src/stdio.ts`]({{tree-url}}/packages/plugin-api/src/stdio.ts)）は、プラグイン側の参考実装で、90 行です。[`plugins/roslyn/dotnet/Qualis.Roslyn/PluginServer.cs`]({{tree-url}}/plugins/roslyn/dotnet/Qualis.Roslyn/PluginServer.cs) は同じループを C# で書いたものです。

## API パッケージ

`@qualis/plugin-api` には、契約の型と、同じプロセスで動くプラグインが使う補助機能が含まれます。

| エクスポート | 説明 |
|---|---|
| `definePlugin`, `defineRule`, `PLUGIN_API_VERSION` | プラグインオブジェクト（言語プラグインまたはルールパック）とルール定義に型を付けます。API のバージョンは `1` です。 |
| `PluginManifest`, `RuleDefinition`, `Reference`, `RuleParameter`, `LanguageDescriptor` | マニフェストとその構成要素。 |
| `AnalyzeFileRequest`, `PrepareContext`, `EnabledRule` | `analyzeFile` と `prepare` が受け取るもの。 |
| `FileAnalysis`, `RulePackAnalysis`, `FileMeasures`, `PluginIssue`, `TextRange`, `SecondaryLocation`, `PluginDiagnostic`, `FunctionMetrics`, `HalsteadCounts`, `CpdToken` | それらが返すもの。 |
| `LineIndex` | [行の規則](#positions)に従った、テキスト内オフセットの行と列の位置。 |
| `Suppressions`, `CommentInfo` | ファイルのコメントにある抑制ディレクティブ。 |
| `HalsteadCounter` | Halstead の測定値のために演算子とオペランドを数えます。 |
| `runStdioPlugin` | プラグインオブジェクトをプロセスプロトコルで提供します。 |

## 同じプロセスのインターフェイス

モジュールの既定のエクスポートは、プラグインオブジェクトか、それを返す関数です（関数は引数を受け取りません。オプションは `prepare` で届きます）。オブジェクトはマニフェストと 3 つのメソッドからなり、型は `@qualis/plugin-api` のものです。

```ts title="src/index.ts"
import { definePlugin, LineIndex, PLUGIN_API_VERSION, Suppressions, type FileAnalysis } from "@qualis/plugin-api";
import { RULES } from "./rules.js";

export default async function createPlugin() {
  const parser = await loadParser(); // once per process
  return definePlugin({
    apiVersion: PLUGIN_API_VERSION,
    id: "go",
    name: "Go",
    version: "1.0.0",
    languages: [{ id: "go", name: "Go", extensions: [".go"] }],
    rules: RULES.map((r) => r.definition),
    prepare({ baseDir, files, options, rules, log }) {
      // project-wide work; throw to report that the plugin cannot run
    },
    analyzeFile({ file, content, rules }): FileAnalysis {
      const tree = parser.parse(content);
      const lines = new LineIndex(content);
      // … issues, measures, functions, halstead, codeLines, executableLines, cpdTokens
    },
    dispose() {
      parser.delete();
    },
  });
}
```

`prepare` と `analyzeFile` は同期でも、Promise を返してもかまいません。`prepare` の `log.log(level, message)` は `log` 通知と同じように動きます。モジュールは代わりに `{ command, args, env }` を返して、プロセスとして起動させることもできます（[パッケージ化](#packaging)を参照）。

## マニフェスト

スキーマ：[`plugin-manifest.schema.json`](schemas/plugin-manifest.schema.json)。ホストはプラグインの読み込み時に検証し、違反が 1 つでもあればプラグインを拒否します。

| フィールド | 必須 | ルール |
|---|---|---|
| `apiVersion` | はい | `1`. |
| `kind` | いいえ | `language`（既定）または `rule-pack`。このガイドは `language` を扱います。 |
| `id` | はい | `^[a-z][a-z0-9-]*$`。たとえば `go`、`python`、`kotlin`。すべてのルール id の接頭辞になり、レポートでプラグインを識別します。同じ id のプラグインが 2 つ読み込まれると、解析が止まります。 |
| `name` | はい | 表示名：`Go`。 |
| `version` | はい | プラグインのバージョン（semver を推奨）。レポートの `tool.plugins` に記録されます。 |
| `description`, `homepage` | いいえ | 表示用の情報。 |
| `languages[]` | はい、1 つ以上 | `{ id, name, extensions }`。`id` は `^[a-z][a-z0-9+#.-]*$` に一致し、`extensions` は小文字で、ドットで始まります（`^\.[a-z0-9.+-]+$`）。 |
| `rules[]` | はい（空でも可） | ルールの定義（[ルール](#rules)を参照）。どの id も `<plugin id>:` で始まり、一意でなければなりません。 |

**ファイルの割り当て方法**。 コアは各ファイルのパスを小文字にし、末尾が一致する登録済み拡張子のうち **最も長い** ものを使います。そのため `.d.ts` は `.ts` とは別に担当でき、`App.GO` は `.go` に属します。2 つの言語プラグインが同じ拡張子を宣言した場合は、設定で先に書かれたほうが担当し、レポートに警告が追加されます。言語 id は慎重に選んでください。ルールパックは言語 id でファイルを選ぶため、`go` は、今後ルールを追加するどのプラグインにとっても Go を意味する必要があります。ファイルは拡張子でのみ担当できます。拡張子そのものを名前とするファイル（`.env`）は含まれますが、共通の拡張子を持たない名前（`Dockerfile`、`.env.local`）は現在は担当できません。

## ルール

スキーマ：[`common.schema.json`](schemas/common.schema.json) の `RuleDefinition`。ルールのメタデータは、ユーザーが `qualis rules`、レポート、ルールカタログで読むものです。つまり飾りではなく、製品の一部です。

| フィールド | 必須 | 意味 |
|---|---|---|
| `id` | はい | `<plugin id>:<rule name>`。`^[a-z][a-z0-9-]*:[a-z0-9][a-z0-9-]*$` に一致します。たとえば `go:unchecked-error`。公開した id の名前は決して変えないでください。設定や抑制コメントが参照しています。 |
| `name` | はい | 期待されることを述べる文："Errors returned by functions should be checked"。 |
| `languages` | はい | ルールが適用される言語 id。**ホストはこのフィールドで絞り込みません**。複数の言語を持つプラグインは、どのファイルでも同じ有効なルールを受け取るので、`file.language` に適用されないルールは自分で飛ばす必要があります。 |
| `type` | はい | `bug`（信頼性）、`vulnerability`（セキュリティ）、`security-hotspot`（人によるレビューが必要な、セキュリティに関わるコード）、または `code-smell`（保守性）。種類によって、指摘がどの評価に影響するか、技術的負債に数えるか（コードスメルのみ）が決まります。 |
| `severity` | はい | `blocker`、`critical`、`major`、`minor`、`info`。バグの最も高い重大度が信頼性の評価を決めます（blocker は E、critical は D、major は C、minor は B、info は A）。脆弱性とセキュリティも同様です。既定の品質ゲートは、blocker が 1 つでもあれば不合格になります。ユーザーは重大度を上書きできます。 |
| `tags` | はい（空でも可） | 小文字のキーワード。CWE がある場合は含めます（`cwe-396`）。 |
| `enabledByDefault` | はい | 誤検出が少なく、どのプロジェクトも従うべきルールは `true`。意見が分かれるルールや指摘の多いルールは `false`。 |
| `effortMinutes` | はい | 指摘 1 件を修正する標準的な時間。コードスメルではこれが技術的負債となり、保守性の評価を決めます。工数がケースによって変わる場合（たとえば関数がしきい値を超えた量に比例する場合）は、指摘が独自の `effortMinutes` を持てます。 |
| `scope` | いいえ | `main`（本番コード）、`test`、または `all`。既定値：バグは `all`、その他の種類は `main`。適用するのはコアで、プラグインはテストファイルもほかと同じように解析します。 |
| `description` | はい | ルールが報告する内容を 1、2 文で。 |
| `rationale` | はい | なぜ重要かを、参考資料に沿って **自分の言葉で** 説明します。 |
| `exceptions` | いいえ | ルールが意図的に報告しないケース。 |
| `noncompliantExample`, `compliantExample` | いいえ、ただし期待される | プラグインの言語で書かれた、構文解析できる完全なコード片。前者でルールが指摘を出し、後者では出さないことを、テストで確認しなければなりません。 |
| `params[]` | いいえ | `{ name, description, type, default }`。`name` は `^[a-zA-Z][a-zA-Z0-9]*$` に一致し、`type` は `integer`、`number`、`string`、`boolean` のいずれかです。コアは設定値の型を確認し、合わない場合は警告を出して既定値を使います。 |
| `references[]` | はい、1 つ以上 | `{ publisher, id?, title, url }`。`url` は `https://` で始まる必要があります。 |
| `supersedes[]` | いいえ | このルールが実行されるときに置き換えるルールの id。ルールパック向けです（[プラグインを書く](plugins.html#language-plugins-and-rule-packs)を参照）。 |

### 参考資料

どのルールも、その分野の権威が公開した出典を少なくとも 1 つ挙げ、該当する節に直接リンクします。

- 言語仕様または提供元のドキュメント（Go の仕様、Python Language Reference と PEP、Microsoft Learn、docs.oracle.com）
- 標準：MITRE CWE、ISO/IEC 5055（OMG ASCQM）、NIST、IETF の RFC、セキュリティについては OWASP のチートシート
- メトリクスについては原著論文（循環的複雑度は McCabe、認知的複雑度は Campbell）

ブログ、質問サイト、競合する解析ツールのドキュメントを権威として引用したり、その文章を写したりしないでください。根拠は自分で書きます。コードが悪用可能かどうかを人しか判断できない場合は、`vulnerability` より `security-hotspot` を選びます。プラグインの参考資料は 1 つのモジュールにまとめ（[`plugins/csharp/src/references.ts`]({{tree-url}}/plugins/csharp/src/references.ts) が手本です）、各 URL は一度開いて確認してください。

### メトリクスに関するルール

メトリクスを判定するルール（関数の複雑度、パラメーター数、ファイルの長さ）は、`functions` と `measures` で返す値をそのまま読み、しきい値をパラメーターとして持ちます。言語が同じように判定されるよう、同梱プラグインの既定値を使ってください：関数ごとの認知的複雑度が 15 を超える（既定で有効）、循環的複雑度が 10 を超える（NIST SP 500-235、既定で無効）、パラメーターが 7 個を超える（ISO/IEC 5055）。

## ファイル解析

スキーマ：[`file-analysis.schema.json`](schemas/file-analysis.schema.json)。

| フィールド | 必須 | コアでの用途 |
|---|---|---|
| `issues` | はい | 指摘、評価、技術的負債、新しいコードの指摘。 |
| `measures` | はい | ファイルとプロジェクトの規模、複雑度、コメントの測定値。 |
| `functions` | いいえ、ただし期待される | 関数の統計、複雑度の分布、ホットスポット、保守性指数。 |
| `halstead` | いいえ、ただし期待される | ファイルとプロジェクトの Halstead の容量、労力、推定バグ数。 |
| `codeLines` | いいえ、ただし期待される | 新しいコードのコード行。カバレッジレポートにないファイルの、カバー対象の行。 |
| `executableLines` | いいえ | カバレッジレポートにないファイルの、カバー対象の行。 |
| `cpdTokens` | いいえ、ただし期待される | 重複の検出。 |
| `diagnostics` | いいえ | レポートでファイルとともに表示される警告。 |

フィールドがないことと空であることは同じではありません。`functions` がないファイルは関数の統計に反映されません。`cpdTokens` がないファイルは重複の比較対象になりません。`codeLines` がないと、コアは空でない行で代用するため、コメント行が誤って新しいコードに含まれます。完全な言語プラグインは、これらをすべて返します。

### 位置

契約に現れる位置はすべて、[`common.schema.json`](schemas/common.schema.json) の `TextRange` に従います。

| 項目 | 規則 |
|---|---|
| 行数 | 1 から始まります。 |
| 列 | 1 から始まり、**UTF-16 コード単位** で数えます（JavaScript の文字列、LSP、SARIF と同じ）。 |
| `endColumn` | **含まない**：最後の文字の直後の列です。5 列目にある 1 文字のトークンは `startColumn: 5, endColumn: 6` です。 |
| 行末 | `\r\n`、`\n`、`\r` のみ。末尾の行終端は新しい行を始めません。 |
| 境界 | `content` の内側。空の範囲（`end` = `start`）は許されますが、`end` が `start` より前になることは許されません。 |

パーサーの数え方が異なる場合は、注意して変換してください。

| パーサーが返すもの | UTF-16 の列への変換 |
|---|---|
| UTF-8 のバイト（Python の `ast.col_offset` は 0 始まり、Go の `token.Position.Column` は 1 始まり、tree-sitter の C、Rust、Go バインディングは 0 始まり） | 行内の 0 始まりのバイトオフセットを取り、その接頭部分をデコードして UTF-16 単位を数えます。Python では `len(line_bytes[:offset].decode("utf-8").encode("utf-16-le")) // 2 + 1` です。 |
| コードポイント（Python の文字列、Rust の `char`） | U+FFFF より上の文字は 2 と数えます。 |
| 0 始まりの列 | 1 を足します。 |

行の分割方法にも注意してください。Python の `str.splitlines()` は `\v`、`\f`、`\x1c`–`\x1e`、`\x85`、U+2028、U+2029 でも分割するため、Qualis の数え方より行が多くなることがあります。代わりに `\r\n|\r|\n` で分割してください。JavaScript では、`@qualis/plugin-api` の `LineIndex` がこの規則を正確に実装しています（`range(startOffset, endOffset)`、`position(offset)`、`lineText(line)`、`lineCount`）。

位置の誤りは見た目だけの問題ではありません。コアは `startLine` によって指摘を新しいコードに割り当て、UI と SARIF で `range` を強調表示し、指摘の最初の行のテキストからその安定した id を求めます。

### 指摘

```json
{
  "ruleId": "go:unchecked-error",
  "message": "Check the error returned by \"os.Remove\".",
  "range": { "startLine": 12, "startColumn": 2, "endLine": 12, "endColumn": 22 },
  "secondaryLocations": [{ "range": { "startLine": 8, "startColumn": 6, "endLine": 8, "endColumn": 9 }, "message": "declared here" }],
  "effortMinutes": 5
}
```

| フィールド | ルール |
|---|---|
| `ruleId` | **自分の** ルール id のうち、リクエストで有効なもの。不明なルール、無効なルール、ほかのプラグインのルールの指摘は、診断の警告とともに破棄されます。 |
| `message` | この箇所で何を変えるべきかを、要素の名前を挙げて命令形で述べます（"Check the error returned by …"）。ルール名の繰り返しではありません。 |
| `range` | 問題を特定できる最小の範囲：呼び出し、条件、関数名など。関数本体の全体ではありません。 |
| `secondaryLocations` | 指摘を説明する、**同じファイル** の別の箇所。それぞれに任意のメッセージを付けられます。 |
| `effortMinutes` | この箇所について、ルールの工数を上書きします。 |

スキーマは、指摘にこれ以外のプロパティを付けることを禁じています。それぞれの問題は 1 回だけ報告してください。自分の 2 つのルールが同じことを報告する場合は、一方が報告をやめるようにします。

**安定した id**。 コアは、ルール id、ファイルのパス、指摘の最初の行から前後の空白を除いたテキスト、同一の行にある同一の指摘の中での順番から、各指摘の id を作ります。id はコードを移動しても変わらないため、プラグインが同じコード行で報告し続けるかぎり、UI と履歴は解析をまたいで指摘を追跡できます。

**スコープと除外はコアの仕事です**。 テストファイルを含むすべてのファイルで、有効なすべてのルールの指摘を返してください。ルールの `scope` の外にあるものと、ユーザーがそのルールについて除外したファイルのものは、コアが取り除きます。

### 抑制コメント

ユーザーはコメントで指摘を抑制します。**適用するのはコアではなくプラグインです**。 構文はどの言語でも同じで、その言語のコメントの中に書きます。

| ディレクティブ | 抑制の対象 |
|---|---|
| `qualis-ignore-line [ruleId, …] [-- reason]` | `startLine` が、コメントの始まる行である指摘。 |
| `qualis-ignore-next-line [ruleId, …] [-- reason]` | `startLine` が、コメントの終わる行の次の行である指摘。 |
| `qualis-ignore-file [ruleId, …] [-- reason]` | ファイル内のすべての指摘。 |

ルール id がない場合、ディレクティブはすべてのルールに適用されます。ルール id は、任意の `--` より前にあるパターン `[a-z][a-z0-9-]*:[a-z0-9][a-z0-9-]*` で認識され、それより後はすべて自由記述の理由になります。id と理由は空白やカンマで区切れます。ディレクティブは、ブロックコメントを含むコメント内のどこにあっても認識されますが、文字列の中では決して認識されません。同じ行に対する複数のディレクティブは合算されます。

```go title="example.go"
// qualis-ignore-next-line go:unchecked-error -- best effort cleanup
os.Remove(tmp)
os.Remove(lock) // qualis-ignore-line
```

JavaScript では、コード行の末尾にあるものも含め、すべてのコメントを `{ startLine, endLine, text }` として集め（`text` は `#`、`//`、`/* */` などの記号を含む、書かれたままのコメント）、指摘を追加する前に `Suppressions.parse(comments).isSuppressed(ruleId, range.startLine)` を使います。ほかの言語では、表の文法を実装してください。コメントのテキストから `qualis-ignore-(file|line|next-line)` を探し、その後ろをコメントの終わりか `--` まで取り出し、ルール id に使えない文字（`a-z`、`0-9`、`:`、`-` 以外）で分割し、ルール id のパターンに一致する語を残します。1 つもなければ、すべてのルールを意味します。

### ファイルの測定値

8 つの値はすべて必須で、負でない整数です。[メトリクス](metrics.html)の定義に従います。以下は実装に必要な詳細です。

| 測定値 | 定義 |
|---|---|
| `lines` | [行の規則](#positions)に従った物理行数。空のファイル：0。`"a\n"`：1。`"a\nb"`：2。 |
| `ncloc` | コメントではないトークンの文字を 1 つ以上含む行。複数行にわたるトークン（複数行文字列）は、空白以外のテキストがある各行で数えます。空行、コメントだけの行、複数行トークンの空白だけを含む行は除きます。 |
| `commentLines` | コメントのテキストに文字か数字（Unicode クラス L と N）が 1 つ以上ある行。`/*`、`*/`、`//`、`// ------` だけの行は数えません。ブロックコメントは 1 行ずつ判定します。コードとコメントの両方がある行は、`ncloc` と `commentLines` の両方に数えます。ドキュメントコメントもコメントです。 |
| `functions` | **本体を持つ** 関数に類する要素の数：関数、メソッド、コンストラクターとデストラクター、プロパティのアクセサー、演算子、ローカル関数と入れ子の関数、ラムダ、匿名関数。本体のない抽象宣言やインターフェイス宣言は数えません。`functions` を返す場合は `functions.length` と等しくなければなりません。 |
| `classes` | 状態と動作を持つクラスとそれに相当するもの（クラス、構造体、レコード、Go の struct 型、impl ブロックを持つ Rust の構造体と列挙型、Python のクラス）。インターフェイス、トレイト、プロトコル、型エイリアスは数えません。その言語についての選択をプラグインの README に書いてください。 |
| `statements` | 実行可能な文とローカル変数の宣言。ブロック、空文、入れ子の関数の宣言は数えません。 |
| `complexity` | ファイルの循環的複雑度：**すべての関数の `complexity` の合計**（入れ子の関数も含み、それぞれ自身の分岐点だけを数える）**に、関数の外にある分岐点を加えたもの**。 |
| `cognitiveComplexity` | ファイルの認知的複雑度：**最上位の関数だけの合計**（関数の値には、その中に入れ子になった関数がすでに含まれる）**に、関数の外にあるコードの加算分を加えたもの**。 |

### コードのない言語

設定言語やデータ言語（`.properties`、`.env`、CSV、YAML）には、関数もクラスも分岐もありません。次のように返します。

- `functions`、`classes`、`complexity`、`cognitiveComplexity`：0。`functions` と `halstead` のフィールドは返しません。
- `ncloc` と `codeLines`：エントリ（キーとその値、1 件のレコード）を含む行。複数行にわたる値の継続行も含みます。
- `statements`：エントリごとに 1。
- `executableLines`：`[]`。ファイルでは何も実行されないため、カバーすべきものもありません。このフィールドがないと、カバレッジレポートを取り込むプロジェクトで、ファイルのすべてのコード行が未カバーとして数えられます。
- `cpdTokens`：その言語で、繰り返されるブロックを重複として報告する価値がある場合だけ。そうでなければ省略します。

### 関数

`measures.functions` に数えた関数に類する要素ごとに、入れ子のものも含めて 1 つのエントリを、ソースの順に返します。

| フィールド | 定義 |
|---|---|
| `name` | 開発者が検索しそうな名前。メソッドは型を付けて `Type.Method`、アクセサーは `Property.get` / `Property.set`、コンストラクターは型の名前、匿名関数は `<lambda>`、入れ子の関数はそれ自身の名前にします。 |
| `kind` | `function`（独立した関数）、`method`、`constructor`（コンストラクターとデストラクター）、`accessor`（ゲッター、セッター、プロパティの本体）、`lambda`（ラムダ、クロージャ、匿名関数）、`local-function`（別の関数の中で宣言された名前付き関数）。 |
| `range` | シグネチャと本体を含む宣言全体。 |
| `ncloc` | `range` 内のコード行数（`ncloc` と同じ）。入れ子の関数を含みます。 |
| `parameters` | 宣言されたパラメーター。可変長引数は 1 と数えます。レシーバーと暗黙の `this`/`self` は除きます（Python の `self` と `cls` は明示的に書かれますがレシーバーなので、除いてください）。暗黙のパラメーターを持つラムダは 1 と数えます。 |
| `complexity` | 循環的複雑度：1 + 関数自身の本体にある分岐点。入れ子の関数の分岐点は **含みません**。 |
| `cognitiveComplexity` | 認知的複雑度。入れ子の関数とラムダの構造を（入れ子による加算とともに） **含みます**。 |
| `maxNestingDepth` | 本体における `if`、ループ、`switch`/`match`、`try` の最も深い入れ子（本体自体は深さ 0、`else if` の連鎖は 1 段と数え、入れ子の関数の中には入りません）。 |
| `halstead` | `range` 内のトークンの Halstead の数（入れ子の関数を含む）。関数の保守性指数に必要です。 |

循環的複雑度（入れ子の関数を含まない）と認知的複雑度（含む）の非対称は意図的なものです。McCabe はルーチンごとに経路を数え、Campbell は読み手が頭に置くべきものを測るからで、同梱プラグインもそうしています。言語間で合計とホットスポットを比較できるよう、これに従ってください。

### 循環的複雑度

1 + 分岐点ごとに 1。使用する言語の各構文を以下のリストに対応付け、結果をプラグインの README に書いてください。

| +1 と数えるもの | 例 |
|---|---|
| 条件文または条件式 | `if`、`elif`/`else if`（それぞれ）、三項演算子 `?:`、条件式（`a if c else b`）、`guard` |
| ループ | `for`、`foreach`、`for … in`、`while`、`do … while`、`loop`、内包表記の `for` とその各 `if` フィルター |
| 値によって選ばれる各ケース | 各 `case` ラベル、`switch`/`match` 式の各分岐。`default` と、すべてに一致する分岐（`_`、`else`）は除く |
| 例外ハンドラー | 各 `catch`/`except`/`rescue` |
| 短絡演算子 | 各 `&&`、`\|\|`、`and`、`or`、`??`、および代入 `&&=`、`\|\|=`、`??=` |

数えないもの：`else`、`default`、`finally`、`try`、`return`、`break`、`continue`、`goto`、単純な `?.`。同梱プラグインのテストにある参照例が受け入れ基準です。C# では `if (x > 0) … else if (x < 0 && a && b || c) … return y ?? 2;` の複雑度は 7 です。

### 認知的複雑度

G. Ann Campbell の仕様（[Cognitive Complexity: An Overview and Evaluation](https://doi.org/10.1145/3194164.3194186)、TechDebt 2018）を実装してください。

| ルール | 詳細 |
|---|---|
| **構造による加算 +1、さらに現在の入れ子の深さ** | `if`、三項演算子、`switch`/`match`（ケースごとではなく文全体で 1 回）、各ループ、各 `catch`。 |
| **混合の加算 +1、入れ子による上乗せなし** | `else if`/`elif` と `else`。 |
| **基本の加算 +1** | `goto`、ラベルへの `break`/`continue`、**同じ論理演算子の並び** ごと（`a && b && c` は +1、`a && b \|\| c` は +2。括弧は並びを分けません）、関数が自分自身を直接呼び出す **再帰呼び出し** ごと。 |
| **入れ子の深さが増える** | 上記の構造の本体の中と、入れ子の関数やラムダの中。それらの構造は、この 1 段深い水準で外側の関数に数えられます。 |
| **加算なし** | `?.`、`??`、`try` と `finally` のブロック、`return`、ラベルのない早期の `break`/`continue`、単純な文の並び。 |

ホワイトペーパーと C# のテスト（[`plugins/csharp/test/metrics.test.ts`]({{tree-url}}/plugins/csharp/test/metrics.test.ts)）にある受け入れ用の例：`sumOfPrimes`（入れ子のループ 2 つ、`if` 1 つ、ラベル付きの `continue` 1 つ）は 7、`getWords`（ケースが 4 つの `switch`）は 1、上の `if / else if (… && && ||) / else` 関数は 5 です。これらの例を対象の言語に移植し、プラグインが同じ数値を返すことを確認してください。

### Halstead の数

```json
{ "distinctOperators": 18, "distinctOperands": 25, "totalOperators": 74, "totalOperands": 61 }
```

ファイル（または関数の `range`）のトークンを、コメントと空白を除いて順にたどります。

- **オペランド**：識別子、リテラル（数値、文字列、文字。単純な文字列リテラルは 1 つのオペランドで、補間文字列の中の式はそれぞれ独自のトークンとして数えます）、値を表すキーワード：`this`、`self`、`super`、`base`、`true`、`false`、`null`、`nil`、`None`。
- **演算子**：その他すべてのトークン：キーワード（`if`、`return`、`func`）、演算子、句読点、開き括弧。
- **閉じ括弧** `)`、`]`、`}` は飛ばします。対になる括弧は、開き括弧によって 1 回だけ数えます。
- 種類の数はトークンの **テキスト** で比べます。3 回使われた `x` は、種類としては 1 オペランド、総数では 3 です。

コアは、語彙、長さ、容量、難しさ、労力、時間、推定バグ数と、`halstead` を持つ各関数の保守性指数（容量、`complexity`、`ncloc` から）を計算します。数える処理は `@qualis/plugin-api` の `HalsteadCounter` が行います。

### コード行と実行可能行

| フィールド | 内容 |
|---|---|
| `codeLines` | `ncloc` を構成する行番号を並べ替えたもの。したがって `codeLines.length` は `ncloc` と等しくなります。 |
| `executableLines` | その言語のカバレッジツールが計測する行：文、ツールが数える場合は関数本体の区切り、フィールドとプロパティの初期化子。コードのない宣言（インターフェイス、型エイリアス、抽象メンバー、インポート）にはありません。宣言だけのファイルは `[]` を返します。 |

プロジェクトにカバレッジレポートがあり、ユーザーが `coverage.missingFiles: "uncovered"`（既定値）を維持している場合、どのレポートにもないソースファイルは、その `executableLines` が未カバーとして数えられます（`executableLines` がない場合は `codeLines`）。その言語のカバレッジツールが実際に数える行だけを返せば、テストのないファイルを含むプロジェクトのカバレッジが公正に保たれます。

### 重複検出用のトークン

```json
[{ "image": "func", "startLine": 3, "endLine": 3 }, { "image": "Load", "startLine": 3, "endLine": 3 }, { "image": "(", "startLine": 3, "endLine": 3 }]
```

コアは、すべての本番ファイルについて `duplication.minTokens` 個のトークン（既定は 100）の範囲をハッシュし、タイプ 1 のクローン（レイアウトとコメントを無視した、同一のトークンの並び）を見つけます。ブロックは、`duplication.minLines` 行（既定は 10）以上にわたる場合に報告されます。[重複](duplications.html)を参照してください。プラグインはトークンの列を提供します。

- すべてのトークンを **ソースの順に**、正確なテキストを `image` として、始まりと終わりの行とともに
- コメントと空白は **含めない**
- 言語のインポート宣言（`import`、`using`、`package`、`#include`、最上位の `require`、`use`）は **含めない**：似たインポートの並びは重複ではありません
- 識別子の名前を変えたり、リテラルを正規化したりしないでください。コアは完全な複製だけを報告するので、同じコードに対しては 2 つのファイルが同じテキストを返す必要があります。

### 診断

`{ level: "error" | "warning" | "info", message }`。レポートにファイルのパスとともに表示されます。ファイルに構文エラーがあり結果が不完全な可能性がある場合は警告を（"Syntax error near line 42; results for this file may be incomplete."）、このファイルで 1 つのルールだけが失敗し、残りの解析は有効な場合はエラーを使います。

## 不変条件

ホストが検証するのはスキーマであり、意味ではありません。次のことを自分のテストで確認してください。

| 不変条件 | 理由 |
|---|---|
| `ncloc ≤ lines`, `commentLines ≤ lines` | 守らないと、密度が 100 % を超えます。 |
| `codeLines.length == ncloc`、どの値も `1..lines` の範囲内 | 新しいコードの規模とカバレッジは `codeLines` から計算されます。 |
| `executableLines ⊆ codeLines` | コードのない行は実行できません。 |
| `functions.length == measures.functions` | 合計と平均が一致します。 |
| `complexity` == Σ `functions[].complexity` + 関数の外の分岐 | ファイルの合計が二重に数えられません。 |
| `functions[].complexity ≥ 1`, `cognitiveComplexity ≥ 0` | どの関数にも少なくとも 1 つの経路があります。 |
| 範囲は内容の内側、`start ≤ end` | ファイルの外にある指摘は表示されないか、誤ったコードに付きます。 |
| どの指摘の `ruleId` もリクエストの `rules` にあり、抑制されていない | 守らないと、警告とともに破棄されるか、抑制した指摘が再び現れます。 |
| 同じ内容 → 同じ結果 | 解析は時間をまたいで比較されます。時刻、乱数、反復の順序に依存しないでください。 |

## 失敗とユーザーへの表示

| 起きること | 効果 |
|---|---|
| 無効なマニフェスト、対応していない `apiVersion`、ルール id の重複、同じ id の 2 つのプラグイン | 解析がエラーで止まります（終了コード 2）。 |
| コマンドを起動できない | 解析が止まります："Cannot start plugin …"。 |
| `prepare` が例外を投げるか、エラーで応答する | エラーの診断。**プラグインのファイルは 1 つも解析されません**。 |
| `analyzeFile` が例外を投げる、エラーで応答する、タイムアウトする、または無効な結果を返す | そのファイルにエラーの診断が付き、**ファイルはレポートから完全に除外されます**。指摘も測定値もありません。解析は続き、終了コードは変わりません。 |
| プロセスが終了またはクラッシュする | 処理中とその後のリクエストはすべて失敗します。プラグインの残りのファイルはすべて除外され、それぞれに stderr の末尾を含むエラーの診断が付きます。 |
| stdout に JSON ではない行がある | 警告の診断。その行は無視されます。 |
| 不明または無効なルールの指摘 | 指摘は破棄され、警告の診断が付きます。 |

したがって、まだ測定できるのであれば、**1 つのファイルの問題で例外を投げないでください**。エラーから回復しながら構文解析し、信頼できるものを返し、警告の診断を加えます。[`plugins/csharp/src/index.ts`]({{tree-url}}/plugins/csharp/src/index.ts) のように、各ルールをそれぞれの `try`/`catch` で実行し、クラッシュを `error` の診断に変えれば、不具合のあるルールのせいでファイルが測定から外れることはありません。例外を投げるのは、信頼できるものを何も返せない場合だけにします。

## 設定とオプション

ユーザーは `qualis.config.json` でプラグインを有効にします（[プラグインを追加する](add-plugins.html)を参照）。`plugins` のリストは既定のリストを置き換えます。

```json title="qualis.config.json"
{
  "plugins": [
    "@qualis/plugin-typescript",
    { "module": "qualis-plugin-go", "options": { "goVersion": "1.23" } },
    { "command": "python3", "args": ["tools/qualis_python.py"], "cwd": "tools", "env": { "PYTHONUTF8": "1" }, "options": { "strict": true } }
  ],
  "rules": {
    "go:unchecked-error": "critical",
    "go:function-complexity": { "params": { "max": 15 }, "exclude": ["**/*_gen.go"] }
  }
}
```

| エントリ | フィールド |
|---|---|
| パッケージ名 | `"qualis-plugin-go"` |
| オプション付きのモジュール | `module`, `options` |
| コマンド | `command`、`args`、`cwd`（プロジェクトのルートからの相対パス）、`env`（Qualis の環境変数に追加）、`options` |

`options` がプラグインに届くのは `prepare` だけです。数を絞り、それぞれに実用的な既定値を与え、README に記載してください。無効なものがあれば、エラー `-32602` と正確なメッセージで `prepare` を失敗させます。ルールの設定（`on`/`off`、重大度、`params`、`scope`、`exclude`）はコアが処理し、プラグインが目にするのは、その結果の `rules` リストだけです。

## パッケージ化

| 形態 | ユーザーの指定方法 | 備考 |
|---|---|---|
| npm パッケージ、同じプロセス | `"qualis-plugin-go"` | `"type": "module"`、既定のエクスポート、依存関係に `@qualis/plugin-api`（このリポジトリの外では `npm install @qualis/plugin-api@npm:{{npm-scope}}/qualis-plugin-api`）。コンパイル済みの JavaScript と、文法ファイルや WebAssembly ファイルがあればそれも `files` で配布します。 |
| プロセスを起動する npm パッケージ | `"qualis-plugin-go"` | 既定のエクスポートが `{ command, args, env }` を返し、ホストがそれを起動してプロトコルで通信します。前提条件はモジュールで確認し（[`plugins/roslyn/src/index.ts`]({{tree-url}}/plugins/roslyn/src/index.ts) が .NET 10 を確認するように）、読み込み時に失敗する代わりに、足りないものを `prepare` で説明する代替プラグインを返します。 |
| リポジトリ内のプログラム | `{ "command": …, "args": […] }` | インストールするものはありませんが、プロジェクトが[信頼されている](#security-and-trust)必要があります。 |

公開するパッケージの名前は `qualis-plugin-<language>` とします。`engines.node` を宣言してください（Qualis には Node.js 20.19 以降が必要です。公開されたプラグインは JavaScript を配布するのでそこでも動きますが、TypeScript のソースを直接実行するには Node.js 22.18 が必要です）。マニフェストにあるプラグインの `version` はパッケージのバージョンと一致させ（同梱プラグインは `package.json` から読み取ります）、README には言語と拡張子、オプション、その言語でのメトリクスの選択（何をクラス、分岐点、実行可能行と数えるか）、ルールの一覧を書きます。このリポジトリに提供するプラグインは、テストとともに `plugins/<name>` に置きます（[貢献する](contributing.html)を参照）。そのルールは、生成される[ルールカタログ](rules/index.html)に掲載されます。

## セキュリティと信頼

プラグインは、`qualis` を実行する人の権限で動きます。独自のプラグインコードを指定するリポジトリは、それを解析するマシンで何でも実行できてしまいます。そのためホストは、プロジェクトが提供するコードを **プロジェクトが信頼されている場合にだけ** 読み込みます。

| 参考実装 | 信頼なしで読み込むか |
|---|---|
| CLI とともにインストールされたパッケージの名前（同梱プラグイン、またはその隣にインストールしたもの） | はい。まず CLI のインストール先から解決されるため、プロジェクトの `node_modules` にあるコピーで置き換えることはできません。 |
| 解析対象のプロジェクトにだけインストールされたパッケージの名前 | いいえ。 |
| パスで指定したモジュール（`./tools/plugin.js`） | いいえ。 |
| `command` | いいえ、決して。 |

信頼は、`qualis analyze --trust`（または `qualis rules --trust`）、`QUALIS_TRUST=1`、あるいはターミナルで Qualis に尋ねられたときに「はい」と答えることで与えます。信頼がなければ、解析は "… runs only when the project is trusted" と表示して止まります。プロジェクトに同梱プラグインの独自のコピーがある場合、Qualis はインストール済みのものを使い、レポートにセキュリティの警告を加えます。

プラグインの作者にとっての意味は次のとおりです。

- パスやコマンドで指定する場合は `--trust` が必要なことと、CI での実行方法（自身のリポジトリを解析するパイプラインで `QUALIS_TRUST=1`）を、README でユーザーに伝えてください。
- `content` とプロジェクトのすべてのファイルを **信頼できない入力** として扱ってください。解析対象のプロジェクトのコードを評価、インポート、実行してはならず、ビルドスクリプトも実行してはなりません。ただし、それがプラグインの文書化された目的であり、オプションで有効にする場合は別です。
- 解析中にネットワークを使わないでください。解析はオフラインで動かなければならず、コードをどこにも送ってはなりません。
- 書き込みは、自分で作成して削除する一時フォルダーにだけ行い、プロジェクトには決して書き込まないでください。
- ファイルは `baseDir` の下だけで読み取ってください。プロジェクトの外へ出るシンボリックリンクはコアがすでに拒否しているので、自分でもたどらないでください。
- ファイルごとの作業量（深い再帰、巨大なリテラル）を制限し、悪意のあるファイルが 2 分のタイムアウトを超えてプラグインを停止させられないようにします。

## テストと検証

### 1. コード片の単体テスト

[`plugins/csharp/test/helpers.ts`]({{tree-url}}/plugins/csharp/test/helpers.ts) のように、すべてのルールを既定のパラメーターで有効にして、コードの文字列を解析します。

```ts title="test/helpers.ts"
import type { FileAnalysis } from "@qualis/plugin-api";
import createPlugin from "../src/index.js";

export async function analyzeSnippet(code: string, params: Record<string, Record<string, number | string | boolean>> = {}): Promise<FileAnalysis> {
  const plugin = await createPlugin(); // a default export that is the plugin object itself: use it as it is
  const rules = plugin.rules.map((r) => ({
    id: r.id,
    params: { ...Object.fromEntries((r.params ?? []).map((p) => [p.name, p.default])), ...params[r.id] },
  }));
  return plugin.analyzeFile({ file: { path: "snippet.go", absolutePath: "/virtual/snippet.go", language: "go" }, content: code, rules });
}
```

少なくとも次のことを確認します。

- **すべてのルールの例**：非準拠の例ではルールが指摘を出し、準拠の例では出しません（[`plugins/csharp/test/rules.test.ts`]({{tree-url}}/plugins/csharp/test/rules.test.ts)、"rule examples"）。
- **ルールのメタデータ**：ルールごとに少なくとも 1 つの `https://` の参考資料と、実質のある根拠。
- **参照値に対するメトリクス**：ホワイトペーパーの認知的複雑度の例、構文ごとの循環的複雑度の数、空行・ブロックコメント・装飾コメント・複数行文字列・`\r\n` の行末を含むファイルと、最後に改行がないファイルでの `lines`/`ncloc`/`commentLines`（[`plugins/csharp/test/metrics.test.ts`]({{tree-url}}/plugins/csharp/test/metrics.test.ts)）。
- **位置**：UTF-16 の列であることを示すため、同じ行で ASCII 以外のテキスト（`"é"`、絵文字）より後にある指摘。
- **抑制**：ルール id がある場合とない場合、理由がある場合の各ディレクティブ。
- **パラメーター**：`params` で変更したしきい値によって結果が変わること。
- **構文エラー**：壊れたファイルでも、測定値と警告の診断を返すこと。

### 2. ホストを通じた契約のテスト

CLI と同じローダーでプラグインを読み込みます。`@qualis/core` の `PluginLoader.load`（このリポジトリの外では `npm install @qualis/core@npm:{{npm-scope}}/qualis-core`）はマニフェストを検証し、`validateModuleResults: true` を付けると、モジュールでもプロセスでも、すべての結果をスキーマで検証します。

```js title="contract.mjs"
import { PluginLoader } from "@qualis/core";

const log = { log: (level, message) => console.error(level, message) };
const plugin = await PluginLoader.load(
  { command: "python3", args: ["qualis_python.py"] }, // or "qualis-plugin-go", or { module: "./dist/index.js" }
  { baseDir: process.cwd(), trustProject: true, validateModuleResults: true, log },
);
try {
  const rules = plugin.manifest.rules.map((r) => ({ id: r.id, params: Object.fromEntries((r.params ?? []).map((p) => [p.name, p.default])) }));
  const file = { path: "sample.py", absolutePath: `${process.cwd()}/sample.py`, language: "python" };
  await plugin.prepare(process.cwd(), [file], rules, log);
  const result = await plugin.analyzeFile({ file, content: "try:\n    x()\nexcept:\n    pass\n", rules });
  console.log(result.issues.map((i) => i.ruleId), result.measures);
} finally {
  await plugin.dispose();
}
```

無効な結果があると、すべての違反を JSON Pointer とともに列挙した `PluginError` が投げられます。たとえば `/issues/0/range/startColumn must be >= 1` です。

### 3. 契約の検査

`qualis plugin check <module>`、プロセスプラグインの場合は `qualis plugin check --command <program> [args…]` は、CLI と同じようにプラグインを読み込み、ルールごとにその例を解析します。非準拠の例ではルールが指摘を出さなければならず（その言語のいずれかの種類のファイルで）、準拠の例では出してはなりません。複数のファイルを見るルールは、例の中でそれらに名前を付けます。パスだけのコメント（`// order.ts`、`# order.rb`）が各ファイルの始まりです。すべての結果をスキーマと[不変条件](#invariants)（測定値の整合、指摘が内容の内側にあり有効なルールのものであること、2 回とも同じ結果）に照らして確認し、見つけたことを一覧にします。例のないルールは警告になります。プラグインが契約に違反すると終了コード 1 で終わるので、CI で実行できます。自分のコードを指定しているため、信頼の確認なしでプラグインを実行します。信頼していないプラグインには使わないでください。確認するのは例が触れる範囲だけです。測定値の意味（コメント行にテキストがあるかなど）、抑制、ASCII 以外のテキストの後の位置は、自分のテストで確認してください。同梱プラグインとチュートリアルの例は、このリポジトリのテストでこの検査に合格しています。

### 4. プロトコルのスモークテスト

プロセスプラグインでは、やり取りを手作業で確認します。1 行の入力に 1 行の出力があり、stdout にそれ以外のものはありません。

```bash
printf '%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"apiVersion":1,"host":{"name":"test","version":"0"}}}' \
  '{"jsonrpc":"2.0","id":2,"method":"initialize","params":{"apiVersion":2,"host":{"name":"test","version":"0"}}}' \
  '{"jsonrpc":"2.0","id":3,"method":"nope"}' \
  '{"jsonrpc":"2.0","id":4,"method":"shutdown","params":{}}' \
  '{"jsonrpc":"2.0","method":"exit"}' | python3 qualis_python.py
```

4 行が返るはずです：マニフェスト、エラー `-32602`、エラー `-32601`、`null`。その後プロセスが終了します。

### 5. 実際のリポジトリでのエンドツーエンドテスト

```bash
qualis rules --trust                                       # the rules load, with their default state
qualis analyze --trust --strict-plugins --verbose --issues
qualis validate                                            # the report matches report.schema.json
```

`--strict-plugins` は、同じプロセスで動くプラグインの結果も検証します。`--verbose` は `debug` と `info` のログを出力します。その後、レポートの `diagnostics` を確認します。`analysis failed` や `ignored` のエントリがあってはなりません。その言語の実際のオープンソースプロジェクトをいくつか解析してください。大規模なもの（ファイルごとの時間がタイムアウトを大きく下回ること）と、構文エラーを含むものを加えます。いくつかのファイルは、その言語のツールと手作業で比べます：行数は `cloc` や `scc`、複雑度は定評のあるリンター、実行可能行はカバレッジツールと比べます。

## リリース前のチェックリスト

- [ ] マニフェストが有効で、id がパターンに従い、拡張子が小文字である。
- [ ] すべてのルールに、正確な名前、説明、自分の言葉で書いた根拠、少なくとも 1 つの権威ある参考資料、テスト済みの例がある。
- [ ] `qualis plugin check` に合格する。
- [ ] 有効なルールだけが報告し、ルールに挙げられていない言語ではそのルールを飛ばす。
- [ ] 3 つの形式すべてで抑制コメントに従う。
- [ ] 位置は 1 始まり、列は UTF-16、終了は範囲に含まず、行は `\r\n`/`\n`/`\r`。
- [ ] 8 つの測定値すべてと、`functions`（`halstead` 付き）、`halstead`、`codeLines`、`executableLines`、`cpdTokens`。
- [ ] 循環的複雑度と認知的複雑度が参照例と一致し、[不変条件](#invariants)が成り立つ。
- [ ] 構文エラーのあるファイルも測定され、警告の診断が付く。ルールのクラッシュはエラーの診断になる。
- [ ] stdout にはプロトコルのメッセージだけ。エラーは JSON-RPC エラーとして返し、対応していない `apiVersion` は拒否する。
- [ ] ネットワークを使わず、プロジェクトのコードを実行せず、プロジェクトに書き込まない。
- [ ] 実際のリポジトリで `qualis analyze --trust --strict-plugins` を実行して、`analysis failed` も無視された指摘もない。
- [ ] README：言語、拡張子、オプション、メトリクスの選択、ルールの一覧、信頼が必要なこと。
