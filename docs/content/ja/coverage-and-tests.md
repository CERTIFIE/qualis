---
title: カバレッジとテスト
description: コードカバレッジ（LCOV、Cobertura、OpenCover、JaCoCo、Clover、Go）とテスト結果（JUnit XML、TRX）を取り込みます。
source: fc96eb2e6a6ed3fb
---
Qualis は、テストランナーが出力したレポートを読み取ります。`coverage.reports` と `tests.reports`（glob パターン）、または `--coverage` と `--tests` で設定します。[`tests.run`](#run-the-tests-before-the-analysis) に記載したコマンドで、解析の前に Qualis 自身がテストを実行することもできます。

## 解析の前にテストを実行する

`tests.run` には 1 つのコマンドライン、またはその一覧を指定し、`qualis analyze` がレポートを読む前に実行します。コマンドはツールに依存しません。Qualis は各コマンドを、ターミナルに入力するのとまったく同じように、システムのシェル（Linux と macOS では `/bin/sh`、Windows では `cmd.exe`）に渡します。そのため、どのテストランナーでも動作し、シェルの構文（`&&`、パイプ、リダイレクト、変数）も使えます。

```json title="qualis.config.json"
{
  "tests": {
    "run": [
      "dotnet test --logger trx --collect \"XPlat Code Coverage\"",
      "npm test -- --coverage"
    ],
    "reports": ["**/*.trx", "reports/junit.xml"]
  },
  "coverage": { "reports": ["**/coverage.cobertura.xml", "coverage/lcov.info"] }
}
```

- コマンドは、プロジェクトのルート（解析するフォルダー）で、記載された順に 1 つずつ実行されます。最初の失敗で止めるには、`&&` でつないだ 1 つのコマンドとして書きます。
- 出力は、書き出されるそばからターミナルに表示されます（stdout には要約だけが残るように stderr に出力します）。各コマンドの前には `$ <command>` が付きます。`--quiet` で非表示になります。
- コマンドが失敗しても（たいていはテストの一部が失敗したためです）、解析は **止まりません**。Qualis は終了コードと出力の最後の数行を含む警告をレポートの `diagnostics` に記録し、次のコマンドを実行してから、書き出されたレポートを読みます。失敗したテストはレポートから数えられ、既定の品質ゲートを不合格にします（`testFailures`）。したがってビルドは正しい理由で止まり、レポートにはどのテストが失敗したかが示されます。プログラムが見つからない場合も同じように失敗します（`/bin/sh` では終了コード 127）。
- 先にテストを実行すると、テストとカバレッジのレポート以外に解析が読むものも更新されます。たとえば `dotnet test` はプロジェクトをビルドし、その[ビルドエラーログ](external-issues.html#net-build-error-logs)を書き直します。
- コマンドの実行後、設定に一致したテストやカバレッジのレポートのうち、今回の実行より古いものについて、Qualis はそれぞれ警告します。コマンドが書き直していないので、以前の実行のものかもしれません。

コマンドはリポジトリから来るため、プロジェクトが信頼されている場合にだけ実行されます：`qualis analyze --trust`、`QUALIS_TRUST=1`、またはターミナルでの Qualis の質問に「はい」と答えた場合です。それ以外では警告を出して飛ばします（[セキュリティモデル](security.html)を参照）。

`qualis analyze --no-run-tests` はコマンドを飛ばします。前の手順ですでにテストを実行したパイプラインなどで使います。`--run-tests <command>`（繰り返し指定可）は、1 回の実行に限って一覧を置き換えます。

## データがない場合

Qualis がテストを実行するのは、`tests.run` に指定があり、プロジェクトが信頼されている場合だけです。レポートがなければ、テストとカバレッジの測定値は空になります。そのときは、レポートの `analysis.missingData.tests` と `analysis.missingData.coverage` に理由が記録され、`qualis analyze` の要約と、UI の「テスト」および「カバレッジ」のカードに表示されます：

| 理由 | 意味 |
|---|---|
| `not-configured` | レポートのパターンが設定されていない（`tests.reports`、`coverage.reports`）。 |
| `no-match` | パターンに一致するファイルがない：たいていは、テストを実行していないか、レポートなしで実行しています。 |
| `not-trusted` | プロジェクトが信頼されていないため、`tests.run` が飛ばされた。 |
| `command-failed` | `tests.run` は実行されたが、パターンに一致するレポートを書き出さなかった。 |
| `unmatched-files` | カバレッジのレポートに、解析したファイルが 1 つも含まれていない。 |
| `no-test-code` | プロジェクトにテストコード（`tests.sources`）もレポートもない。 |

各項目には `message` と `fix` があります。プロジェクトが Vitest、Jest、Mocha、Node のテストランナー、または .NET のテストプロジェクトを使っている場合、`runner` には、テストを実行して Qualis が読めるレポートを書き出すコマンドが入ります。たとえば `npx vitest run --reporter=default --reporter=junit --outputFile.junit=junit.xml`（カバレッジには `--coverage --coverage.reporter=lcov` を追加）や `dotnet test --logger trx --results-directory TestResults` です。これを見つけるために Qualis が読むのは `package.json` とプロジェクトファイルだけで、何も実行しません。

ソリューションでは、各プロジェクトがそれぞれのフォルダーで解析されるため、それぞれのレポートが必要です。各プロジェクトのテストを実行し（またはプロジェクト自身の `qualis.config.json` に `tests.run` を書き）、`**/junit.xml` のようにプロジェクトのフォルダー内で一致するパターンを使ってください。

## カバレッジ

| 形式 | 出力するツール |
|---|---|
| LCOV (`lcov.info`) | Vitest、Jest、c8、nyc、Istanbul、SimpleCov（simplecov-lcov）、ほか多数 |
| Cobertura XML | coverlet / `dotnet test --collect "XPlat Code Coverage"`、Python の coverage.py、ほか多数 |
| OpenCover XML | `Format=opencover` を指定した coverlet、OpenCover、AltCover |
| JaCoCo XML (`jacoco.xml`) | Maven（`jacoco:report`）または Gradle（`jacocoTestReport`、XML を有効化）の JaCoCo、Kotlin とほかの JVM 言語 |
| Clover XML (`clover.xml`) | PHPUnit（`--coverage-clover`）、OpenClover、Istanbul / Jest（`clover` レポーター） |
| Go カバレッジプロファイル | `go test -coverprofile=coverage.out ./...` |

形式は内容から判別されます。レポートのパスは、プロジェクトのルート、レポートのフォルダー、または Cobertura ファイルの `<source>` ルートからの相対パスとして、解析したファイルと照合されます。別のフォルダーやコンテナーで作成されたレポートは、一意に決まるパスの末尾で照合されます。一致しなかったレポート内のファイルは、警告に件数が示されます。

- **JaCoCo** は、ソースフォルダーを含めず、パッケージとソースファイルでファイルを示します（`com/example/Cart.java`）。Qualis は、パスの末尾がそれに一致する唯一の解析済みファイルと照合します（たとえば `src/main/java/com/example/Cart.java`）。
- **Go** のプロファイルは、インポートパスでファイルを示します（`example.com/shop/internal/cart/cart.go`）。Qualis は、解析した `.go` ファイルより上にある `go.mod` ファイルの `module` 行を読み、パスをそのモジュールのフォルダーに対応させるので、複数のモジュールを持つリポジトリでも動作します。対応する `go.mod` がない場合は、パスの末尾で照合します。モジュールの外のファイル（`_/abs/path/file.go`）は絶対パスとして読みます。
- **Clover** のファイルは、`path` 属性（ほとんどのレポートでは絶対パス）で照合されます。

カバレッジは解析したファイルについてだけ数えるので、Java、Kotlin、PHP、Go のカバレッジには、その言語の[プラグイン](plugins.html)が必要です。

| 測定値 | 定義 |
|---|---|
| カバー対象の行 | レポートが実行可能として挙げる行（LCOV の `DA` レコード、Cobertura の行、OpenCover のシーケンスポイント、JaCoCo の命令を含む行、Clover の `stmt` 行、文を含む Go のブロックの行）。分岐のレコードしかない行は、行そのものではなく条件を数えます。Vitest の V8 カバレッジは、JSX の行にそのようなレコードを書き出します。 |
| 行カバレッジ | カバーされた行 ÷ カバー対象の行 × 100。 |
| 分岐カバレッジ | カバーされた条件 ÷ カバー対象の条件 × 100（LCOV の `BRDA` レコード、Cobertura の `condition-coverage`、OpenCover の分岐点、JaCoCo の `mb`/`cb` カウンター、Clover の `cond` 行から）。Go のプロファイルに分岐のデータはありません。 |
| カバレッジ | （カバーされた行 + カバーされた条件）÷（カバー対象の行 + カバー対象の条件）× 100。 |

### レポートにないファイル

テストランナーは通常、テストが読み込んだファイルだけを報告します。どのテストもインポートしないページやモジュールはまったく現れず、無視するとカバレッジが過大になります。そのため Qualis は既定で（`coverage.missingFiles: "uncovered"`）、どのレポートにも出てこない解析済みのソースファイルをすべて **未カバー** として数えます。カバー対象の行は、言語プラグインが提供する場合はカバレッジツールが計測対象とする行（`executableLines`）、それ以外の場合はコード行です。これは、少なくとも 1 つのレポートに現れる言語にだけ適用されます。TypeScript のカバレッジはあるが .NET のカバレッジはないプロジェクトが、C# のファイルのせいで不利になることはありません。レポートでは、これらのファイルに `coverage.notInReports: true` が付きます。

> [!NOTE]
> レポートにないファイルのカバー対象の行は見積もりです。C# プラグインは coverlet と同じように、文、メソッド本体の波括弧、式本体、初期化子を数えます。実際のプロジェクトでは、coverlet が計測した行との差は 6% 以内でした。インターフェイスは行を数えません。TypeScript プラグインは、Istanbul や Vitest と同じように各文の最初の行を数えます。Node.js と c8 はすべての行を報告するため、それらのレポートと併せると、レポートにないファイルの比重は記載されたファイルより小さくなります。Ruby プラグインは、Ruby 自身の `Coverage` モジュールが対象とする行を数えます。正確な値を得るには、すべてのソースファイルを報告するようにテストランナーを設定するか（たとえば Vitest の `coverage.include`、c8 の `--all`）、`coverage.missingFiles` を `"ignore"` にしてそのようなファイルを除いてください。

テストコード（[`tests.sources`](configuration.html#test-code)）がカバーされることは求められません。レポートからも、レポートにないファイルからも除かれます。ほかのファイルは `coverage.exclude` で除外します。既定の一覧は `**/*.d.ts`、`**/*.config.{js,cjs,mjs,ts,cts,mts}`、`**/*.{gemspec,rake,ru}`、`**/config/{application,boot,environment,importmap,puma,routes}.rb`、`**/config/{environments,initializers}/**/*.rb` と `**/db/{migrate/**/*,seeds}.rb` です。`coverage.exclude` を設定すると、この一覧は置き換えられます。

OpenCover のレポートは、行ではなく *シーケンスポイント*（文）を数えます。Qualis は、シーケンスポイントがまたがるすべての行にその訪問回数を付け、各分岐点をその行の 1 つの条件として数えます。生成されたファイル（たとえばソースジェネレーターが `obj/` に出力するもの）は解析の対象ではないので、合計から除かれます。カバレッジが OpenCover ファイルに書かれた要約とわずかに異なることがあるのは、このためです。

JaCoCo はバイトコード命令を測定します。行は、その命令が 1 つでも実行されれば（`ci` > 0）カバーされたことになり、各分岐（`mb` + `cb`）は 1 つの条件です。

Go のプロファイルは、文の数と実行回数を持つブロックの一覧です。ブロックがまたがるすべての行にその回数が付くので、行にかかるブロックのいずれかが実行されていれば、その行はカバーされています。文のないブロックは飛ばします。複数の実行をまとめたプロファイルでは同じブロックが繰り返されることがあり、その回数は合計されます。

Clover のレポートはツールによって異なります。OpenClover は分岐ごとに `cond` 行を 1 つ書き、真になった回数と偽になった回数を記録します。Qualis は 2 つの条件として数え、回数が 0 より大きければカバーされたものとします。Istanbul（Jest の既定の `clover.xml`）は、`cond` 行に、その行のカバーされた分岐（`truecount`）とカバーされていない分岐（`falsecount`）を書き、Qualis はそのとおりに数えます。Istanbul は行の `count` も書くので、両者は区別できます。`method` 行は宣言を示すもので、LCOV と同じくカバー対象の行ではありません。Jest は既定で `clover.xml` と `lcov.info` の両方を書き出します。取り込むのは一方だけにしてください。

レポートは、ビューアーがソースに色を付けられるように、ファイルごとにカバーされた行、カバーされていない行、一部がカバーされた行を保持します。

## テスト

| 形式 | 出力するツール |
|---|---|
| JUnit XML | Vitest、Jest (jest-junit)、Node.js（`--test-reporter=junit`）、pytest、Maven Surefire、ほか多数 |
| TRX | `dotnet test --logger trx` |

Node のテストランナーは、最上位のテストを `<testsuite>` なしで `<testsuites>` の直下に書き出します。Qualis は、それらをテストファイルごとに 1 つのスイートにまとめます（プロジェクトからの相対パスである `file` 属性を使います）。

レポートには、スイートと、各テストケースの状態（`passed`、`failed`、`error`、`skipped`）、所要時間、失敗メッセージ、さらに合計と成功率（合格したテスト ÷ 実行したテスト × 100）が含まれます。
