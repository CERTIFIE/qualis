---
title: コマンドライン
description: qualis CLI のコマンドとオプション。
source: 8c6f00d8a4f47b4e
---
`qualis --help` でコマンドの概要を、`qualis --version` でインストールされているバージョンを表示します。[リポジトリを解析する](usage.html)では、プロジェクトでのコマンドの使い方を示しています。

## qualis analyze

```bash
qualis analyze [dir] [options]
```

`dir`（既定：現在のディレクトリ）のプロジェクトを解析し、レポートを書き出して品質ゲートを評価します。

結果は常にプロジェクトの `.qualis/` フォルダー（または `--output`）に書き込まれます。`report.json` は最新の解析で、`history/` には、最新のものを含む最近の解析それぞれのコピーが日時付きで保存されます。[Qualis UI](web-ui.html) が取り込むのはこのフォルダーです。`.qualis/` はプロジェクトの `.gitignore` に入れておいてください。`qualis init` が追加します。

前回の解析から何も変わっていない場合、`analyze` は解析を繰り返しません。その旨を伝え、テストを実行せずに前回の結果をもう一度表示し、同じ終了コードで終わります。前回の解析がクオリティゲートに合格していなければ、今回も合格しません。何も変わっていないとは、リポジトリのファイル（git の外ではフォルダーのファイル）、コミットと新しいコードの基準、設定とオプション、カバレッジ・テスト・リンターのレポート、インストール済みのパッケージ、Qualis とそのプラグインがすべて同じであることです。次の場合は必ず新しく解析します。

- `--force` を指定したとき。たとえば、テストがリポジトリの外のものに依存する場合です。
- CI で実行しているとき。
- 前回の解析にエラーがあったとき。たとえば、テストのコマンドが失敗した場合や、脆弱性データベースが応答しなかった場合です。
- 依存関係を確認してから [`dependencies.cacheHours`](dependencies.html) の時間が過ぎたとき。
- レポートが変更されたとき、または別のコンピューターのものであるとき。Qualis は自分が行った解析を、リポジトリの外の `~/.config/qualis/analyses/` に記録します。

`dir` に複数のプロジェクト（ワークスペース、複数の `.csproj`）があり、設定に解析方法が示されていない場合、`analyze` はターミナルでは質問し、CI では 2 で終了します。[1 つのフォルダーに複数のプロジェクト](several-projects.html)をご覧ください。ソリューションとして解析すると、各プロジェクトに独自の `.qualis/` が、ルートには `.qualis/solution.json` が作られます。

| オプション | 意味 |
|---|---|
| `--as project\|solution` | フォルダー全体で 1 つのレポート、またはプロジェクトごとに 1 つのレポート。この実行に限り、設定の `layout`/`solution` を上書きします。 |
| `--projects <globs>` | ソリューションのプロジェクト。コンマ区切りのフォルダーまたは glob（`packages/*,!packages/docs`）。`--as solution` を含意します。 |
| `-c, --config <file>` | 設定ファイル（既定：`dir` の `qualis.config.json`）。 |
| `-o, --output <dir>` | 出力ディレクトリ（既定：`output.dir`、`.qualis`）。 |
| `-f, --format <list>` | コンマ区切りの形式：`json`、`sarif`。 |
| `--new-code <ref>` | 新しいコードを比較する git の基準。 |
| `--no-new-code` | 新しいコードの検出を無効にします。 |
| `--coverage <glob>` | カバレッジのレポート（LCOV、Cobertura、OpenCover、JaCoCo、Clover、Go カバレッジプロファイル）。繰り返し指定できます。 |
| `--tests <glob>` | テストのレポート（JUnit XML または TRX）。繰り返し指定できます。 |
| `--trust` | 解析するプロジェクトを信頼します。設定の `tests.run` コマンドを実行し、プロジェクトが提供するプラグイン（パス、コマンドで指定されたもの、プロジェクトにインストールされたもの）を読み込み、実行可能なリンター設定を読み取ります。`QUALIS_TRUST=1` でも指定できます。指定がない場合、ターミナルでは Qualis が先に質問して答えを記憶します。それ以外では、コマンドを飛ばし、プラグインを拒否し、リンターが決めるはずのルールをオフにします。[セキュリティモデル](security.html)をご覧ください。 |
| `--run-tests <command>` | 解析の前にシステムのシェルで実行するコマンド。通常はテストとカバレッジのレポートを作るために使います。設定の `tests.run` を置き換えます。繰り返し指定できます。 |
| `--no-run-tests` | `tests.run` のコマンドを実行しません。 |
| `--external <glob>` | 取り込む、ほかのリンターやアナライザーのレポート（SARIF 2.1.0 または ESLint JSON）。繰り返し指定できます。 |
| `--include-sources` | ファイルの内容をレポートに埋め込みます（プロジェクトのフォルダーにアクセスできないビューアーにだけ必要です）。 |
| `--no-dependencies` | 依存関係に既知の脆弱性がないかを確認しません。 |
| `--offline` | ネットワークに接続せず、アドバイザリのキャッシュだけで依存関係を確認します。 |
| `--force` | 前回の解析から何も変わっていなくても、もう一度解析します。 |
| `--history <n>` | `<output>/history` に保持する解析の数。最新のものを含みます（既定：`output.history`、20）。`0` で履歴を無効にします。 |
| `--issues` | 要約の前に、すべての指摘を 1 行に 1 件ずつ表示します。 |
| `--no-fail` | ゲートが不合格でも 0 で終了します。 |
| `--strict` | データのない品質ゲートの条件で、ゲートを不合格にします（独自の設定がないすべての条件に `qualityGate.onNoData: "fail"`）。CI で使ってください。 |
| `--strict-plugins` | 同じプロセスで動くプラグインの結果をスキーマで検証します（別プロセスのプラグインは常に検証されます）。 |
| `-q, --quiet` | エラーだけを表示します。 |
| `-v, --verbose` | プラグインのログと警告を表示します。 |

例：

```bash
qualis analyze                                   # the current folder
qualis analyze ~/projects/my-app --issues        # another folder, every issue printed
qualis analyze --format json,sarif               # also write .qualis/report.sarif
qualis analyze --coverage "**/coverage.opencover.xml" --tests "**/*.trx"
qualis analyze --run-tests "npm test" --tests reports/junit.xml   # run the tests first
qualis analyze --new-code origin/main            # new code since the merge base with origin/main
qualis analyze --no-fail --quiet                 # write the report, never fail the build
qualis analyze --as solution                     # a monorepo: one report per project
qualis analyze --projects "packages/*"           # only the packages, as a solution
```

## qualis rules

```bash
qualis rules [dir] [--json] [--config <file>]
```

設定されたプラグインのルールを、種類、実際の重大度、有効かどうかとともに一覧表示します。`--json` では、参考資料を含むルールの完全な定義を表示します。

## qualis init

```bash
qualis init [dir] [--as project|solution] [--projects <globs>]
```

既定の品質ゲートと一般的なレポートの場所を含む `qualis.config.json` を書き出します。既存のファイルは上書きしません。フォルダーに複数のプロジェクトがある場合は、ターミナルで[プロジェクトかソリューションかの質問](several-projects.html#the-question)をし、答えを書き込みます。コマンドラインでは `--as` と `--projects` で答えられます。

git リポジトリでは、フォルダーの `.gitignore` に `.qualis/` も追加し、ファイルがなければ作成します。リポジトリのいずれかの `.gitignore` がすでにこのフォルダーを無視している場合や、`.qualis/history/` や `!.qualis/` のようにこのフォルダーについて自分で書いた行がファイルにある場合は、ファイルを変更しません。`qualis analyze` も、[複数のプロジェクト](several-projects.html)についての回答を保存するために `qualis.config.json` を作成するとき、同じことを行います。

## qualis validate

```bash
qualis validate                       # the report of the current folder
qualis validate path/to/project       # the report of another folder
qualis validate .qualis/report.json   # a report file
```

レポートを公開されているスキーマと照合し、そのデータをレポートに含まれる[フィンガープリント](report-format.html#fingerprint)と照合します。レポートを使う独自のツールを書くときや、[コンプライアンスの証跡](compliance-evidence.html)の文書と一緒に渡されたデータを検証するときに役立ちます。レポートが無効な場合や、解析後に変更されている場合は `2` で終了します。

`--fingerprint <sha256>` は、文書に印刷されたものなど、別の経路で入手したフィンガープリントともデータを比較します。レポートを変更した人はフィンガープリントを計算し直せるため、データが文書のものであることを証明できるのはこの比較だけです。

引数は任意で、レポートファイルかフォルダーを指定できます（既定：現在のフォルダー）。フォルダーの場合、Qualis はその中に `report.json` があればそれを使い、なければ出力フォルダーの `report.json` を使います。出力フォルダーは、そのフォルダーの `qualis.config.json`（または `--config` で指定したファイル）の `output.dir`、次に `.qualis` です。レポートが見つからない場合、コマンドは探した場所を示し、`2` で終了します。

[ソリューション](several-projects.html)のルート（`.qualis/solution.json` があり自身のレポートがないフォルダー、またはソリューションとして設定されたフォルダー）では、`validate` は `solution.json` と各プロジェクトの最新のレポートを検査し、ないものや無効なものがあれば `2` で終了します。

## qualis evidence

```bash
qualis evidence                       # from the report of the current folder
qualis evidence path/to/project       # from the report of another folder
```

最新の解析から、顧客や監査人に渡す文書を HTML と PDF で作成し、データのフィンガープリントを記載します。[コンプライアンスの証跡](compliance-evidence.html)を参照してください。レポートは `qualis validate` と同じ方法で探します。[ソリューション](several-projects.html)のルートでは、プロジェクトごとに 1 つの文書を作成します。

| オプション | |
|---|---|
| `-c, --config <file>` | レポートの場所を示す設定ファイル。 |
| `-o, --output <dir>` | 書き込み先のフォルダー（既定：レポートの隣の `evidence/<start of the fingerprint>/`）。ソリューションでは使えません。 |
| `-f, --format <list>` | `html`、`pdf`、または両方（既定：`html,pdf`）。 |
| `--template <file>` | 独自の HTML テンプレート。 |
| `--issues` | すべての指摘の一覧を追加します。 |
| `--estimate` | [再構築費用の見積もり](compliance-evidence.html#estimated-rebuilding-cost)を追加します。 |
| `--day-rate <usd>` | 見積もりに使う 1 日あたりの単価（ドル、既定：`500`）。`--estimate` も有効になります。 |

品質ゲートの結果にかかわらず、文書を書き出せたときは `0` で終了します。レポートがない、レポートが解析後に変更されたかフィンガープリントのないバージョンで書かれた、PDF 用のブラウザーがないなどの理由で書き出せない文書があるときは `2` で終了します。

## qualis result

```bash
qualis result                 # the latest analysis of the current folder
qualis result path/to/project
qualis result --json
```

解析を再実行せずに、最新の解析の結果を表示します。品質ゲートとその条件、そして `qualis analyze` と同じ要約です。レポートは `qualis validate` と同じ方法で探します。[ソリューション](several-projects.html)のルートでは、各プロジェクトの最新のレポートからソリューションの要約を表示します（`--json` ではプロジェクトごとに 1 項目）。いずれかのプロジェクトのゲートが不合格なら `1`、レポートのないプロジェクトがあれば `2` で終了します。

| オプション | 効果 |
|---|---|
| `-c, --config <file>` | `output.dir` を調べるために使う設定ファイル。 |
| `--issues` | すべての指摘を表示します。 |
| `--json` | プロジェクト、解析、品質ゲート、測定値、環境変数を JSON で表示します。 |
| `--no-fail` | 品質ゲートが不合格でも `0` で終了します。 |

解析の品質ゲートが不合格なら `1` で終了するので、前のステップが書き出したレポートを CI のステップで確認できます。

## qualis ui

```bash
qualis ui [dir...] [options]
```

これらのフォルダー（既定：現在のフォルダー）のプロジェクトで [Qualis UI](ui-install.html#with-npm) を起動します。UI は読み取るだけです。別途インストールするパッケージ `{{npm-scope}}/qualis-ui` の `qualis-ui start` を実行します：`npm install --global {{npm-scope}}/qualis-ui`。オプションは `qualis-ui start` と同じです。

## qualis trust

```bash
qualis trust list
qualis trust revoke [dir]
```

`list` は、記憶されている信頼の質問への答えを、日付とフォルダーとともに表示します。`revoke` はフォルダー（既定：現在のもの）の答えを忘れ、次の解析で再び質問するようにします。[セキュリティモデル](security.html#code-from-the-analysed-project-runs-only-when-you-trust-it)をご覧ください。

## qualis plugin check

```bash
qualis plugin check <module>
qualis plugin check --command <program> [args...]
```

プラグインの作者向け：プラグイン（パスまたはパッケージ名で指定したモジュール、または引数付きのプログラム）を読み込み、すべてのルールの例を実行し、すべての結果を契約に照らして検査します（[契約の検査](language-plugins.html#3-the-contract-check)を参照）。プラグインが契約を守っていれば `0`、守っていなければ `1`、引数が誤っていれば `2` で終了します。プラグインは実行されるので、自分のコードだけを検査してください。

## 終了コード

`0` はゲートが合格（または `--no-fail`）、`1` はゲートが不合格、`2` はエラーの発生を表します。ソリューションの場合、いずれかのプロジェクトのゲートが不合格なら `1`、解析できなかったプロジェクトがあるとき、またはフォルダーに複数のプロジェクトがあり解析方法がどこにも示されていないときは `2` です。
