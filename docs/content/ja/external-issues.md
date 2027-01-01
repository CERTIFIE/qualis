---
title: 外部の指摘
description: プロジェクトですでに使っているリンターやアナライザーの指摘を取り込みます（SARIF、ESLint JSON）。
source: 7b00874bdf0e0a6b
---
Qualis は、ほかのツールの検出結果を自身のものに加えられます。独自の設定とプラグインを使うプロジェクトの ESLint、.NET のコンパイラーとアナライザー、Semgrep、Ruff、RuboCop、Brakeman、golangci-lint、CodeQL、そのほか SARIF を書き出すあらゆるツールです。Qualis はこれらのツールを実行しません。カバレッジと同じように、出力されたレポートを読み取ります。`externalIssues.reports`（glob パターン）または `--external` で設定します。

```json
{
  "externalIssues": {
    "reports": ["reports/eslint.json", "**/*.sarif"],
    "types": { "external:eslint:react-hooks/*": "bug" },
    "effortMinutes": 5
  }
}
```

## 形式

| 形式 | 出力するツール |
|---|---|
| SARIF 2.1.0 と 1.0 | `eslint -f @microsoft/eslint-formatter-sarif`、`dotnet build -p:ErrorLog=build.sarif`、`semgrep --sarif`、`ruff check --output-format sarif`、`golangci-lint run --out-format sarif`、CodeQL、ほか多数 |
| ESLint JSON | `eslint -f json -o reports/eslint.json` |

形式は内容から判別されます。ファイルのパスには、絶対パス、`file://` URI、SARIF のルート `originalUriBaseIds` からの相対パス、プロジェクトのルートからの相対パスを使えます。ツールは解析と同じリビジョンで実行してください。ファイルの末尾より後ろの行にある指摘は、警告を出して破棄されます。

次の結果は飛ばします：

- `kind` が `pass`、`notApplicable`、`informational` のもの、`baselineState` が `absent` のもの、ソースで抑制されたか、抑制として受け入れられた SARIF の結果；
- プロジェクト外のファイルや、どの言語プラグインも解析しないファイルの指摘（たとえば Python プラグインがない場合の Python）。件数はレポートの診断に示されます；
- ESLint の構文解析エラーと、設定が読み込まないルールを挙げた `eslint-disable` コメントの "Definition for rule … was not found" エラー。どちらも警告で報告されます。

## .NET のビルドエラーログ

C# と Visual Basic のコンパイラーは、ビルドの診断をすべて SARIF ファイル（エラーログ）に書き出します。そこには、コンパイラーの警告（`CS…`）、.NET アナライザー（`CA…`、`IDE…`）、そして StyleCop や Roslynator など、プロジェクト自身の `.editorconfig` で設定されたアナライザーパッケージの結果が含まれます。Qualis は、見つけたすべての `.csproj` と `.vbproj` のエラーログを設定なしで読み取ります：

```bash
dotnet build -p:ErrorLog=build.sarif
```

1. **場所**。 Qualis はまず、プロジェクトファイルで宣言された `ErrorLog` プロパティを探し、なければその `Directory.Build.props` を調べます。たとえば `<ErrorLog>$(MSBuildProjectDirectory)/build.sarif,version=2.1</ErrorLog>` です。どちらにもない場合は、プロジェクトのフォルダーにある `*.sarif` ファイルを読みます。相対パスは各プロジェクトのフォルダーを基準に解決されるため、コマンドラインの `-p:ErrorLog=build.sarif` はそこに書き出します。`$(MSBuildProjectDirectory)`、`$(MSBuildProjectName)`、`$(MSBuildThisFileDirectory)` は展開され、それ以外のプロパティは任意のテキストに一致します。条件は評価されません。解析するフォルダーの外にあるログ（ソリューションのプロジェクトの 1 つを解析するときの、ソリューションの `artifacts/` など）は、プロジェクトが[信頼されている](security.html)場合にだけ読み取ります。
2. **対象のファイル**。 プロジェクトのエラーログは、そのプロジェクトのファイルにだけ有効です。SDK の既定の `Compile` 項目と同じく、上にたどって最も近いプロジェクトファイルがそのプロジェクトのものであるファイルを指します。入れ子のプロジェクトやリンクされたファイルなど、別のプロジェクトのファイルに対する結果は無視され、件数が診断に示されます。ファイルのうち、コンパイラーの実行分だけを読み取ります。
3. **鮮度**。 エラーログの書き出し後にプロジェクトのソースファイルが変更されている場合は、プロジェクトを再ビルドするよう警告します。

ルールの名前は `external:roslyn:<id>` で、たとえば `external:roslyn:CA1822` です。`@qualis/plugin-roslyn` ルールパックも推奨の CA ルールを実行します。両方が同じ行で同じルールを報告した場合は、ルールパックの指摘だけが残ります。エラーログの読み取りをやめるには `externalIssues.dotnetErrorLogs` を `false` にします。`externalIssues.reports` にも一致するエラーログは、そのプロジェクトに限定して 1 回だけ読み取ります。

## ルール

ツールの各ルールは、レポートではルール `external:<tool>:<rule>` になります。たとえば `external:eslint:react-hooks/exhaustive-deps` や `external:semgrep-oss:js.eval-injection` です。`<tool>` は小文字のツール名です（`ESLint` は `eslint` になります）。.NET のコンパイラーは `roslyn` になります。

| 項目 | 値 |
|---|---|
| 種類 | `code-smell`。ツールが `security` のタグを付けたルールや `security-severity` を持つルールは `security-hotspot` となり、レビューが必要です。別の種類を割り当てるには `externalIssues.types` を使います。キーはルールの id で、`*` は任意のテキストに一致します。 |
| 重大度 | レベル `error` → major、`warning` → minor、`note` → info。ESLint の重大度 2 はエラー、1 は警告です。ルールについて報告された最も高いレベルが適用されます。 |
| 工数 | 指摘 1 件あたり `externalIssues.effortMinutes`（既定は 5）。ほかのコードスメルと同じく技術的負債に数えます。 |
| 範囲 | Qualis のルールと同じです。バグはテストコードにも、ほかの種類は製品コードにだけ適用されます。 |
| 参考資料 | ツールが示すルールのドキュメントページ（ある場合）。 |

外部ルールには、`params` を除き、Qualis のルールと同じ `rules` の設定を使えます：

```json
{
  "rules": {
    "external:eslint:no-console": "off",
    "external:eslint:react-hooks/exhaustive-deps": { "severity": "major", "exclude": ["src/legacy/**"] }
  }
}
```

外部ルールの指摘は、ほかの指摘と同じように、評価、品質ゲート、新しいコードに反映されます。Qualis はそれらを検証せず、ルールに検証済みの参考資料はありません。`types` でルールの種類を変えると、影響する評価が変わります。`vulnerability` はセキュリティ評価を下げます。

## ルールパックとの重なり

`@qualis/plugin-eslint` ルールパックは、プロジェクトの設定ではなく独自の設定で ESLint の推奨ルールを実行します。Qualis のプラグインと取り込んだレポートが同じ行で同じルールを報告した場合（たとえば `eslint:no-eval` と `external:eslint:no-eval`）、Qualis の指摘だけが残ります。プロジェクトの ESLint だけに任せるには、`plugins` から `@qualis/plugin-eslint` を外します。
