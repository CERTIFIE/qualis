---
title: 脆弱な依存関係
description: ロックファイルにあるパッケージのバージョンを、OSV.dev、GitHub Advisory Database、NIST NVD と照合します。
source: ff7d0f92ee872f18
---
`qualis analyze` は、プロジェクトが固定しているパッケージのバージョンを読み取り、それぞれを 3 つの公開アドバイザリデータベースと照合します。見つかった脆弱性はすべて、そのバージョンを宣言しているロックファイル（またはプロジェクトファイル）の行に付く、種類が **脆弱性** の指摘になります。そのため、セキュリティ評価、品質ゲート、レポート、SARIF、Web UI に反映されます。UI の **依存関係** タブには、影響を受けるバージョンと修正済みのバージョンとともに一覧表示されます。

## 読み取る対象

| エコシステム | マニフェスト（正確なものから順に） |
| --- | --- |
| npm | `package-lock.json`、`npm-shrinkwrap.json`、`pnpm-lock.yaml`（v5 から v9）、`yarn.lock`（classic と Berry） |
| NuGet | `packages.lock.json`。`dotnet restore` のあとの `obj/project.assets.json`（推移的なパッケージを含む）。それ以外では、`Directory.Packages.props` とともに `*.csproj`/`*.fsproj`/`*.vbproj` の `PackageReference` のバージョン。`packages.config` |
| RubyGems | `Gemfile.lock` (または `gems.locked`) |

npm、pnpm、yarn のワークスペースのメンバーであるプロジェクトには、通常、独自のロックファイルがありません。その場合 Qualis は、ワークスペースのルート（`package.json` に `workspaces` があるか、`pnpm-workspace.yaml` があるフォルダー）まで親フォルダーをさかのぼってロックファイルを探します。git の作業ツリーより上に行くことはありません。そこから読み取るのは、このプロジェクトが使うパッケージだけです。すなわち、プロジェクト自身の依存関係、依存しているワークスペースのパッケージの依存関係、さらにそれらの推移的な依存関係です。指摘は、プロジェクトの `package.json` で、そのパッケージを持ち込んだ直接の依存関係の行に付きます。

リンク、ワークスペースのメンバー、`file:` と git の依存関係は、公開されたパッケージではないため飛ばします。それ以外が黙って飛ばされることはありません。ロックファイルのない `package.json`、`Gemfile.lock` のない `Gemfile`、NuGet のバージョン範囲（`[3.0,4.0)`）、読み取れないマニフェストは、診断に警告として出ます。

## 情報源

| 情報源 | 用途 |
| --- | --- |
| [OSV.dev](https://osv.dev/) | 各パッケージのバージョンの脆弱性を見つけます（GitHub、npm、NuGet などのデータベースを集約し、悪意のあるパッケージも示します）。 |
| [GitHub Advisory Database](https://github.com/advisories) | 各パッケージのバージョンについて、GitHub がレビューしたアドバイザリを、重大度、CVSS、最初の修正済みバージョンとともに見つけます。 |
| [NIST NVD](https://nvd.nist.gov/) | ほかの 2 つが見つけた各 CVE を確認し、CVSS スコアと CWE を示します。NVD は製品をパッケージ名ではなく CPE で索引しているため、パッケージ名で問い合わせると誤った一致が返ります。 |

複数の id（CVE、GHSA、OSV）を持つ同じ脆弱性は 1 つの項目にまとめられ、すべての id と、報告した情報源が示されます。重大度は情報源が示す中で最も高いもの、修正済みバージョンはいずれかの情報源が挙げる最初の修正済みバージョンの中で最も高いものになります。

指摘の重大度：critical → critical、high → major、medium → minor、low → info、不明 → major、悪意のあるパッケージ → blocker。`rules` でルール `dependencies:vulnerable-dependency` に設定した重大度は、すべてに適用されます。`"off"` にすると、指摘は出さずに一覧だけをレポートに残します。

## 情報源に接続できない場合

レポートには、何を確認したかが必ず示されます。各情報源の状態はレポートの `dependencies.sources` にあり（`ok`、`partial`、`failed`、`disabled`）、`ok` 以外はすべて診断の **警告** になります。警告は CLI の要約の横と「依存関係」タブにも表示されます。情報源が停止しているときは、キャッシュされた結果があればそれを使い、その日付を警告で示します。

## キャッシュ、オフラインでの利用、CI

結果は、ユーザーのキャッシュフォルダー（`$XDG_CACHE_HOME/qualis/advisories`、`~/.cache/qualis/advisories`、`%LOCALAPPDATA%\qualis\advisories`）に 24 時間保存されます。CI では、リクエストを減らすために、このフォルダーを実行間で保持してください（たとえば `actions/cache` を使います）。

- `--offline`（または `"offline": true`）はキャッシュだけを使います。キャッシュにないパッケージは、未確認として報告されます。
- `--no-dependencies`（または `"enabled": false`）は確認を飛ばします。
- プロキシの背後では、Node.js は `NODE_USE_ENV_PROXY=1` がある場合にだけ `HTTPS_PROXY` を使います（Node.js 22.21 以降）。

任意の認証情報。環境から読み取ります：

| 変数 | 効果 |
| --- | --- |
| `GITHUB_TOKEN`（または `GH_TOKEN`、`QUALIS_GITHUB_TOKEN`） | GitHub のレート制限が 1 時間あたり 60 回から 5,000 回になります。どのトークンでもよく、スコープは不要です。 |
| `NVD_API_KEY` | NVD のレート制限が 30 秒あたり 5 回から 50 回になります（[キーを申請](https://nvd.nist.gov/developers/request-an-api-key)）。キーがないと、CVE の多いプロジェクトでは初回に時間がかかります。 |

## テスト用データ、サンプル、ドキュメント

テスト、フィクスチャ、例、サンプル、ドキュメントのフォルダー（`**/test/**`、`**/tests/**`、`**/__tests__/**`、`**/fixtures/**`、`**/__fixtures__/**`、`**/testdata/**`、`**/example(s)/**`、`**/sample(s)/**`、`**/docs/**`）にあるロックファイルは、プロジェクトが配布するものではなく、テストや例がインストールするものを表します。確認の対象にはならず、メモに一覧が出ます。すべてのロックファイルを確認するには、`dependencies.skipPaths` に別の glob か `[]` を設定します。

依存関係を持つ `package.json` は、それを固定するロックファイルがない場合に報告されます。自身のロックファイルも、そのフォルダーをワークスペースのメンバーとして挙げる親のロックファイルもない場合です。

## 何も確認できなかった場合

どの情報源でも確認できなかったパッケージのバージョンは、`measures.overall.uncheckedDependencies` に数えられます。その場合、セキュリティ評価の対象はコードと確認済みのパッケージだけになり、要約にもそう示されます。合格するはずの品質ゲートの全体の条件 `securityRating` または `vulnerabilities` は不完全なデータとなり、`onNoData` に従います。既定では警告、`--strict` を付けた場合と CI では不合格です。[品質ゲート](quality-gate.html#no-data)をご覧ください。

## プライバシー

パッケージの名前とバージョンは OSV.dev と GitHub に、CVE の id は NVD に送信されます。ソースコードは送信されません。

非公開レジストリのパッケージは決して送信されません。ロックファイルの `resolved` URL が公開の npm レジストリではないもの（`registry.npmjs.org`、`registry.yarnpkg.com`）と、`.npmrc`（`@acme:registry=…`、`registry=…`）や `.yarnrc.yml`（`npmScopes`、`npmRegistryServer`）が別のレジストリに向けているものです。`rubygems.org` 以外の取得元の gem も同じです。メモに名前が示され、確認はされません。それでも送信するには `privatePackages` を `"check"` にします。ほかの非公開の名前は `exclude` に記載してください。

GitHub トークンは `api.github.com` にだけ送信されます。GitHub が拒否したトークン（HTTP 401）は、警告を出してその実行では使わず、匿名の API を使います。

## 設定

```json title="qualis.config.json"
{
  "dependencies": {
    "sources": ["osv", "github", "nvd"],
    "cacheHours": 24,
    "timeoutSeconds": 120,
    "exclude": ["@acme/*"],
    "ignore": [
      { "id": "CVE-2021-23337", "package": "lodash", "reason": "template() is never called", "until": "2027-03-31" }
    ]
  }
}
```

受け入れた脆弱性（`ignore`）は、受け入れ済みの印が付いてレポートに残り、指摘にはなりません。`until` を過ぎると、警告とともに再び報告されます。何にも一致しない `ignore` の項目は、削除できるように知らせます。
