---
title: CI への組み込み
description: パイプラインで解析を実行し、品質ゲートが不合格ならビルドを止め、SARIF を公開します。
source: 977dcd6f7d995b7a
---
CLI は、パイプラインが対応できるコードで終了します：

| 終了コード | 意味 |
|---|---|
| `0` | 品質ゲートに合格したか、`--no-fail` が指定された。 |
| `1` | 品質ゲートが不合格だった。 |
| `2` | 解析を実行できなかった（無効な設定、プラグインの失敗、基準がない）。または、フォルダーに複数のプロジェクトがあり、設定にも `--as` にも解析方法が示されていない。 |

複数のプロジェクトを含むモノレポや .NET ソリューションでは、選択を `qualis.config.json` にコミットしておくか（`"layout": "project"`、または `qualis init` が書き出す `solution` セクション）、パイプラインで `--as project|solution` を指定する必要があります。CI は、ターミナルで出る質問に答えられないからです。[1 つのフォルダーに複数のプロジェクト](several-projects.html)をご覧ください。

プルリクエストでは、新しいコードが自動的に検出されます。Qualis は対象ブランチを `GITHUB_BASE_REF`（GitHub Actions）、`SYSTEM_PULLREQUEST_TARGETBRANCH`（Azure DevOps）、`CI_MERGE_REQUEST_TARGET_BRANCH_NAME`（GitLab）から読み取ります。`git merge-base` が共通の祖先を見つけられるだけの履歴を、パイプラインで取得しておく必要があります。浅いクローンでは、新しいコードを特定できないと Qualis が警告します（[CI でのチェックアウト](new-code.html#ci-checkouts)を参照）。

CI では `--strict` を付けて解析を実行してください。データのない品質ゲートの条件（チェックアウトのせいで新しいコードがない、カバレッジやテストのレポートがない、または解析したファイルを 1 つも含まない）が、確認されないまま通るのではなく、ゲートを不合格にします。[データなし](quality-gate.html#no-data)をご覧ください。

## GitHub Actions

```yaml title=".github/workflows/quality.yml"
name: quality
on: [pull_request]
permissions:
  contents: read
  security-events: write
jobs:
  qualis:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npm ci
      - run: npm test -- --coverage
      - run: npx qualis analyze . --strict --format json,sarif --coverage coverage/lcov.info
      - uses: github/codeql-action/upload-sarif@v3
        if: always()
        with:
          sarif_file: .qualis/report.sarif
```

このワークフローは、プロジェクトの開発依存関係にある `qualis` を実行します（[CLI のインストール](installation.html#or-add-it-to-a-project)を参照）。npmjs から取得されるため、`npm ci` にレジストリの設定やトークンは不要です。

## Azure DevOps

```yaml title="azure-pipelines.yml"
steps:
  - checkout: self
    fetchDepth: 0
  - task: UseDotNet@2
    inputs:
      version: 8.x
  - script: dotnet test --logger trx --collect "XPlat Code Coverage"
    displayName: Tests
  - script: npx qualis analyze . --strict --tests "**/*.trx" --coverage "**/coverage.cobertura.xml"
    displayName: Qualis
```

別の方法として、テストのコマンドを `qualis.config.json` の [`tests.run`](coverage-and-tests.html#run-the-tests-before-the-analysis) に記載し、`qualis analyze --trust` を実行します（または `QUALIS_TRUST=1` を設定します）。すると Qualis 自身がテストを実行し、同じ設定が開発者のコンピューターでもパイプラインでも使えます。設定はリポジトリから来るものなので、`--trust` がなければパイプラインでは実行されません。フォークからのプルリクエストは決して信頼しないでください。[CI でプルリクエストを解析する](security.html#analysing-pull-requests-in-ci)をご覧ください。

## レポートを保管する

`.qualis/report.json` をビルドの成果物として保管します。閲覧に必要なものがすべて含まれており、2 つのレポートを比べると品質の変化がわかります。リポジトリにアクセスできない環境で閲覧する場合は `--include-sources` を付けてください。そのレポートはソースコードを含むので、コードを読まれてもよい場所にだけ公開してください。
