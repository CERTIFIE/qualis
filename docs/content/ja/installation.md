---
title: CLI のインストール
description: qualis コマンドを npm から、グローバルに、またはプロジェクトの開発依存関係としてインストールします。
source: 8a214903d49db179
---
## 要件

- **Node.js 20.19** 以降。
- **git**：無視されたファイルを飛ばし、新しいコードを検出するために使います。
- **.NET SDK 10**（任意）：C# 用の Microsoft アナライザーである [Roslyn ルールパック](rules/roslyn.html)を有効にします。なくても C# は解析されます（.NET は不要です）。

## 自分のコンピューターにインストールする

npm から `qualis` コマンドをインストールします：

```bash
npm install --global {{npm-scope}}/qualis{{npm-tag}}
qualis --version
```

パッケージは `{{npm-scope}}/qualis`、コマンドは `qualis` です。`.npmrc` もトークンも不要です。パッケージは [npmjs](https://www.npmjs.com/package/{{npm-scope}}/qualis) で公開されています。更新するには同じコマンドをもう一度実行し、削除するには `npm uninstall --global {{npm-scope}}/qualis` を実行します。

## またはプロジェクトに追加する

すべての開発者と CI で同じバージョンを使うには、Qualis を開発依存関係として追加します（正式リリースには `latest` タグ、ベータ版には `beta` タグが付いています）：

```bash tab=npm
npm install --save-dev {{npm-scope}}/qualis{{npm-tag}}
npx qualis analyze
```

```bash tab=pnpm
pnpm add --save-dev {{npm-scope}}/qualis{{npm-tag}}
pnpm qualis analyze
```

## レジストリを使わない場合：リリースのダウンロード

コンピューターから npmjs に接続できない場合は、[GitHub]({{release-url}}) からリリースのアーカイブをダウンロードします。`qualis` コマンドとそのすべての依存関係が含まれています。このドキュメントは Qualis {{version}} について説明しています：

{{downloads}}

展開してグローバルにインストールします：

```bash
tar -xzf qualis-{{version}}.tar.gz
npm install --global ./qualis-{{version}}
qualis --version
```

Windows では `.zip` を展開し、展開したフォルダーに対して同じ `npm install --global` を実行します。

## GitHub Packages から

同じパッケージは [GitHub Packages]({{repo-url}}/packages) にも `{{npm-scope}}/qualis`、`{{npm-scope}}/qualis-core`、… として置かれています。GitHub Packages は公開パッケージにもトークンを求めます。`read:packages` スコープを持つ personal access token (classic) を作成し、`{{npm-scope}}` パッケージの場所をプロジェクトの `.npmrc`（または `~/.npmrc`）で npm に伝えます：

```ini title=".npmrc"
{{npm-scope}}:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${GITHUB_TOKEN}
```

スコープの行により、npm はすべての `{{npm-scope}}` パッケージを GitHub Packages から取得します。上のインストールコマンドはそのままです。GitHub Actions では、ワークフロー自身の `GITHUB_TOKEN` と `permissions: packages: read` で十分です。

## インストールを確認する

```bash
qualis --version
qualis rules
```

`qualis rules` は、設定されたプラグインのルールと、それぞれが有効かどうかを一覧表示します。Roslyn のルールがない場合は、C# プロジェクトで `qualis analyze --verbose` を実行すると、ルールパックが飛ばされた理由がログに出ます。

次へ：[リポジトリを解析する](usage.html)。ソースコードのチェックアウトから Qualis を実行するには、[貢献する](contributing.html#build-from-source)をご覧ください。

## パッケージ

CLI は以下のすべてのパッケージに依存しているため、CLI をインストールするとそれらもインストールされます。ソースコードでは `@qualis/*` という名前ですが、npmjs と GitHub Packages では `{{npm-scope}}` スコープで公開されています。相互の依存関係は npm のエイリアスなので、コードは引き続き `@qualis/*` をインポートします。

| パッケージ | 公開名 | 用途 |
|---|---|---|
| [`qualis`]({{tree-url}}/packages/cli) | `{{npm-scope}}/qualis`（npmjs では `qualis` としても） | コマンドラインインターフェイス。同梱プラグインに依存します。 |
| [`@qualis/core`]({{tree-url}}/packages/core) | `{{npm-scope}}/qualis-core` | 解析エンジン。ライブラリとしても使えます（`Analyzer.analyze()`、`ReportWriter.write()`）。 |
| [`@qualis/schema`]({{tree-url}}/packages/schema) | `{{npm-scope}}/qualis-schema` | レポート、設定、プラグインプロトコルの JSON Schema と TypeScript の型。 |
| [`@qualis/plugin-api`]({{tree-url}}/packages/plugin-api) | `{{npm-scope}}/qualis-plugin-api` | [プラグインを書く](plugins.html)ための契約と補助関数。 |
| [`@qualis/plugin-typescript`]({{tree-url}}/plugins/typescript) | `{{npm-scope}}/qualis-plugin-typescript` | TypeScript と JavaScript のプラグイン。 |
| [`@qualis/plugin-csharp`]({{tree-url}}/plugins/csharp) | `{{npm-scope}}/qualis-plugin-csharp` | C# のプラグイン（tree-sitter、.NET は不要）。 |
| [`@qualis/plugin-ruby`]({{tree-url}}/plugins/ruby) | `{{npm-scope}}/qualis-plugin-ruby` | Ruby、ERB、Ruby on Rails のプラグイン（tree-sitter、Ruby は不要）。 |
| [`@qualis/plugin-eslint`]({{tree-url}}/plugins/eslint) | `{{npm-scope}}/qualis-plugin-eslint` | ルールパック：ESLint と typescript-eslint の推奨ルール。 |
| [`@qualis/plugin-roslyn`]({{tree-url}}/plugins/roslyn) | `{{npm-scope}}/qualis-plugin-roslyn` | ルールパック：Microsoft .NET のコード分析ルール（CA）。.NET の補助プログラムが実行します。 |
| [`@qualis/plugin-rubocop`]({{tree-url}}/plugins/rubocop) | `{{npm-scope}}/qualis-plugin-rubocop` | ルールパック：RuboCop のチェック。インストール済みの RuboCop が実行します。 |
| [`@qualis/plugin-brakeman`]({{tree-url}}/plugins/brakeman) | `{{npm-scope}}/qualis-plugin-brakeman` | ルールパック：Ruby on Rails 向けの Brakeman のセキュリティチェック。インストール済みの Brakeman が実行します。既定では無効です。 |
| [`@qualis/ui`]({{tree-url}}/packages/ui) | `{{npm-scope}}/qualis-ui`, `{{ui-image}}` | [Qualis UI](ui-install.html)。`qualis-ui` コマンドとして、またコンテナーイメージとして提供されます。CLI の依存関係ではないため、別途インストールします。 |
