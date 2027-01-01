---
title: リポジトリを解析する
description: リポジトリを準備し、qualis analyze を実行して、ターミナルと .qualis フォルダーで結果を読みます。
source: 2b5c5e9d44dca54e
---
このページでは、リポジトリの最初の解析から、結果を活用できるようになるまでを説明します。すべてのオプションは[コマンドライン](cli.html)にあります。

## リポジトリを準備する

Qualis は設定なしで動作します。ファイルの拡張子から言語を見分け、git が無視するファイルを飛ばします。それでも、リポジトリのルートで一度だけ行っておくとよい小さな手順が 1 つあります。品質ゲート、解析対象のファイル、ルール、[プラグイン](add-plugins.html)をあとで変更できるように、設定ファイルを作成します：

```bash
qualis init
```

このコマンドは、既定の品質ゲート、カバレッジとテストのレポートの一般的な場所、SARIF 出力を含む `qualis.config.json` を書き出します。既存のファイルを上書きすることはありません。git リポジトリでは、解析のたびに書き換えられる結果のフォルダー `.qualis/` も `.gitignore` に追加します。`qualis init` を使わない場合は、この行を自分で追加してください。各設定は[設定](configuration.html)で説明しています。

Qualis がプロジェクトの[開発依存関係](installation.html#or-add-it-to-a-project)である場合は、スクリプトも追加します：

```json title="package.json"
{
  "scripts": {
    "analyze": "qualis analyze"
  }
}
```

オプションはスクリプトの後ろに付けます：`pnpm analyze --issues`、npm では `npm run analyze -- --issues`。

## 解析を実行する

リポジトリのルートで `qualis analyze` を実行するか、フォルダーを渡します：

```bash
cd ~/projects/my-app
qualis analyze
```

Qualis はファイルの拡張子から言語を見分け（同梱プラグインでは TypeScript、JavaScript、C#、Ruby）、git が無視するファイルを飛ばして、残りを解析します。最初の実行に設定は不要です。

## 要約を読む

コマンドは最初に品質ゲートを、続いて評価、カバレッジ、重複、複雑度を表示します：

```text title="Terminal"
my-app  1 files, 12 lines of code, 813 ms

Quality gate "Qualis default": PASSED
  – issues (new code) = no data  fails when > 0
  – coverage (new code) = no data  fails when < 80
  ✓ failedFiles (overall) = 0  fails when > 0

Overall code
  Security        D  1 vulnerabilities
  Reliability     C  1 bugs
  Maintainability A  0 code smells, debt 0min (0%)
  Coverage        –  no coverage report
  Duplications     0.0%  0 blocks, 0 lines

Complexity
  Cyclomatic      5 total, 2.5 avg/function, max 4
  Cognitive       7 total, 3.5 avg/function, max 7
  Most complex functions:
      4  total  src/app.ts:1

Report: .qualis/report.json
Report: .qualis/history/20261105T204734603Z.json
```

- ゲートの条件には、合格なら **✓**、不合格なら **✗**、データがなければ **–** が表示されます。新しいコードに対する条件は、新しいものがない既定のブランチや、git がない場合にはデータがありません。[新しいコード](new-code.html)をご覧ください。
- 評価は A（最良）から E までです。計算方法は[評価と技術的負債](ratings.html)で説明しています。
- 最後の一覧は、コードが読み取る[環境変数](environment-variables.html)です。新しいコードが追加したものも示します。デプロイの前に、すべてに値が設定されていることを確認してください。
- 終了コードはスクリプトに結果を伝えます：`0` はゲート合格、`1` は不合格、`2` は解析を実行できなかったことを示します。

## 指摘を見る

`--issues` を付けると、すべての指摘を 1 行に 1 件ずつ、位置、重大度、メッセージ、ルールとともに表示します：

```bash
qualis analyze --issues
```

```text title="Terminal"
src/app.ts:11:18  critical Do not hard-code the value of "password"; load it from the environment or a secret store.  typescript:no-hardcoded-credentials
src/app.ts:12:32  major    Await this promise or handle its rejection with .catch().  typescript:no-floating-promises
```

各ルールは、もとになった公式の出典とともに[ルール](rules/index.html)に記載されています。プロジェクトで有効なルールを一覧表示するには `qualis rules` を実行します。指摘をその場で抑制したり、ルールをオフにしたりするには、[設定](configuration.html)をご覧ください。

## .qualis の結果

解析のたびに、リポジトリの `.qualis/` フォルダーに書き込みます：

| ファイル | 内容 |
|---|---|
| `.qualis/report.json` | 最新の解析：品質ゲート、測定値、ファイル、指摘、ルール、重複、テスト。 |
| `.qualis/history/<timestamp>.json` | 最新のものを含む、最近の解析それぞれのコピー。新しい 20 件が保持されます（`--history`）。 |
| `.qualis/report.sarif` | SARIF 2.1.0。形式に `sarif` が含まれる場合に出力されます（`--format json,sarif`、または `qualis init` が書き出す設定）。 |

結果の使い道：

- **独自のページやツールを作る**。 `report.json` は[公開された JSON Schema](report-format.html) に従い、TypeScript の型は `@qualis/schema` にあります。`qualis validate` でファイルをスキーマに照らして検査できます。
- **Qualis UI で閲覧する**。 [Qualis UI をインストール](ui-install.html)し、[リポジトリを接続](web-ui.html)します。アクセスのたびに `.qualis/` を読むので、新しい解析は自動的に現れます。
- **コードスキャンに表示する**。 `report.sarif` を GitHub や Azure DevOps にアップロードします（[CI への組み込み](ci.html)を参照）。

## カバレッジとテスト結果を加える

Qualis はテストを実行しません。テストランナーが書き出したレポートを読み取ります。まずカバレッジ付きでテストを実行し、それから解析します：

```bash tab=Node.js
npx vitest run --coverage --coverage.reporter=lcov --reporter=junit --outputFile=reports/junit.xml
qualis analyze --coverage coverage/lcov.info --tests reports/junit.xml
```

```bash tab=.NET
dotnet test --logger trx --collect "XPlat Code Coverage;Format=opencover"
qualis analyze --coverage "**/coverage.opencover.xml" --tests "**/*.trx"
```

カバレッジのレポートには LCOV、Cobertura、OpenCover、JaCoCo、Clover、Go のカバレッジプロファイルを、テストのレポートには JUnit XML または TRX を使えます。`--coverage` と `--tests` は繰り返し指定でき、glob パターンも使えます。毎回指定しないで済むように `qualis.config.json` に書いておけます。カバレッジのレポートにないソースファイルは未カバーとして数えます。[カバレッジとテスト](coverage-and-tests.html)をご覧ください。

## ブランチと比較する

作業ブランチでは、Qualis はコードを分岐元のブランチと比較し、ゲートの新しいコードに対する条件を変更行だけに適用します。基準は自動的に検出されます。望みどおりでない場合は指定してください：

```bash
qualis analyze --new-code origin/main
```

## CI で実行する

ゲートが不合格のとき、終了コードがパイプラインを止めます。GitHub や Azure DevOps のコードスキャンに指摘を表示するには、SARIF を書き出します：

```bash
qualis analyze --format json,sarif
```

[CI への組み込み](ci.html)に、GitHub Actions と Azure DevOps 用の完全なパイプラインがあります。
