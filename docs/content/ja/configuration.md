---
title: 設定
description: qualis.config.json ファイル：ファイル、プラグイン、ルール、レポート、新しいコード、品質ゲート、出力。
source: cb008c5ea880f786
---
Qualis は、プロジェクトのルートから `qualis.config.json`（または `.qualis.json`）を読み取ります。すべての項目は任意で、`qualis init` でひな形を作成できます。ファイルは [config.schema.json](schemas/config.schema.json) で検証され、無効なファイルがあると解析は終了コード 2 で停止します。

```json title="qualis.config.json"
{
  "$schema": "{{site-url}}schemas/config.schema.json",
  "project": { "key": "shop", "name": "Shop" },
  "exclude": ["**/generated/**"],
  "coverage": { "reports": ["coverage/lcov.info"] },
  "tests": { "run": "npm test", "reports": ["reports/junit.xml"] },
  "newCode": { "reference": "auto" },
  "rules": {
    "typescript:strict-equality": "off",
    "typescript:cognitive-complexity": { "params": { "max": 20 } }
  },
  "output": { "dir": ".qualis", "formats": ["json", "sarif"] }
}
```

## プロジェクトの構成

Qualis はテストを除いたパッケージ、ファイル、コードを調べ、当てはまるタグをプロジェクトに付けます。タグはレポート、ターミナル、[Web UI](web-ui.html) に表示されます。ソリューションには、すべてのプロジェクトのタグが付きます。

| タグ | 条件 |
|---|---|
| `frontend` | ページとスタイル: React や Blazor のようなページ用フレームワーク、ビュー（`.cshtml`、`.erb`、`.tsx`…）、スタイルシート。 |
| `backend` | サーバー: Express、Fastify、NestJS、ASP.NET Core、Rails など、Next.js のルート、`createServer()`。 |
| `api` | 自分のページだけでなく、他者のプログラムからも呼び出せるバックエンド。次のどれか一つで十分です。呼び出し元の API キーを読み取る、他のアプリケーションにトークンを渡す、Webhook を受け取る、任意のサイトのページに応答する。多くのサーバーは自分のページのために機能を記述するので、OpenAPI の記述はバージョン付きのアドレス（`/v1/…`）と一緒の場合だけ数えます。 |
| `database` | ドライバーや ORM、マイグレーション、スキーマ、`.sql` ファイル。 |

API のセキュリティルールはタグに依存せず、すべてのサーバーで実行されます。API を誰が呼び出すかは、必ずしもコードに書かれていません。タグが足りない、または誤っている場合は、すべてを手動で設定してください。この一覧は Qualis が見つけたものを置き換え、`[]` はタグなしを意味します。

```json
{ "project": { "tags": ["backend", "api", "database"] } }
```

## 複数のプロジェクト

複数のプロジェクトを含むフォルダー（ワークスペースのあるモノレポ、複数の `.csproj` を含む .NET ソリューション）では、ルートのファイルが解析方法を示します。[1 つのフォルダーに複数のプロジェクト](several-projects.html)をご覧ください。

| フィールド | 意味 |
|---|---|
| `layout` | `"project"`：フォルダー全体で 1 つのレポート。`"solution"`：検出されたプロジェクトごとに 1 つのレポート。 |
| `solution.name` | ソリューション名（既定：`.sln`、ルートの `package.json` の名前、またはフォルダー名）。 |
| `solution.projects` | ルートからの相対で指定するメンバーのフォルダーまたは glob（`packages/*`、`!packages/docs`）。既定は検出されたプロジェクト。`solution` セクションがあれば `"layout": "solution"` とみなされます。 |
| `extends` | メンバーのファイルで `false`：ルートの設定を無視します。それ以外では、メンバーはルートの設定を使い、自身の設定で上書きします。 |

## ファイル

| フィールド | 既定値 | 意味 |
|---|---|---|
| `include` | `["**/*"]` | 解析するファイルの glob パターン。プロジェクトのルートからの相対です。 |
| `exclude` | `[]` | 飛ばす対象に加えるパターン。 |
| `respectGitignore` | `true` | git の作業ツリーの中では、git が追跡しているか、無視していないファイルだけが対象になります。 |

次のパターンは常に除外されます：`node_modules`、`.git`、`.qualis`、`dist`、`out`、`obj`、`*.min.js`、`*.Designer.cs`、`*.g.cs`、`*.g.i.cs`、`vendor/bundle`、`db/schema.rb`。2 MB を超えるファイルは飛ばされ、レポートの診断に一覧が出ます。ファイルは、その拡張子を扱うプラグインがある場合にだけ解析されます。

`bin`、`build`、`coverage` という名前のフォルダーには、ソースコードが入っていることも、ツールの出力が入っていることもあるため、Qualis は一つずつ判断します。git がその中のファイルを追跡している場合、または `src/coverage` のように、プロジェクトのルートにもマニフェスト（`package.json`、`*.csproj`、`Gemfile` など）の隣にもない場合に、そのフォルダーを解析します。git の外では後者だけが当てはまります。これらのフォルダーでは、ソースマップ、アセンブリ（`*.dll`）、カバレッジレポート（`lcov.info` など）が出力の目印です。それらと同じ場所やその下にあるものは、リポジトリにあっても飛ばされます。ソースマップのないバンドルなど、git に入れているほかの出力を飛ばすには、`exclude` に追加します。

### テストコード

`tests.sources` には、テストコードの glob パターンを記載します。テストファイルは解析されてレポートに載りますが（`"test": true`）、規模、複雑度、重複、カバレッジの測定からは除かれ、その行は負債比率に数えません。規模は `measures.overall.testCode` に別途示されます。

| フィールド | 既定値 | 意味 |
|---|---|---|
| `tests.sources` | `**/*.test.*`, `**/*.spec.*`, `**/*.cy.*`, `**/__tests__/**`, `**/__mocks__/**`, `**/test/**`, `**/tests/**`, `**/e2e/**`, `**/cypress/**`, `**/*.Tests/**`, `**/*.UnitTests/**`, `**/*.IntegrationTests/**`, `**/*Tests.cs`, `**/spec/**/*.rb`, `**/*_spec.rb`, `**/*_test.rb` | テストコードのパターン。既定の一覧を置き換えます。`[]` にすると、すべてのファイルを製品コードとして扱います。 |

既定では、`testing/` のように、テスト用の補助コードだけでなく製品コード（ドキュメントのページ、利用者に配布される `*.Testing` ライブラリ）も含みうるフォルダーは対象にしていません。テストコードである場合は追加してください：

```json
{ "tests": { "sources": ["**/*.test.*", "**/tests/**", "packages/indexer/src/testing/**"] } }
```


各ルールには **範囲** があります：`main`（製品コード）、`test`（テストコード）、`all`。範囲を宣言しないルールは、バグを報告する場合はすべてのコードに、それ以外は製品コードにだけ適用されます。命名規則、複雑度の上限、セキュリティホットスポットはテストではあまり意味がありませんが、テストのバグはテストそのものを誤らせるからです。テストコードで見つかった指摘も、ほかと同じく合計と評価に数えます。ルールカタログには各ルールの範囲が示され、ルールの設定の `scope` で変更できます。

## プラグイン

`plugins` には読み込むプラグインを記載し、既定の一覧を置き換えます。同梱プラグイン、そのオプション、ほかのプラグインの追加方法については、[プラグインを追加する](add-plugins.html)をご覧ください。

## ルール

`rules` の各キーはルールの id です。値は次のいずれかです：

| 値 | 効果 |
|---|---|
| `"off"` | ルールを無効にします。 |
| `"on"` | 既定の重大度でルールを有効にします。 |
| `"blocker"` … `"info"` | この重大度でルールを有効にします。 |
| `{ "enabled", "severity", "params", "exclude", "scope" }` | 完全な形：`params` はルールのパラメーターを設定し、`exclude` はルールを適用しないファイルの glob パターンを、`scope`（`main`、`test`、`all`）は適用するコードを指定します（[テストコード](#test-code)を参照）。 |

```json
{
  "rules": {
    "csharp:no-hardcoded-credentials": { "exclude": ["samples/**"] },
    "typescript:no-unsafe-html-sink": { "scope": "all" },
    "typescript:too-many-parameters": { "severity": "minor", "params": { "max": 5 } }
  }
}
```

不明なルールの id とパラメーターは、レポートの診断に警告として出ます。取り込んだレポートのルール（`external:<tool>:<rule>`、[外部の指摘](external-issues.html)を参照）には、`params` を除いて同じ設定を使えます。[ルールカタログ](rules/index.html)には、すべてのルールがパラメーターとともに載っています。

役に立つかどうかがプロジェクトによって異なるため、既定で無効なルールがあります。何度も書かれた文字列（`typescript:repeated-text`、`csharp:repeated-text`、`ruby:repeated-text`）、名前のない数値（`eslint:no-magic-numbers`、`eslint:ts-no-magic-numbers`、`csharp:magic-number`、`ruby:magic-number`）、コンソールへの出力（`eslint:no-console`、`csharp:console-output`）、サーバーが送らないセキュリティヘッダー（`typescript:missing-security-headers`、`csharp:missing-security-headers`）、言語だけで足りる jQuery（`typescript:jquery-native-equivalent`）です。`"on"` またはパラメーターで有効にします：

```json
{
  "rules": {
    "csharp:magic-number": "on",
    "typescript:repeated-text": { "enabled": true, "params": { "max": 5 } }
  }
}
```

ルールパックの一部のルールは、同等の Qualis のルールを **置き換えます**。たとえば `roslyn:ca5351` は `csharp:no-weak-hash` を、`eslint:no-eval` は `typescript:no-eval` を置き換えます。置き換えるルールが有効で、そのパックを実行できた場合、置き換えられたルールは実行されません（.NET のない環境の Roslyn パックでは、C# のルールがそのまま残ります）。置き換えられたルールを `rules` に書くと、両方が残ります。レポートの診断には、置き換えがすべて記載されます。

### プロジェクトのリンターが決める

リンターを設定したチームは、自分たちのルールを選んでいます。解析するプロジェクトに ESLint、Oxlint、.NET アナライザーの設定がある場合、そのルールのいずれかと同じ問題を検出する Qualis のルールは、`rules` で設定されていないかぎり、リンターの設定に従います：

| リンターでの同等のルールの設定 | Qualis のルール |
|---|---|
| `off`（ESLint `0`、Oxlint `allow`、.NET `none` または `silent`） | 実行されません。 |
| `error`（ESLint `2`、Oxlint `deny`、.NET `error`） | `major`、またはより高い自身の重大度で実行されます。 |
| `warn`（ESLint `1`、.NET `warning`） | `minor`、またはより低い自身の重大度で実行されます。 |
| .NET `suggestion` | `info` で実行されます。 |
| なし | 既定値のままです。 |

既定でオフの Qualis のルールは、リンターが同等のルールをオンにしていると実行されます。同等のルールが複数ある場合（`no-unused-vars` と `@typescript-eslint/no-unused-vars`）、最も高い設定が優先されます。[ルールカタログ](rules/index.html)の各ルールのページには同等のルールが載っています。`rules` の値は常にリンターより優先されます。

Qualis は、プロジェクトのフォルダーで次のファイルを探します：

| リンター | コードを実行せずに読み取るもの | プロジェクトが[信頼されている](security.html)場合にだけ読み取るもの |
|---|---|---|
| ESLint | `.eslintrc.json`、`.eslintrc`、`package.json` の `eslintConfig`（そこで設定された `rules`） | `eslint.config.js`（`.mjs`、`.cjs`、`.ts`、`.mts`、`.cts`）、`.eslintrc.js`、`.eslintrc.cjs`：プロジェクトにインストールされた ESLint が、プリセットも含めてルールを計算します |
| Oxlint | `.oxlintrc.json` | `oxlint.config.ts`（および `.js`、`.mjs`…）：プロジェクトの `oxlint --print-config` |
| .NET アナライザー | `.editorconfig` の `dotnet_diagnostic.<id>.severity`、次に `.globalconfig` | |

プロジェクトが信頼されていない場合や、設定を読み取れない場合、Qualis にはその設定がわかりません。重なる Qualis のルールは実行されず、その数がレポートの診断の警告に示されます。`--trust` を付けて実行するか、[`--external`](external-issues.html) でリンター自身のレポートを取り込んでください。

### 指摘を抑制する

指摘が意図した例外である場合は、コメントにディレクティブを書き、`--` の後ろに理由を書きます：

```ts
// qualis-ignore-next-line typescript:no-weak-hash -- ETag only, not a security use
const etag = createHash("md5").update(body).digest("hex");

const data = eval(trusted); // qualis-ignore-line typescript:no-eval -- input built above
```

| ディレクティブ | 範囲 |
|---|---|
| `qualis-ignore-line [rule-id …]` | コメントのある行。 |
| `qualis-ignore-next-line [rule-id …]` | コメントの次の行。 |
| `qualis-ignore-file [rule-id …]` | ファイル全体。 |

ルールの id がない場合、ディレクティブはすべてのルールに適用されます。同じ行の新しい問題も報告されるように、ルールの id を書くことをおすすめします。

## レポート

| フィールド | 意味 |
|---|---|
| `coverage.reports` | LCOV、Cobertura XML、OpenCover XML、JaCoCo XML、Clover XML、Go カバレッジプロファイルの glob パターン。[カバレッジとテスト](coverage-and-tests.html)をご覧ください。 |
| `coverage.missingFiles` | `"uncovered"`（既定）は、レポートに現れる言語について、どのレポートにも出てこないソースファイルを未カバーとして数えます。`"ignore"` は除外します。 |
| `coverage.exclude` | テストコード以外で、カバーされることを求めないファイル（既定：`*.d.ts` と `*.config.*`）。既定の一覧を置き換えます。 |
| `tests.run` | 解析の前に、プロジェクトのルートからシステムのシェルで実行するコマンドライン、またはその一覧。たとえば `"dotnet test --logger trx"` や `["npm test", "pytest --junitxml=reports/pytest.xml"]` です。コマンドが失敗しても警告になるだけで、解析は続きます。プロジェクトが信頼されている場合にだけ実行されます（`--trust`、[セキュリティモデル](security.html)を参照）。[解析の前にテストを実行する](coverage-and-tests.html#run-the-tests-before-the-analysis)をご覧ください。 |
| `tests.timeoutMinutes` | `tests.run` の各コマンドの制限時間（分、既定は 60）。その時点でまだ実行中のコマンドは、起動したすべてのプロセスとともに停止され、警告として報告されます。解析は続きます。 |
| `tests.reports` | JUnit XML または Visual Studio TRX ファイルの glob パターン。 |
| `externalIssues.reports` | ほかのリンターやアナライザーの SARIF 2.1.0 または ESLint JSON レポートの glob パターン。[外部の指摘](external-issues.html)をご覧ください。 |
| `externalIssues.types` | 外部ルールの id ごとの指摘の種類（`external:<tool>:<rule>`、`*` は任意のテキストに一致）。既定はコードスメル、ツールがセキュリティのタグを付けたルールではセキュリティホットスポットです。 |
| `externalIssues.dotnetErrorLogs` | 各 `.csproj` と `.vbproj` のビルドエラーログ（SARIF）を、そのプロジェクトのファイルについて読み取ります（既定は `true`）。[.NET のビルドエラーログ](external-issues.html#net-build-error-logs)をご覧ください。 |
| `externalIssues.effortMinutes` | 外部の指摘 1 件の修正工数（分、既定は 5）。 |
| `dependencies.enabled` | 固定されたパッケージのバージョンに既知の脆弱性がないかを確認します（既定は `true`）。[脆弱な依存関係](dependencies.html)をご覧ください。 |
| `dependencies.sources` | アドバイザリデータベース：`osv`、`github`、`nvd` のいずれか（既定は 3 つすべて）。 |
| `dependencies.offline` | アドバイザリのキャッシュだけを使います（既定は `false`）。 |
| `dependencies.cacheDir`, `dependencies.cacheHours` | キャッシュフォルダー（既定はユーザーのキャッシュフォルダー、`null` で無効）と、結果の有効期間（既定は 24 時間）。信頼されていないプロジェクトでは、プロジェクトの外のフォルダーは既定のものに置き換えられます。 |
| `dependencies.privatePackages` | `skip`（既定）：非公開レジストリのパッケージはアドバイザリデータベースに送信せず、メモに一覧を出します。`check`：それらも送信します。 |
| `dependencies.timeoutSeconds` | 各情報源の制限時間（既定は 120）。 |
| `dependencies.exclude` | 情報源に決して送信しないパッケージ名（glob）。 |
| `dependencies.ignore` | 受け入れた脆弱性：`{ "id", "reason", "package"?, "until"? }`。 |

コマンドラインオプションの `--coverage`、`--tests`、`--run-tests`、`--external` は、これらの一覧を上書きします。`--no-run-tests` は `tests.run` を飛ばします。

## 新しいコード

`newCode.reference` は、新しいコードを比較する git の基準を設定します：`"auto"`（既定）、`"origin/main"` のようなブランチ、タグ、コミット、または新しいコードの検出を無効にする `null`。[新しいコード](new-code.html)をご覧ください。

## 重複

| フィールド | 既定値 | 意味 |
|---|---|---|
| `duplication.enabled` | `true` | 重複の検出をオンまたはオフにします。 |
| `duplication.minTokens` | `100` | 重複ブロックの最小の長さ（トークン数）。 |
| `duplication.minLines` | `10` | ブロックがまたがる最小の行数。 |
| `duplication.exclude` | `[]` | 解析はするが、重複は調べないファイル。 |

## 品質ゲートと評価

`qualityGate` でゲートを定義します（[品質ゲート](quality-gate.html)を参照）。`ratings.developmentCostMinutesPerLine`（既定は 30）と `ratings.maintainabilityThresholds`（既定は `[5, 10, 20, 50]`）で保守性評価を調整します（[評価と技術的負債](ratings.html)を参照）。

## しきい値

Qualis が既定で適用するすべてのしきい値と、その変更場所です。既定値は、ほとんどのコード解析ツールが使っている値に従っています。

| しきい値 | 既定値 | 変更に使う設定 |
|---|---|---|
| 関数の認知的複雑度 | 15 | `rules["typescript:cognitive-complexity"].params.max`, `rules["csharp:cognitive-complexity"].params.max`, `rules["ruby:cognitive-complexity"].params.max` |
| 関数の循環的複雑度（ルールは既定でオフ） | 10 | `rules["typescript:function-complexity"].params.max`, `rules["csharp:function-complexity"].params.max`, `rules["ruby:function-complexity"].params.max` |
| 関数のパラメーター | 7 | `rules["typescript:too-many-parameters"].params.max`, `rules["csharp:too-many-parameters"].params.max`, `rules["ruby:too-many-parameters"].params.max` |
| ファイルのコード行数 | 1000 | `rules["typescript:file-too-long"].params.max`, `rules["csharp:file-too-long"].params.max`, `rules["ruby:file-too-long"].params.max` |
| 重複ブロック | 100 トークン、10 行 | `duplication.minTokens`, `duplication.minLines` |
| 保守性評価：A、B、C、D の負債比率の上限 | 5, 10, 20, 50 % | `ratings.maintainabilityThresholds` |
| 負債比率に使う 1 行あたりの開発コスト | 30 分 | `ratings.developmentCostMinutesPerLine` |
| 新しいコードに対する品質ゲート | 新しい指摘 0 件、新しいセキュリティホットスポット 0 件、カバレッジ ≥ 80 %、重複行 ≤ 3 % | `qualityGate` |
| プロジェクト全体に対する品質ゲート | セキュリティ評価 C 以上、失敗したテスト 0 件、解析されなかったファイル 0 件 | `qualityGate` |

この表は、リポジトリのテストでコードの既定値と照合されています。

## 出力

| フィールド | 既定値 | 意味 |
|---|---|---|
| `output.dir` | `.qualis` | レポートのディレクトリ。プロジェクトのルートからの相対です。 |
| `output.formats` | `["json"]` | `json` は `report.json` を、`sarif` は `report.sarif` を書き出します。 |
| `output.includeSources` | `false` | ソースにアクセスできないビューアーのために、ファイルの内容を `report.json` に埋め込みます。 |
| `output.history` | `20` | `<dir>/history` に保持する解析の数（最新のものを含む）。`0` で履歴を無効にします。 |
