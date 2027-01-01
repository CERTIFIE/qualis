---
title: 環境変数
description: デプロイの前に、コードが読み取る環境変数と、新しいコードが追加した環境変数を一覧にします。
source: f4ba1478b837d8ff
---
コードが読み取る変数の値が新しい環境にないと、デプロイが失敗することがあります。`qualis analyze` はそれらをすべて一覧にするので、デプロイの前に確認できます。

```text title="Terminal"
Environment variables  3 read by the code, 1 added by the new code
  Make sure that they all have a value in the environment you deploy to.
  No default in the code
        DATABASE_URL  src/db.ts:3 (+1)
    new MAIL_API_KEY  src/mail.ts:8
  With a default in the code
        PORT          src/main.ts:2
```

Web UI の **環境変数** タブは、同じ一覧を各箇所へのリンク付きで表示します。**名前をコピー** は、`.env` ファイル用の `NAME=` の行としてコピーします。スクリプトでは `qualis result --json` から取得できます。この一覧は品質ゲートにも終了コードにも影響しません。

## 一覧の内容

- **No default in the code**（既定値なし）：値がないときに何を使うかを示さずに変数を読み取る箇所が、少なくとも 1 つあります。空の文字列（`?? ""`）やエラーは既定値とみなしません。
- **With a default in the code**（既定値あり）：`process.env.PORT ?? "3000"` のように、すべての箇所に既定値があります。デプロイ先の環境に適しているか確認してください。
- **new**（新規）：[新しいコード](new-code.html)が追加した変数です。新しいコードが移動しただけの変数や、読み取る箇所が増えただけの変数は新規ではありません。

[ソリューション](several-projects.html)では、サマリーは全プロジェクトの変数をまとめて示し、各プロジェクトのレポートにはそのプロジェクトの変数が入ります。

## 検索する場所

対象は[設定](configuration.html#files)（`include`、`exclude`）のファイルで、テストコードは除きます。言語のプラグインは不要です。

| 言語またはファイル | 認識するもの |
| --- | --- |
| JavaScript, TypeScript, Vue, Svelte, Astro | `process.env.NAME`, `process.env["NAME"]`, `const { NAME } = process.env`, `import.meta.env.NAME`, `Bun.env.NAME`, `Deno.env.get("NAME")` |
| C# | `Environment.GetEnvironmentVariable("NAME")` |
| Python | `os.environ["NAME"]`, `os.environ.get("NAME")`, `os.getenv("NAME")` |
| Java, Kotlin, Scala, Groovy | `System.getenv("NAME")` |
| Go | `os.Getenv("NAME")`, `os.LookupEnv("NAME")` |
| Ruby | `ENV["NAME"]`, `ENV.fetch("NAME")` |
| PHP | `getenv("NAME")`, `env("NAME")`, `$_ENV["NAME"]` |
| Rust | `env::var("NAME")` |
| `.env.example`, `.env.sample`, `.env.template`, `.env.dist` | `NAME=` の行（名前のみ） |
| `compose.yml`, `docker-compose.yml` | `$NAME`、`${NAME}`、`${NAME:-default}` |

## 名前だけで、値は含まない

レポートに入るのは、各変数の名前とそれを読み取る箇所です。既定値や `.env.example` の値も含め、値は決して入りません。Qualis がお使いのコンピューターの変数を見ることもありません。`.env` ファイルは読み取りません。

## 制限

- コードが計算する名前や、ライブラリに渡される環境全体（`schema.parse(process.env)`）は一覧にできません。そうした箇所は別に表示されるので、手作業で確認してください。変数を `.env.example` に書いておけば、そこで見つかります。
- .NET の `appsettings.json` のキーのように、フレームワークが自動で変数に対応付ける設定は一覧に入りません。
- 依存関係が読み取る変数は一覧に入りません。
- `PATH`、`HOME`、`CI` など、システム、ターミナル、パイプラインが与える変数は除かれます。
