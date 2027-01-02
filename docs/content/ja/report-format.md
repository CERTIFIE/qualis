---
title: レポート形式
description: report.json の構造。誰でもビューアーを作れるように、JSON Schema として公開しています。
source: eadadfd6690f92f7
---
`report.json` は、アナライザーと、その結果を表示するツールとの間の唯一のインターフェイスです。アナライザーはこれをプロジェクトの `.qualis/` フォルダーに書き出し、最近の解析それぞれのコピーを `.qualis/history/` に保存します。構造は [report.schema.json](schemas/report.schema.json)（JSON Schema 2020-12）で定義され、バージョンは `schemaVersion` で示されます（現在は `1.2.0`）。マイナーバージョンでフィールドが追加されることはありますが、削除や変更は行われません。TypeScript の型は `@qualis/schema` からエクスポートされ、`qualis validate` で任意のファイルを検査できます。

パスはすべてプロジェクトのルートからの相対で、スラッシュを使います。行と列は 1 から始まり、列は UTF-16 コード単位で数え、`endColumn` は範囲に含まれません。SARIF と同じです。

## 最上位

| フィールド | 内容 |
|---|---|
| `schemaVersion` | レポート形式のバージョン。 |
| `tool` | Qualis のバージョンと使用したプラグイン（id、バージョン、通信方式、言語）。 |
| `project` | `key` と `name`。`tags`: プロジェクトの構成（`frontend`、`backend`、`api`、`database`）。`tagFiles`: それぞれを示すファイル。 |
| `analysis` | id、開始と終了の時刻、所要時間、git のリビジョンとブランチ、新しいコードの基準とマージベース。新しいコードがない場合は `newCodeStatus` に理由が入ります（`disabled`、`reference-branch`、`unavailable` とメッセージ）。`parameters`：評価、重複、カバレッジの計算に使った設定（1 行あたりの開発コスト、保守性のしきい値、重複のしきい値、カバレッジのレポートにないファイルの数え方、依存関係の確認の設定）。`phases`：各段階にかかった時間（`commands`、`vcs`、`plugins`、`files`、`external issues`、`duplication`、`coverage`、`tests`、`dependencies`、`measures`）。遅い解析がどこで時間を使っているかがわかります。 |
| `qualityGate` | 名前、`passed` または `failed`、そして各条件の実際の値と状態。データのない条件には、`reason` と、適用された `onNoData` の方針も入ります。 |
| `measures.overall` | プロジェクトの測定値（下記を参照）。 |
| `measures.newCode` | 新しいコードの測定値。基準がない場合は `null`。 |
| `files` | 解析したファイルごとに 1 項目。 |
| `issues` | すべての指摘。 |
| `rules` | 有効なルールと、その完全なドキュメント、実際の重大度、パラメーター。取り込んだレポートのルールには `plugin: "external"` と `external` オブジェクト（`tool`、`ruleId`、`helpUri`）があります。 |
| `duplications` | 重複のグループとその出現箇所。 |
| `tests` | 取り込んだテストスイート、または `null`。 |
| `coverageReports` | 読み取ったカバレッジのレポート。 |
| `externalIssueReports` | 読み取った外部の指摘のレポート（ある場合）。 |
| `environment` | 本番コードに必要な[環境変数](environment-variables.html)：`variables`（`name`、`hasDefault`、`isNew`、および `path` と `line` を持つ `references`）と、名前を書かずに環境を読み取る箇所 `unnamedReads`。値は決して含みません。古いバージョンのレポートにはありません。 |
| `diagnostics` | 解析の警告とエラー（構文解析できないファイル、不明なルール、一致しないカバレッジのパスなど）。 |
| `fingerprint` | レポートの残りの部分の SHA-256（下記参照）。以前のバージョンのレポートにはありません。 |

## フィンガープリント

`fingerprint.value` はレポートのデータを識別します。値を 1 つでも変えると一致しなくなります。計算するには、`fingerprint` フィールドを取り除き、残りを正規化した JSON（[RFC 8785](https://www.rfc-editor.org/rfc/rfc8785)：空白なし、キーは順序どおり）として書き、その UTF-8 テキストの SHA-256 を求めます。ファイルを整形し直しても変わりません。

データが同じであることを示すもので、誰がいつ作成したかは示しません。レポートを変更した人は新しいフィンガープリントも書き込めるため、別の場所に保管した値と比較してください：`qualis validate report.json --fingerprint <sha256>`。

`analysis.vcs.history` は、解析したリビジョンに至るコミットを数えたものです（マージを除く `commits`、`authors`、`authorDays`、`firstDay`、`lastDay`）。名前やアドレスは含まれず、浅いクローン（shallow）にはありません。

## 測定値

`measures.overall` には、規模（`files`、`lines`、`ncloc`、`commentLines`、`commentLinesDensity`、`functions`、`classes`、`statements`）、複雑度（`complexity`、`cognitiveComplexity`、`complexityDensity`）、`functionStats`（平均、最大、複雑度と保守性の分布）、`halstead`（ボリューム、労力、推定バグ数）、`hotspots`、重大度と種類ごとの `issues` の件数、`ratings`、`technicalDebtMinutes`、`debtRatio`、`duplication`、`coverage`、`tests` が入ります。`measures.newCode` には、変更された行について意味のあるものだけが入ります。

## ファイル

```json title="files[n]"
{
  "path": "src/orders/service.ts",
  "language": "typescript",
  "plugin": "typescript",
  "measures": { "lines": 120, "ncloc": 96, "complexity": 18, "cognitiveComplexity": 11, "issues": 2, "duplicatedLines": 0, "maintainabilityIndex": 41, "...": "…" },
  "functions": [
    { "name": "OrderService.place", "kind": "method", "range": { "startLine": 12, "startColumn": 3, "endLine": 40, "endColumn": 4 },
      "ncloc": 25, "parameters": 2, "complexity": 7, "cognitiveComplexity": 9, "maxNestingDepth": 3, "maintainabilityIndex": 48, "halstead": { "volume": 812.4, "...": "…" } }
  ],
  "newLines": [14, 15, 22],
  "coverage": { "coveredLines": [12, 13], "uncoveredLines": [22], "partialLines": [{ "line": 15, "covered": 1, "total": 2 }] }
}
```

`newLines` は新しいコードの基準がある場合にだけ、`coverage` はファイルをカバーするレポートがある場合にだけ、`source` は `--include-sources` を付けた場合にだけ存在します。`sha256` は解析した内容の SHA-256 です（UTF-8、バイト順マークなし）。プロジェクトのフォルダーからファイルを読むビューアーは、これを比較して、解析後にファイルが変更されたかどうかを判断します。

## 指摘

```json title="issues[n]"
{
  "id": "4f1c2a9e0b7d36e85a12",
  "ruleId": "typescript:no-sql-injection",
  "type": "vulnerability",
  "characteristic": "security",
  "severity": "critical",
  "message": "Pass this value as a query parameter instead of inserting it into the SQL text.",
  "path": "src/orders/repository.ts",
  "range": { "startLine": 31, "startColumn": 22, "endLine": 31, "endColumn": 70 },
  "effortMinutes": 30,
  "tags": ["injection", "sql", "cwe-89"],
  "isNew": true
}
```

`id` は、行がずれても変わらないフィンガープリントです（[新しいコード](new-code.html#stable-issues)を参照）。`ruleId` が指すルールは、説明、根拠、例、参考資料とともに `rules` に入っているので、ビューアーはほかの情報源なしですべての指摘を説明できます。

## SARIF

`--format sarif` を付けると、Qualis はルールと指摘を含む `report.sarif`（SARIF 2.1.0）も書き出します。GitHub のコードスキャン、Azure DevOps、エディターで使えます。SARIF には測定値、評価、品質ゲートが含まれないので、それらには `report.json` を使ってください。

## そのほかのスキーマ

| スキーマ | 内容 |
|---|---|
| [report.schema.json](schemas/report.schema.json) | 解析のレポート。 |
| [config.schema.json](schemas/config.schema.json) | `qualis.config.json`. |
| [plugin-manifest.schema.json](schemas/plugin-manifest.schema.json) | プラグインが宣言するもの：言語とルール。 |
| [file-analysis.schema.json](schemas/file-analysis.schema.json) | プラグインがファイルごとに返すもの。 |
| [plugin-protocol.schema.json](schemas/plugin-protocol.schema.json) | stdio プロトコルのリクエストのパラメーター。 |
| [common.schema.json](schemas/common.schema.json) | 共通の定義。 |
