---
title: Qualis とは
description: Qualis は、出典の明示されたルール、人のためのメトリクス、公開されたレポート形式、追加できる言語を備えた、オープンな静的コード解析ツールです。
source: 0108127c2e12b587
---
Qualis はリポジトリのソースコードを解析し、チームの 1 つの問いに答えます：**この変更はリリースできる品質でしょうか**。 セキュリティ、信頼性、保守性を調べ、テスト結果とカバレッジを読み取り、重複したコードを見つけ、ビルドの成否を決める品質ゲートを評価します。すべてのルールは公式の情報源に基づいています。

## 3 つの構成要素

| 構成要素 | 役割 | 必要ですか？ |
|---|---|---|
| **Qualis CLI** | `qualis` コマンドです。リポジトリを解析し、結果を表示して、`.qualis/` に JSON として保存します。 | はい |
| **プラグイン** | CLI に言語を追加します。TypeScript、JavaScript、C#、Ruby は同梱されています。 | 同梱済み。必要になったら追加します |
| **Qualis UI** | リポジトリの結果（品質ゲート、指摘、コード、カバレッジ、履歴）を表示する Web アプリケーションです。 | 任意 |

## ゼロから結果まで

1. **[CLI をインストールします](installation.html)**：`npm install --global {{npm-scope}}/qualis`。
2. **[リポジトリを解析します](usage.html)**：リポジトリのルートで `qualis analyze` を実行し、ターミナルで結果を確認します。
3. **[プラグインを追加します](add-plugins.html)**（同梱のプラグインが使用言語に対応していない場合）。
4. **結果を利用します**：`.qualis/report.json` は[公開された JSON 形式](report-format.html)に従うので、独自のページやツールを作ることも、あるいは…
5. **[Qualis UI をインストール](ui-install.html)** して **[リポジトリを接続](web-ui.html)** し、結果を閲覧することもできます。

Qualis を拡張したい場合は、[プラグインを書く](plugins.html)と[貢献する](contributing.html)をご覧ください。

```text title="Terminal"
$ qualis analyze
Quality gate "Qualis default": FAILED
  ✗ issues (new code) = 3  fails when > 0
  ✓ failedFiles (overall) = 0  fails when > 0

Overall code
  Security        D  1 vulnerabilities
  Reliability     A  0 bugs
  Maintainability A  12 code smells, debt 2.1h (0.4%)
  Coverage        81.4%  lines 84.0%, branches 72.5%
  Duplications     1.2%  3 blocks, 41 lines

Report: .qualis/report.json
```

## 特長

```features
出典のあるルール | TypeScript、JavaScript、C#、Ruby 向けの {{rule-count}} 件のルール。CWE、OWASP、NIST、MDN、Microsoft Learn を出典とする Qualis のルールに加え、ESLint、typescript-eslint、Microsoft .NET のアナライザーを含みます。
人のためのメトリクス | すべての関数について、循環的複雑度と認知的複雑度、ネスト、Halstead、保守性指数を示し、最初に見るべき箇所を挙げます。
品質ゲート | 評価、カバレッジ、重複、テストに対する条件です。不合格のゲートはコード 1 で終了し、ビルドを止めます。
新しいコード | 基準ブランチ以降に追加・変更された行を別に測定するので、ゲートは変更そのものを判定します。
公開されたレポート | report.json は公開された JSON Schema に従うため、どのツールでも読み取れます。SARIF 出力はコードスキャンに利用できます。
あらゆる言語 | 言語はプラグインです。JavaScript モジュール、または stdio で JSON-RPC を話す任意の実行ファイルを使えます。
```

## 仕組み

1. **ファイルを見つける**。 git が追跡している（または `include` に一致する）ファイルを、その拡張子を扱うプラグインに割り当てます。
2. **解析する**。 各言語プラグインが、指摘、測定値、関数ごとのメトリクス、重複検出用のトークンを返します。ルールパック（ESLint、Roslyn）は、それぞれのアナライザーの指摘を追加します。
3. **まとめる**。 コアが重複を検出し、カバレッジとテストのレポートを取り込み、git から新しいコードの行を、さらに評価を計算します。
4. **判定する**。 品質ゲートが条件を評価し、レポートが JSON（と SARIF）で書き出されます。

## 原則

- **すべてのルールに出典がある**。 ルールは、公式ドキュメントがその問題を説明している場合にだけ存在します。ルールのページは出典を私たちの言葉で要約し、リンクを示します。[出典](sources.html)をご覧ください。
- **正直な数値**。 しきい値が標準ではなく慣例である場合（たとえば既定のカバレッジ目標）、ドキュメントにそう書かれており、値は設定できます。
- **公開された契約**。 レポート、設定、プラグインプロトコルは、Apache-2.0 ライセンスの JSON Schema です。
