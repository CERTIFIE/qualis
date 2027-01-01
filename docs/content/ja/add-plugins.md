---
title: プラグインを追加する
description: qualis コマンドに同梱されているプラグインとそのオプション、ほかのプラグインのインストールと有効化の方法。
source: 4d27fc19302190fe
---
プラグインは、Qualis に言語を追加したり、言語にルールを追加したりします。CLI には 5 つが同梱され、インストール済みで既定で有効です。コードが TypeScript、JavaScript、C#、Ruby であれば、何もする必要はありません。

## 同梱プラグイン

| プラグイン | 種別 | 解析対象 |
|---|---|---|
| `@qualis/plugin-typescript` | 言語 | TypeScript と JavaScript（`.ts .tsx .mts .cts .js .jsx .mjs .cjs`）、型情報あり |
| `@qualis/plugin-csharp` | 言語 | C#（`.cs`）、tree-sitter を使用：.NET は不要 |
| `@qualis/plugin-ruby` | 言語 | Ruby（`.rb .rake .gemspec .ru`）と ERB テンプレート（`.erb`）、tree-sitter を使用：Ruby は不要。Ruby on Rails のルールは、プロジェクトが Rails を使う場所で実行されます |
| `@qualis/plugin-eslint` | ルールパック | TypeScript と JavaScript に ESLint と typescript-eslint の推奨ルールを追加します |
| `@qualis/plugin-roslyn` | ルールパック | C# に Microsoft .NET のコード分析ルール（CA）を追加します。.NET SDK 10 が必要です |

**言語** プラグインは、担当する拡張子のファイルを受け持ち、測定します。**ルールパック** は、既存のアナライザーのルールを言語プラグインのファイルに追加します。すべてのプラグインのルールは[ルール](rules/index.html)にあります。独自のプラグインを書くには、[プラグインを書く](plugins.html)とそのチュートリアルに従ってください。

## プラグインを追加する

**手順 1.** npm パッケージの場合は、プラグインをリポジトリにインストールします：

```bash
npm install --save-dev qualis-plugin-yaml   # example name of a plugin published on npm
```

プラグインは、任意の言語で書かれたディスク上のプログラムでもかまいません。その場合、npm でインストールするものはありません。

**手順 2.** `qualis.config.json` に記載します。`plugins` の一覧は既定の一覧を **置き換える** ため、引き続き使いたい同梱プラグインも記載してください：

```json title="qualis.config.json"
{
  "plugins": [
    "@qualis/plugin-typescript",
    "@qualis/plugin-eslint",
    "qualis-plugin-yaml",
    { "command": "python3", "args": ["tools/qualis_python.py"] }
  ]
}
```

各項目は、パッケージ名、オプション付きのパッケージ（`{ "module": "…", "options": { … } }`）、または別プログラムとして動くプラグインを起動するコマンド（`{ "command": "…", "args": [ … ], "options": { … } }`）です。パッケージ名は、同梱プラグインを含む CLI のインストール先から解決されます。パスで指定したモジュール、コマンド、リポジトリにだけインストールされたパッケージは、プロジェクトのコードです。これらはプロジェクトが信頼されている場合（`qualis analyze --trust`、`QUALIS_TRUST=1`、またはターミナルでの Qualis の質問に「はい」と答えた場合）にだけ読み込まれ、そのときはプロジェクトの `node_modules` が先に検索されます。[セキュリティモデル](security.html)をご覧ください。

**手順 3.** 結果を確認します：

```bash
qualis rules
```

設定されたプラグインのルールと、それぞれが有効かどうかが表示されます。その後、いつもどおり `qualis analyze` を実行します。

## プラグインのオプション

| プラグイン | オプション |
|---|---|
| `@qualis/plugin-typescript` | `tsconfig`：TypeScript の設定のパス（既定は `tsconfig.json`）。`typeCheck`：`false` にすると型を使うルールを無効にします。 |
| `@qualis/plugin-ruby` | `rails`: `true` または `false` で、すべてのファイルの Ruby on Rails ルールを有効または無効にします。既定では、ファイルのフォルダーかその上位にある `Gemfile`、`Gemfile.lock`、`gems.rb`、`gems.locked`、`*.gemspec` が `rails` または `railties` を挙げている場合と、プロジェクトにこれらのファイルが 1 つもない場合に実行されます。 |
| `@qualis/plugin-eslint` | `typeChecked`：typescript-eslint の型を使うルールを実行します（既定：プロジェクトのルートに `tsconfig.json` がある場合）。`dependencyCheck`：`false` にすると、不足している依存関係の検査をオフにします（下記参照）。 |
| `@qualis/plugin-roslyn` | `solution` または `projects`：読み込む対象（既定：ルートの `.slnx`/`.sln`、なければすべての `.csproj`）。`restore`：`false` にすると、一度も復元されていないプロジェクトに対する自動の `dotnet restore` を行いません（復元は 10 分で打ち切られます）。`timeoutMinutes`：解析全体にかけてよい時間（既定は 30）。対象は解析するフォルダーの中になければなりません。 |

```json title="qualis.config.json"
{
  "plugins": [
    { "module": "@qualis/plugin-typescript", "options": { "tsconfig": "tsconfig.app.json" } },
    "@qualis/plugin-csharp"
  ]
}
```

## 先に依存関係をインストールする

型を使うルールには、コードがインポートするパッケージの型が必要です。JavaScript や TypeScript のプロジェクトは、依存関係をインストール（`npm ci`、`pnpm install`）した **あとで** 解析してください。インストールしていないと、インポートした値はすべて `any` 型になり、`ts-no-unsafe-call` や `ts-no-unsafe-member-access` のようなルールが問題のないコードを何千件も指摘してしまいます。

ESLint プラグインは解析の前にこれを確認します。インポートされるパッケージや、コードに必要な型（Node.js のコードなら `@types/node`、`tsconfig.json` の `types`）が足りない場合は、それらの名前を挙げた警告を 1 つ出し、`any` 型の値を報告する型ベースのルール（`ts-no-unsafe-*`、`ts-no-redundant-type-constituents`、`ts-restrict-template-expressions` ほか数件）を飛ばします。ほかのルールは通常どおり動きます。依存関係をインストールして解析し直すと、それらのルールも戻ります。エイリアスをパッケージと取り違えることはありません。各ファイルは、それを含むもっとも近い `tsconfig.json` と、その `extends` および `references` に従って調べられます。

## ほかのツールの結果

すでに使っているリンターの結果（SARIF または ESLint の JSON）を取り込むのに、プラグインは不要です。[外部の指摘](external-issues.html)をご覧ください。独自のプラグインを書くには、[プラグインを書く](plugins.html)をご覧ください。
