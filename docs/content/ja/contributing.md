---
title: 貢献する
description: リポジトリをフォークし、ソースからビルドして、修正、ルール、プラグイン、ドキュメントのプルリクエストを作成しましょう。
source: 1c89c29b834b1feb
---
Qualis は Apache License 2.0 で提供される、自由なオープンソースソフトウェアです。バグの報告、ドキュメント、ルール、プラグインのどれも歓迎します。スタイルの規則とリリースの手順を含む完全なガイドは [CONTRIBUTING.md]({{repo-url}}/blob/main/CONTRIBUTING.md) です。

## 協力の方法

- [issues]({{repo-url}}/issues) で **バグを報告する、機能を提案する**。誤検出や検出漏れもバグです。ルールの id と短いコードを添えてください。
- **ドキュメントを改善する**：ページは `docs/content/` に Markdown で置かれています。
- 同梱プラグインの **バグを修正する、ルールを追加する**。
- **プラグインを書く**：ここでも、自分のリポジトリでもかまいません。[プラグインを書く](plugins.html)をご覧ください。

## ソースからビルドする

Node.js 20.19 以降、pnpm 10（`corepack enable` がリポジトリの求めるバージョンをインストールします）、git が必要です。.NET SDK 10 は任意で、Roslyn ルールパックに使います。

```bash
git clone {{repo-url}}.git qualis
cd qualis
pnpm install
pnpm build
pnpm test
```

チェックアウトを、どのフォルダーでも `qualis` コマンドとして使うには：

```bash
npm install --global ./packages/cli
```

npm がコマンドをチェックアウトにリンクするので、`git pull` と `pnpm build` の後は、再インストールなしで新しいコードが実行されます。グローバルにインストールしない場合は、チェックアウトのルートで `pnpm qualis analyze ~/projects/my-app` を実行します。`pnpm ui` は、チェックアウトから [Qualis UI](ui-install.html#from-the-source-code) を起動します。

## プルリクエストを作成する

**手順 1.** GitHub でリポジトリをフォークし、フォークをクローンします。

**手順 2.** `main` からブランチを作成します：`git switch -c fix-my-bug`。

**手順 3.** テストとドキュメントを含めて変更を加えます。どのルールでも、非準拠の例では指摘が出て、準拠の例では出てはいけません。このドキュメントに載っている例は、テストで実行されます。

**手順 4.** `pnpm typecheck`、`pnpm check`、`pnpm test:coverage` を実行します。

**手順 5.** ブランチを自分のフォークにプッシュし、[{{repo-url}}]({{repo-url}}) の `main` に対してプルリクエストを作成します。何をなぜ変更するのかを説明してください。パイプラインでは、同じ検査と、Qualis 自身のコードに対する Qualis の品質ゲートが、`--trust` の必要なルールを除いて実行されます。メンテナーがレビューしてマージします。

プルリクエストを作成すると、その貢献が Apache License 2.0 でライセンスされることに同意したことになります。

## フォーク

Qualis は自由にフォークでき、好きな名前を付けられます。再配布するフォークでは、Qualis のクレジットとプロジェクトへのリンクを含む LICENSE と NOTICE を保持しなければなりません。フォークで何かを修正したときは、こちらにもプルリクエストを送っていただけると、皆の役に立ちます。
