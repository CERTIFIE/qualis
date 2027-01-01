---
title: シークレットと個人データ
description: git が無視しないファイルから、鍵、パスワード、実在の人のデータを見つけます。
source: c99c15606a5283aa
---
`qualis analyze` は、リポジトリからシークレット（API キー、秘密鍵、パスワード、証明書）と個人データ（税務番号、銀行口座、名前、住所、メール）を探します。どちらもバージョン管理に置くべきではありません。リポジトリのコピーを持つ人は誰でもそれらを手にし、ファイルがなくなった後も git の履歴に残ります。

## 読み取るファイル

言語を問わず、git が無視しないすべてのファイルです。`.gitignore` に書かれていても git が追跡しているファイルと、次の `git add` で取り込まれる新しいファイルを含みます。`build`、`dist` など、コードの解析から外れるフォルダーのファイルも、リポジトリにあれば読み取ります。

[設定](configuration.html#files)の `exclude` パターンに従います。2 MB を超えるファイルは読み取らず、警告で一覧にします。git の作業ツリーの外では何も探さず、レポートの診断にそのことを記します。

## 見つかるもの

既定で有効な 10 個のルール：

| ルール | 見つけるもの | 種類 |
| --- | --- | --- |
| [`sensitive-data:private-key`](rules/sensitive-data/private-key.html) | PEM、OpenSSH、PGP、PuTTY の秘密鍵 | 脆弱性、ブロッカー |
| [`sensitive-data:api-token`](rules/sensitive-data/api-token.html) | 既知のサービスのキーとトークン | 脆弱性、重大 |
| [`sensitive-data:written-credential`](rules/sensitive-data/written-credential.html) | 設定ファイル、接続文字列、アドレスのパスワード | 脆弱性、重大 |
| [`sensitive-data:secret-file`](rules/sensitive-data/secret-file.html) | `.env`、キーストア、Terraform の状態などのファイル | Security hotspot、重大 |
| [`sensitive-data:certificate`](rules/sensitive-data/certificate.html) | X.509 証明書 | Security hotspot、軽微 |
| [`sensitive-data:personal-identifier`](rules/sensitive-data/personal-identifier.html) | 税務番号、IBAN、支払いカード（検査数字を検証） | Security hotspot、重大 |
| [`sensitive-data:personal-record`](rules/sensitive-data/personal-record.html) | レコード、表、SQL の中の名前と住所 | Security hotspot、主要 |
| [`sensitive-data:contact-data`](rules/sensitive-data/contact-data.html) | 人のメールと電話番号 | Security hotspot、軽微 |
| [`sensitive-data:secret-in-history`](rules/sensitive-data/secret-in-history.html) | 現在のファイルにはない、古いコミットのシークレット | Security hotspot、重大 |
| [`sensitive-data:personal-data-in-history`](rules/sensitive-data/personal-data-in-history.html) | 個人データについての同じ内容 | Security hotspot、主要 |

ここでの脆弱性は重大以上なので、既定の [quality gate](quality-gate.html) は不合格になります。実際のデータか架空のデータかは人にしか判断できないため、hotspot は確認が必要です。新しいコードにある場合は gate が不合格になります。個人データは、値の数とともにファイルごとに 1 件の問題になります。

## git の履歴

ファイルからシークレットを取り除いても、それを含んでいたコミットには残ります。2 つのルールが、現在のコミットまでのファイルの古い版を読み取り、今のファイルにはもうないものを報告します。シークレットはそれぞれ 1 回、個人データは含んでいたファイルごとに 1 件の問題です。問題にはコミットと行が示されます。

過去のシークレットは脆弱性ではなく hotspot です。無効化したかどうかは、あなたにしかわからないからです。[新しいコードの基準](new-code.html)より後にコミットされた場合だけ新しいコードとなり、既定の gate が不合格になります。無効化した後は、ルールの `exclude` で受け入れてください。

```json title="qualis.config.json"
{
  "rules": {
    "sensitive-data:secret-in-history": { "exclude": ["deploy/old.yml"] }
  }
}
```

何を探すかはファイルのルールが決めます。オフのルールや、パスを除外しているルールは、履歴にも適用されません。証明書は履歴では探しません。`qualis-ignore` コメントは、それを含む版のファイルで有効です。

## 値はレポートに入りません

問題は、何がどこで見つかったかを示し、値は決して示しません。`--include-sources` を使うと、見つかった値はレポートのソースの中で `*` に置き換えられます。検査は手元のコンピューターで実行され、何も送信しません。

## シークレットが見つかったら

1. 発行元のサービスで**失効させ**、新しいものを作ります。ファイルから消すだけでは不十分です。git の履歴に残ります。
2. 新しいものはリポジトリの外に置きます：環境変数、パイプラインのシークレット、シークレットストア。
3. ファイルを `.gitignore` に追加し、`git rm --cached <file>` で追跡をやめます。
4. リポジトリを共有していた場合は、履歴の書き換えを検討してください。個人データを消去するには、それが唯一の方法であることが多いです。

## 結果を受け入れる

これらのルールは、ほかのルールと同じ[設定](configuration.html#rules)を受け付けます。テストコードではキーとトークンを探しますが、`scope` で指定しない限り、パスワードと個人データは探しません：

```json title="qualis.config.json"
{
  "rules": {
    "sensitive-data:contact-data": "off",
    "sensitive-data:personal-record": { "scope": "all" },
    "sensitive-data:private-key": { "exclude": ["test/certs/**"] }
  }
}
```

コメントを書けるファイルでは、`qualis-ignore-next-line` コメントで[問題を抑制](configuration.html#suppressing-an-issue)できます。

## 制限

- git の履歴のうち読み取るのは現在のコミットより前のコミットだけで、ほかのブランチは読み取りません。古い版は新しいものから最大 256 MB までです。shallow clone には履歴の一部しかないので、パイプラインでは[すべて取得](new-code.html#ci-checkouts)してください。読み取らなかったものがあるときは警告で知らせます。
- 自由文の中の名前は認識しません。それが何かを示す項目、列、要素の中のものだけを認識します。
- それとわかる名前のないパスワードや、1 つの単語だけのパスワードは見逃すことがあります。
- [ソリューション](several-projects.html)では、どのプロジェクトにも属さないファイル（ルートの `.env`）はどのレポートにも入りません。コマンドは結果ごとにセキュリティ警告を表示しますが、quality gate は変わりません。
