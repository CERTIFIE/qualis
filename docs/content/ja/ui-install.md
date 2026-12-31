---
title: Qualis UI のインストール
description: Qualis UI を npm、コンテナーイメージ、リポジトリのチェックアウトから実行する方法と、読み取る設定について。
source: 1a6f1aa980b71ece
---
Qualis UI は、`qualis` コマンドの結果を表示する Web アプリケーションです。必須ではなく、CLI は UI がなくても動作します。起動したら、[リポジトリを接続](web-ui.html)してください。

## npm を使う

**Node.js 20.19** 以降が必要です。`qualis-ui` コマンドをインストールし、`qualis analyze` で解析したリポジトリで起動します：

```bash
npm install --global {{npm-scope}}/qualis-ui{{npm-tag}}
cd ~/projects/my-app
qualis-ui start
```

http://127.0.0.1:3000 （または次の空きポート）で、フォルダーのプロジェクトを表示します。`.qualis/` を含む場合はそのフォルダー自体、その下にあるプロジェクト、そしてソリューションとして解析されたフォルダー（`.qualis/solution.json` が自身のレポートより新しいもの）については[ソリューション](web-ui.html#solutions)です。アクセスのたびに `.qualis` フォルダーを読み、何も書き込みません。Ctrl+C で停止します。CLI がインストールされていれば、`qualis ui` でも同じコマンドを実行できます。

プロジェクトにインストールした場合（`npm install --save-dev {{npm-scope}}/qualis-ui` のあと、プロジェクト内の任意のフォルダーで `npx qualis-ui start`）はそのプロジェクトを、グローバルにインストールした場合（`npm install --global`、またはインストールせずに `npx {{npm-scope}}/qualis-ui start`）は現在のフォルダーを表示します。

| オプション | 意味 |
|---|---|
| `[dir...]` | プロジェクトを表示するフォルダー（既定：インストールされているプロジェクト、なければ現在のフォルダー）。 |
| `-p, --port <n>` | ポート（既定：3000、または次の空きポート）。 |
| `--host <address>` | 待ち受けるアドレス（既定は `127.0.0.1`：このコンピューターのみ）。`0.0.0.0` にするとほかのコンピューターから接続でき、これらのプロジェクトとそのコードが見えるようになります。 |
| `--browse-root <dir>` | このフォルダーの下にあるすべてのプロジェクトも表示します。 |
| `--open` | ブラウザーを開きます。 |

更新するには、同じ `npm install` をもう一度実行します。

## Docker を使う

リリースごとに、Qualis UI はコンテナーイメージ `{{ui-image}}` として公開されます（タグは正式リリースが `latest`、ベータ版が `beta`、または正確なバージョン `{{version}}`）。リポジトリを含むフォルダーを `/workspace` にマウントすると、その下にある解析済みのプロジェクトがすべて表示されます。

```bash
docker run -d --name qualis-ui -p 127.0.0.1:3000:3000 \
  -v ~/projects:/workspace:ro \
  {{ui-image}}:latest
```

http://localhost:3000 を開きます。UI は何も書き込まないので、`/workspace` は読み取り専用で十分です。コンテナーは root 以外のユーザーで動き、`/api/health` でヘルスチェックに応答します。

UI にログインはありません。アクセスできる人は誰でも、マウントしたフォルダーのコードとレポートを見られます。`-p 127.0.0.1:3000:3000` なら、このコンピューターだけに公開されます。コンテナーの中では、Docker に必要なため、すべてのインターフェイスで待ち受けます。ネットワークへの公開（`-p 3000:3000`）は信頼できるネットワークに限り、利用者が入力するホスト名を `QUALIS_ALLOWED_HOSTS` に追加してください。

更新するには、新しいイメージを取得してコンテナーを起動し直します。UI は独自の状態を保持しません。

```bash
docker pull {{ui-image}}:latest
docker rm -f qualis-ui
# then the same docker run as above
```

## ソースコードから

[リポジトリのチェックアウト](contributing.html#build-from-source)から：

```bash
pnpm install
pnpm ui
```

http://127.0.0.1:3000 （このコンピューターのみ。`QUALIS_HOST=0.0.0.0` でネットワークに公開）で、チェックアウト自体、または指定したフォルダー（`pnpm ui ~/projects`）のプロジェクトを表示します。`pnpm ui:dev` は、代わりに Next.js の開発サーバーを起動します。

イメージを自分でビルドするには、リポジトリのルートで次を実行します（イメージはドキュメントのページをコピーするので、先にビルドしてください）：

```bash
pnpm docs:build
docker build -f packages/ui/Dockerfile -t qualis-ui .
```

## 設定

| 変数 | 既定値 | 意味 |
|---|---|---|
| `QUALIS_FOLDERS` | `qualis-ui start` と `pnpm ui` のフォルダー | プロジェクトを表示するフォルダー。`PATH` と同じ方法で区切ります。 |
| `QUALIS_BROWSE_ROOT` | なし（`qualis-ui start` を使う `--browse-root`）、Docker では `/workspace` | すべてのプロジェクトを表示するフォルダー。シンボリックリンクでその外に出ることはできません。 |
| `QUALIS_SCAN_INTERVAL_MS` | `2000` | プロジェクトのフォルダーを読む最短の間隔。 |
| `QUALIS_DOCS_DIR` | Docker では `/app/docs`、`pnpm ui` ではリポジトリの `docs/site/data` | **ドキュメント** に表示されるドキュメントのページ。 |
| `PORT` | `3000` | HTTP ポート（`qualis-ui start` では `--port`）。 |
| `QUALIS_HOST` | `pnpm ui` では `127.0.0.1` | `pnpm ui` が待ち受けるアドレス（`qualis-ui start` では `--host`）。 |
| `QUALIS_ALLOWED_HOSTS` | なし | `localhost` と IP アドレス以外に UI が応答するホスト名。コンマで区切ります（`*`：すべて）。リバースプロキシの背後など、独自の名前で UI にアクセスする場合に設定します。[セキュリティモデル](security.html#the-web-ui)をご覧ください。 |

次へ：[Qualis UI を使う](web-ui.html)。
