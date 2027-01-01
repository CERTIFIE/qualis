---
title: 机密信息和个人数据
description: 在 git 未忽略的文件中查找密钥、密码和真实人员的数据。
source: c99c15606a5283aa
---
`qualis analyze` 在仓库中查找机密（API 密钥、私钥、密码、证书）和个人数据（税号、银行账户、姓名、地址、电子邮件）。两者都不应进入版本控制：拥有仓库副本的人也就拥有了它们，而且文件删除后 git 历史仍会保留它们。

## 读取哪些文件

git 未忽略的所有文件，不论其语言：git 跟踪的文件（即使 `.gitignore` 列出了它们），以及下一次 `git add` 会加入的新文件。`build`、`dist` 和其他不参与代码分析的文件夹中的文件，只要在仓库中，也会被读取。

遵守[配置](configuration.html#files)中的 `exclude` 模式。大于 2 MB 的文件不会被读取，并由一条警告列出。在 git 工作树之外不会进行查找，报告的诊断信息会说明这一点。

## 能找到什么

十条规则，默认启用：

| 规则 | 查找内容 | 类型 |
| --- | --- | --- |
| [`sensitive-data:private-key`](rules/sensitive-data/private-key.html) | PEM、OpenSSH、PGP 和 PuTTY 私钥 | 漏洞，阻断 |
| [`sensitive-data:api-token`](rules/sensitive-data/api-token.html) | 已知服务的密钥和令牌 | 漏洞，严重 |
| [`sensitive-data:written-credential`](rules/sensitive-data/written-credential.html) | 配置文件、连接字符串和地址中的密码 | 漏洞，严重 |
| [`sensitive-data:secret-file`](rules/sensitive-data/secret-file.html) | `.env`、密钥库、Terraform 状态及类似文件 | Security hotspot，严重 |
| [`sensitive-data:certificate`](rules/sensitive-data/certificate.html) | X.509 证书 | Security hotspot，次要 |
| [`sensitive-data:personal-identifier`](rules/sensitive-data/personal-identifier.html) | 税号、IBAN、支付卡，并验证其校验位 | Security hotspot，严重 |
| [`sensitive-data:personal-record`](rules/sensitive-data/personal-record.html) | 记录、表格和 SQL 中的姓名和邮政地址 | Security hotspot，主要 |
| [`sensitive-data:contact-data`](rules/sensitive-data/contact-data.html) | 人员的电子邮件和电话号码 | Security hotspot，次要 |
| [`sensitive-data:secret-in-history`](rules/sensitive-data/secret-in-history.html) | 旧提交中存在、而文件中已不存在的机密 | Security hotspot，严重 |
| [`sensitive-data:personal-data-in-history`](rules/sensitive-data/personal-data-in-history.html) | 个人数据同理 | Security hotspot，主要 |

这里的漏洞为严重或更高级别，因此会使默认的 [quality gate](quality-gate.html) 失败。hotspot 需要审查，因为只有人才能分辨真实数据和虚构数据：当它位于新代码中时会使 gate 失败。个人数据每个文件产生一个问题，并附上值的数量。

## git 历史

从文件中删除机密后，它仍留在曾包含它的提交中。有两条规则会读取截至当前提交的文件旧版本，并报告如今的文件中已不存在的内容：每个机密只报告一次，每个曾包含个人数据的文件产生一个问题。问题会指明提交和行号。

过去的机密是 hotspot 而不是漏洞，因为只有您知道它是否已被吊销。只有当它的提交晚于[新代码参考点](new-code.html)时，它才算新代码并使默认 gate 失败。吊销之后，用该规则的 `exclude` 接受它：

```json title="qualis.config.json"
{
  "rules": {
    "sensitive-data:secret-in-history": { "exclude": ["deploy/old.yml"] }
  }
}
```

查找什么由针对文件的规则决定：已关闭的规则，或排除了某个路径的规则，同样不适用于历史。历史中不查找证书。`qualis-ignore` 注释在包含它的文件版本中有效。

## 值不会进入报告

问题只说明发现了什么以及在哪里，绝不显示值。使用 `--include-sources` 时，找到的值在报告的源代码中会被替换为 `*`。检查在您的计算机上运行，不发送任何内容。

## 发现机密时

1. 在签发它的服务中**吊销它**，并创建新的。仅从文件中删除是不够的：它仍留在 git 历史中。
2. 把新的机密保存在仓库之外：环境变量、流水线的机密、机密存储。
3. 将文件加入 `.gitignore`，并用 `git rm --cached <file>` 停止跟踪。
4. 如果仓库曾被共享，请考虑重写其历史。对于个人数据，这往往是删除它们的唯一方法。

## 接受一个结果

这些规则接受与其他规则相同的[设置](configuration.html#rules)。在测试代码中会查找密钥和令牌，但不查找密码和个人数据，除非 `scope` 另有指定：

```json title="qualis.config.json"
{
  "rules": {
    "sensitive-data:contact-data": "off",
    "sensitive-data:personal-record": { "scope": "all" },
    "sensitive-data:private-key": { "exclude": ["test/certs/**"] }
  }
}
```

在支持注释的文件中，`qualis-ignore-next-line` 注释可以[抑制问题](configuration.html#suppressing-an-issue)。

## 限制

- 对于 git 历史，只读取当前提交之前的提交，不读取其他分支，并且从最新版本开始最多读取 256 MB 的旧版本。浅克隆只包含部分历史：在流水线中请[获取完整历史](new-code.html#ci-checkouts)。有内容未被读取时会给出警告。
- 自由文本中的姓名无法识别，只能识别在表明其含义的字段、列或元素中的姓名。
- 没有明显名称的密码，或仅由一个单词组成的密码，可能会被漏掉。
- 在[解决方案](several-projects.html)中，不属于任何项目的文件（根目录中的 `.env`）不在任何报告中：命令会为每个结果打印一条安全警告，它不会改变 quality gate。
