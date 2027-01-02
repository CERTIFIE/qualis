---
title: 1 つのフォルダーに複数のプロジェクト
description: モノレポ、ワークスペース、.NET ソリューション：フォルダーを 1 つのプロジェクトとして、またはプロジェクトごとにレポートを持つソリューションとして解析します。
source: be722da6a807164b
---
`qualis analyze` を実行するフォルダーがプロジェクトとなり、その `.qualis/` には、その下にあるものすべての解析が入ります。ワークスペースのあるモノレポや複数の `.csproj` を含む .NET ソリューションのように、フォルダーに明らかに複数のプロジェクトがある場合、それがプロジェクトなのかソリューションなのかを Qualis だけで決めることはしません。一度だけ質問し、答えを `qualis.config.json` に保存します。そのため質問は繰り返されず、CI も開発者のコンピューターと同じ動作をします。

## Qualis がプロジェクトを見つける方法

プラグインを実行する前に、Qualis はフォルダーの下にあるマニフェストを 4 階層まで調べます。git が無視するファイル、隠しフォルダー、`node_modules`、`bin`、`obj`、`dist`、`build`、`out`、`coverage`、`target`、`vendor` は飛ばします。サブフォルダーは、次のものがあればプロジェクトとみなされます：

| 目印 | 備考 |
|---|---|
| ルートのワークスペース宣言：`pnpm-workspace.yaml`、またはルートの `package.json` の `workspaces`（npm、Yarn、Bun） | ワークスペースのパッケージが、そのまま JavaScript のプロジェクトになります。 |
| `name` のある `package.json` | ワークスペース宣言がない場合。`test`、`tests`、`__tests__`、`fixtures` フォルダーのマニフェストはテストデータであり、プロジェクトではありません。 |
| A `.csproj` | 各 `.csproj` が 1 つのプロジェクトです。`.sln` や `.slnx` はそれらをまとめるのではなく、ソリューションの既定の名前になるだけです。テストプロジェクト（`*.Tests.csproj`、`*.Test.csproj`、`<IsTestProject>true</IsTestProject>`）は一覧に出ますが、既定では選択されません。そのテストとカバレッジのレポートは、テスト対象のプロジェクトに属します。 |
| `qualis.config.json` または `.qualis/report.json` | すでに誰かが個別に設定または解析しています。 |

ルート自体がこれに含まれることはなく、ほかのプロジェクトの中にあるプロジェクトはその一部です。Qualis は、テストプロジェクト以外に **2 つ以上のプロジェクト** を見つけると質問します。プロジェクトが 1 つのフォルダーは、これまでどおり解析されます。

## 質問

ターミナルでは、`qualis analyze`（と `qualis init`）が見つけたものを示して質問します：

```text
$ qualis analyze
This folder contains 5 projects:
  packages/core               package.json       @gitcat/core
  packages/desktop            package.json       @gitcat/desktop
  packages/mcp-server         package.json       @gitcat/mcp-server
  packages/vscode-extension   package.json       @gitcat/vscode-extension
  packages/website            package.json       @gitcat/website

How should Qualis analyse it?
  1) As one project: one report for the whole folder
  2) As a solution: one report per project, grouped as a solution
  3) As a solution, choosing the projects
Choice [1-3]: 2
Solution name [gitcat]:
Save this in qualis.config.json? [Y/n] y
```

答えはルートの `qualis.config.json` に保存されます（なければ作成されます）：

```json title="qualis.config.json"
{ "layout": "project" }
```

または

```json title="qualis.config.json"
{
  "solution": {
    "name": "gitcat",
    "projects": ["packages/*"]
  }
}
```

`projects` には、ルートからの相対でフォルダーと glob を指定できます（`packages/*`、先頭の `!` は除外）。新しいパッケージは編集なしで加わります。ワークスペースのすべてのパッケージを選んだ場合、Qualis はワークスペースのパターン自体を保存します。`projects` がない場合や `"layout": "solution"` の場合、メンバーは Qualis が実行のたびに検出するプロジェクトになります。保存しなければ、選択は今回の実行にだけ適用され、次の実行で再び質問されます。

## CI の場合

パイプラインは答えられません。質問が必要なのにターミナルがない場合（または `CI` が設定されている場合）、`qualis analyze` は **解析せずに 2 で終了** します：

```text
error: this folder contains 5 projects (packages/core, packages/desktop, …).
Decide how to analyse it, either in qualis.config.json ("layout": "project", or a "solution" section)
or on the command line: qualis analyze --as project | --as solution [--projects <glob,...>]
Run `qualis init` in a terminal to choose interactively.
```

黙って既定値を使うと、CI の結果が開発者のコンピューターと異なってしまいます。保存した選択をコミットするか、コマンドラインで渡してください。`--as project`、`--as solution`、`--projects <glob,...>`（`--as solution` を含意）は、保存した選択を 1 回の実行に限って上書きすることもできます。

## ソリューションの解析が書き出すもの

- 各プロジェクトは、自身のフォルダーから通常のプロジェクトとして解析されます。独自の `.qualis/report.json` と `history/`、独自のプロジェクトキーと名前（設定から、なければパッケージ名または `.csproj` の名前）を持ちます。カバレッジとテストのレポートの glob は **各プロジェクトのフォルダーの中で** 探されるので、`coverage/lcov.info` はそれが置かれたプロジェクトのカバレッジになります。レポートのないプロジェクトは、ほかの値を薄めるのではなく、カバレッジなしになります。
- ルートには、小さな索引である `.qualis/solution.json` が作られます（[solution.schema.json](schemas/solution.schema.json)）。ソリューションの名前と、各メンバーのフォルダー、キー、名前、最新のレポート、[タグ](configuration.html#what-a-project-is-made-of)、そしてソリューション全体のタグが入ります。まとめたメトリクスは各メンバーの最新のレポートから計算されます。
- ターミナルにはソリューションの要約が表示されます。プロジェクトごとにゲート、評価、カバレッジ、指摘を 1 行で示し、各評価の最も悪いものと、カバー対象の行数で加重したカバレッジを、カバレッジのあるプロジェクトの数とともに示します。終了コードは、いずれかのプロジェクトの品質ゲートが不合格なら `1`、解析できなかったプロジェクトがあれば `2` です。
- [Qualis UI](web-ui.html) は、`.qualis/solution.json` のあるフォルダーを、その名前とプロジェクトを持つソリューションとして取り込みます。

メンバーのフォルダーで `qualis analyze` を実行すると、ソリューションと同じ設定でそのプロジェクトだけが解析され、レポートが更新されます。ソリューションに古い数値が残ることはありません。

## プロジェクトの設定

ソリューションのプロジェクトはルートの設定を使い、自身の `qualis.config.json` があればそれで **上書き** します。ESLint や tsconfig の `extends` と同じ仕組みです：

- `rules` はルールの id ごとに統合されます。プロジェクトは、ほかのルールを書き直さずに 1 つのルールを無効にしたり調整したりできます；
- `qualityGate` は全体が置き換えられます。ゲートは 1 つの決定であり、条件を統合すると誰も書いていないゲートになってしまうからです；
- そのほかのセクション（`coverage`、`tests`、`externalIssues`、`duplication`、`newCode`、`ratings`、`output`）はキーごとに統合されます。配列（`exclude`、レポートの glob、`plugins`）は連結ではなく置き換えなので、プロジェクトで項目を外せます；
- glob パターン（`include`、`exclude`、レポートの glob、テストのソース）は、どのファイルに書かれていてもプロジェクトの中で照合されます。ルートのファイルにあるローカルプラグインのパスは、ルートからの相対のままです；
- `project`、`layout`、`solution` はルートフォルダーを表すもので、継承されません；
- プロジェクトのファイルに `"extends": false` があると、ルートの設定をすべて無視します。
