---
title: チュートリアル：TypeScript プラグイン
description: Qualis の言語プラグインを TypeScript で作成し、テスト、検査、公開するまでを、空のフォルダーから、動作するプラグインの完全なコードとともに説明します。
source: cee43cbb412e8051
---
このチュートリアルでは、Java の `.properties` ファイル用の言語プラグインを、2 つのルールとともに作ります。2 回定義されたキーと、空白で終わる値です。最後には、動作するプラグイン、そのテスト、公開できるパッケージが手に入ります。このページに示すファイルはすべて Qualis のテストが実行しているコードなので、書かれているとおりに動きます。

必要なのは、このチュートリアルのように TypeScript のソースを直接実行できる Node.js 22.18 以降と npm です。手順 6 で公開するパッケージは JavaScript で、Qualis と同じく Node.js 20.19 で動きます。完全な契約は[言語プラグインガイド](language-plugins.html)にあり、このページでは最初のプラグインに必要な部分だけを示します。

## 1. パッケージを作成する

```bash
mkdir qualis-plugin-properties && cd qualis-plugin-properties
npm init -y
npm install @qualis/plugin-api@npm:{{npm-scope}}/qualis-plugin-api
npm install --save-dev vitest
```

API はソースコードでの名前 `@qualis/plugin-api` でインストールされるため、以下のインポートは変更せずに動きます。これは開発用ではなく通常の依存関係です。プラグインが実行時に使うからです。契約の型と、いくつかの補助機能を提供します：`definePlugin`、`LineIndex`（行と列の位置）、`Suppressions`（`qualis-ignore-*` コメント）。

{{include:examples/properties-plugin/package.json}}

`npm init` が作成した `package.json` を、次のようになるまで編集します：`"type": "module"` を指定し、`main` の代わりに `exports` を使います。`exports` は TypeScript のソースを指し、Node.js がそのまま実行します。公開する場合は[手順 6](#6-publish-it)を参照してください。

## 2. プラグインとルールを記述する

プラグインは、**マニフェスト**（id、名前、バージョン、担当する言語、ルール）と、ホストが呼び出す関数からなります。マニフェストは、次のファイルの最後で `definePlugin` に渡しているオブジェクトです。

各ルールは、何をなぜ報告するかを宣言します。特に重要なフィールドは 3 つです。

- `references`：問題の公式な出典を 1 つ以上。ここでは、ファイルの読み取り方を説明している `java.util.Properties.load` のドキュメントです。出典のないルールはスキーマが拒否します（[ルールには出典が必要](plugins.html#rules-need-sources)）。
- `rationale`：出典からの写しではなく、自分の言葉で説明した問題。
- `noncompliantExample` と `compliantExample`：ルールが指摘を出すコード片と、出さないコード片。手順 4 のテストと `qualis plugin check` が実行します。

ルール id はプラグイン id で始まります（`properties:duplicate-key`）。種類（`bug`、`vulnerability`、`security-hotspot`、`code-smell`）によって、指摘がどの評価を下げるかが決まります（[評価](ratings.html)）。

## 3. ファイルを解析する

ホストはファイルごとに 1 回 `analyzeFile` を呼び出し、ファイル、その内容、有効なルールを渡します。戻り値は **ファイル解析** です。

- `issues`：問題ごとに 1 つ。ルール id、メッセージ、範囲を含みます。位置は 1 から始まる行と列で、列は UTF-16 コード単位で数えます。終了列は範囲に含まれません（[位置](language-plugins.html#positions)）。リクエストに挙げられたルールだけを報告します。
- `measures`：行数、コード行数、コメント行数、関数、クラス、文、2 種類の複雑度。定義は[メトリクス](metrics.html)のとおりです。コメント行は文字か数字を含む場合だけ数えるため、`# ----` は数えません。`.properties` ファイルには関数がないため、ほとんどが 0 です（[コードのない言語](language-plugins.html#languages-without-code)）。
- `codeLines`：コードのある行。Qualis が[新しいコード](new-code.html)を行単位で測定するために使います。
- `executableLines`：`[]`。ファイルでは何も実行されないためです。このフィールドがないと、カバレッジレポートのあるプロジェクトでは、その行が未カバーとして数えられます。

抑制コメントは手間なく使えます。`Suppressions.parse` は、渡されたコメント（それぞれ行と、`#` を含むテキストを持つ）から `qualis-ignore-line`、`qualis-ignore-next-line`、`qualis-ignore-file` のディレクティブを読み取り、`isSuppressed` は指摘が抑制されているかどうかを返します。

プラグインは 1 つのファイルです。分割する場合は、ほかのファイルを `.ts` 拡張子付きでインポートします（`import { RULES } from "./rules.ts"`）。Node.js はそのまま実行し、手順 6 の `tsconfig.json` がインポートを `.js` に書き換えます。

{{include:examples/properties-plugin/src/index.ts}}

## 4. テストする

各ルールを、それ自身の例と、間違えやすいケース（位置、継続行、抑制）でテストします。`analyzeProperties` は普通の関数なので、テストから直接呼び出せます。

{{include:examples/properties-plugin/test/plugin.test.ts}}

```bash
npx vitest run
```

## 5. プロジェクトで試す

解析するプロジェクトの `qualis.config.json` で、プラグインをパスで指定します。パスは `./` か `../`（プロジェクトのルートから）で始まるか、絶対パスです。それ以外の名前はパッケージ名とみなされます。

```json title="qualis.config.json"
{
  "plugins": [{ "module": "../qualis-plugin-properties/src/index.ts" }]
}
```

```bash
qualis rules            # the two rules of the plugin are listed
qualis analyze --trust  # a plugin named by path is code of the project: Qualis asks before it runs it
```

次に、Qualis にプラグインを契約に照らして検査させます。各ルールの例を実行し、すべての結果を確認します。`plugin check` はパスまたはパッケージ名を受け取り、確認せずにプラグインを実行します。自分のコードを指定しているからです。

```bash
qualis plugin check ../qualis-plugin-properties/src/index.ts
```

## 6. 公開する

npm パッケージが配布するのは JavaScript です。ソースを `tsc` でコンパイルし、`exports` がその結果を指すようにします。

```json title="tsconfig.json"
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "outDir": "dist",
    "declaration": true,
    "strict": true,
    "rewriteRelativeImportExtensions": true
  },
  "include": ["src"]
}
```

`package.json` で `"exports": "./dist/index.js"` を設定し、`"files": ["dist"]` と `"build": "tsc"` スクリプトを追加してから、`npm publish` を実行します。ユーザーはパッケージをインストールし、`plugins` にパッケージ名で指定します（[プラグインを追加する](add-plugins.html)）。CLI と並べてインストールされたプラグインに信頼は必要ありません。

次は、別の言語で書くプラグインの同じ手順です：[チュートリアル：任意の言語のプラグイン](process-plugin-tutorial.html)。
