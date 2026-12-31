---
title: CI 集成
description: 在流水线中运行分析，在质量门禁未通过时停止构建，并发布 SARIF。
source: 977dcd6f7d995b7a
---
CLI 退出时返回流水线可据以行动的代码：

| 退出代码 | 含义 |
|---|---|
| `0` | 质量门禁通过，或指定了 `--no-fail`。 |
| `1` | 质量门禁未通过。 |
| `2` | 分析无法运行（配置无效、插件故障、缺少参考），或者文件夹包含多个项目，而配置和 `--as` 都没有说明如何分析。 |

包含多个项目的 monorepo 或 .NET 解决方案需要把选择提交到 `qualis.config.json` 中（`"layout": "project"`，或像 `qualis init` 写入的 `solution` 部分），或在流水线中使用 `--as project|solution`：CI 无法回答终端会提出的问题。请参阅[一个文件夹中的多个项目](several-projects.html)。

在拉取请求中会自动检测新代码：Qualis 从 `GITHUB_BASE_REF`（GitHub Actions）、`SYSTEM_PULLREQUEST_TARGETBRANCH`（Azure DevOps）或 `CI_MERGE_REQUEST_TARGET_BRANCH_NAME`（GitLab）读取目标分支。流水线必须获取足够的历史，使 `git merge-base` 能找到共同祖先：如果是浅克隆，Qualis 会警告无法确定新代码（请参阅 [CI 中的检出](new-code.html#ci-checkouts)）。

在 CI 中请使用 `--strict` 运行分析：这样，没有数据的质量门禁条件（因检出方式而没有新代码，覆盖率或测试报告缺失，或其中没有任何被分析的文件）会使门禁不通过，而不是未经检查就放行。请参阅[没有数据](quality-gate.html#no-data)。

## GitHub Actions

```yaml title=".github/workflows/quality.yml"
name: quality
on: [pull_request]
permissions:
  contents: read
  security-events: write
jobs:
  qualis:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npm ci
      - run: npm test -- --coverage
      - run: npx qualis analyze . --strict --format json,sarif --coverage coverage/lcov.info
      - uses: github/codeql-action/upload-sarif@v3
        if: always()
        with:
          sarif_file: .qualis/report.sarif
```

该工作流运行项目开发依赖中的 `qualis`（请参阅[安装 CLI](installation.html#or-add-it-to-a-project)）：它来自 npmjs，因此 `npm ci` 不需要注册表配置或令牌。

## Azure DevOps

```yaml title="azure-pipelines.yml"
steps:
  - checkout: self
    fetchDepth: 0
  - task: UseDotNet@2
    inputs:
      version: 8.x
  - script: dotnet test --logger trx --collect "XPlat Code Coverage"
    displayName: Tests
  - script: npx qualis analyze . --strict --tests "**/*.trx" --coverage "**/coverage.cobertura.xml"
    displayName: Qualis
```

另一种做法是，在 `qualis.config.json` 的 [`tests.run`](coverage-and-tests.html#run-the-tests-before-the-analysis) 中列出测试命令，并运行 `qualis analyze --trust`（或设置 `QUALIS_TRUST=1`）：这样 Qualis 会自行运行它们，同一份配置在开发者的计算机和流水线中都能使用。没有 `--trust` 时，流水线不会运行这些命令，因为配置来自仓库。切勿信任来自 fork 的拉取请求：请参阅[在 CI 中分析拉取请求](security.html#analysing-pull-requests-in-ci)。

## 保留报告

将 `.qualis/report.json` 归档为构建产物：它包含查看器所需的一切，比较两份报告即可看出质量如何变化。当查看器无法访问仓库时，请添加 `--include-sources`；这样的报告包含源代码，因此只应发布到允许阅读代码的地方。
