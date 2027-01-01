---
title: 质量门禁
description: 决定分析是否通过的条件、默认门禁，以及如何定义自己的门禁。
source: a9e98195f069107d
---
质量门禁是针对指标的一组条件。只要有一个条件不通过，分析就**不通过**；此时 CLI 以代码 1 退出。

## 默认门禁

| 指标 | 范围 | 不通过的情形 |
|---|---|---|
| 问题 | 新代码 | 大于 0 |
| 安全热点 | 新代码 | 大于 0 |
| 覆盖率 | 新代码 | 低于 80% |
| 重复行 | 新代码 | 高于 3% |
| 安全评级 | 整体 | 差于 C：代码或依赖中存在严重或阻断级别的漏洞 |
| 失败的测试 | 整体 | 大于 0 |
| 未分析的文件 | 整体 | 大于 0 |

默认门禁以新代码为重点：旧项目可以采用 Qualis 而不必先修复历史问题，但每次更改都必须干净，没有新问题，也没有新的安全热点。有三个针对整体的条件处处适用，在没有新代码的默认分支上也一样：严重漏洞（包括依赖中已知的严重 CVE）、失败的测试以及无法分析的文件都会使门禁不通过。覆盖率和重复的目标是团队惯例；请根据您的项目进行调整。

## 没有数据

指标不可用的条件**没有数据**。报告会给出原因（`reason`）和所应用的策略（`onNoData`），摘要会在该条件下方输出两者。常见原因：

- 没有配置覆盖率或测试报告、配置的模式没有匹配任何文件，或报告中没有提到任何被分析的文件（路径错误）；
- 无法确定新代码：项目不在 git 工作树中、克隆是浅克隆，或没有获取拉取请求的目标分支（请参阅[新代码](new-code.html#ci-checkouts)）；
- 未能检查所有依赖的漏洞（无法访问公告来源，或使用了 `--offline` 但没有缓存的结果）。这时，本应通过的整体条件 `securityRating` 或 `vulnerabilities` 的**数据不完整**：它保留自己的值，但按没有数据的条件处理，因为它只是就代码和已检查的包而言通过。本来就不通过的条件仍然不通过。

这类条件如何处理由 `onNoData` 设置，可针对整个门禁，也可针对单个条件：

| `onNoData` | 效果 |
|---|---|
| `"warn"`（CI 之外的默认值；缺少测试或覆盖率时，在任何环境中都是默认值） | 条件保持**没有数据**，不会使门禁失败；摘要和诊断信息会警告它未被评估。 |
| `"fail"`（CI 中其他条件的默认值） | 条件**不通过**，门禁也随之不通过。 |
| `"ignore"` | 条件保持**没有数据**，不发出警告。 |

```json title="qualis.config.json"
{
  "qualityGate": {
    "onNoData": "fail",
    "conditions": [
      { "metric": "coverage", "scope": "new", "operator": "lt", "threshold": 80 },
      { "metric": "testFailures", "operator": "gt", "threshold": 0, "onNoData": "ignore" }
    ]
  }
}
```

`qualis analyze --strict` 将 `"fail"` 应用于所有没有自己的 `onNoData` 的条件，而不更改配置。在 CI 中（设置了 `CI` 变量，如 GitHub Actions、GitLab 和大多数服务，或 Azure Pipelines、Jenkins、TeamCity、Buildkite），如果配置没有设置 `qualityGate.onNoData`，这就是默认行为：没有人会去读已通过的流水线的警告。缺少测试结果和覆盖率是例外：即使在 CI 中也只会警告，因为项目可能没有测试。使用 `--strict` 或 `"onNoData": "fail"` 时，它们会使门禁不通过。`--no-strict` 可在那里保留 `"warn"`。

`--quiet` 不会隐藏未度量的内容：它仍会在 stderr 上输出没有数据的条件、分析错误（未分析的文件）和安全警告。

有些条件对某次分析不适用，也绝不会因缺少数据而不通过：参考分支本身上的新代码条件（没有新代码可评判）、关闭新代码检测时的新代码条件，以及更改没有新增任何代码行时的新代码覆盖率或重复条件。

如果命令行中指定的覆盖率或测试报告（`--coverage`、`--tests`）没有匹配任何文件，分析会以退出代码 2 停止：流水线明确要求了该文件。而配置中的模式（`coverage.reports`、`tests.reports`）没有匹配任何文件时，只会得到没有数据，因为同一份配置也用于不运行测试的场合（开发者的计算机）：只有使用 `--strict` 或 `"onNoData": "fail"` 时，门禁才会因此不通过，在 CI 中也是如此。

## 自定义门禁

```json title="qualis.config.json"
{
  "qualityGate": {
    "name": "Release",
    "conditions": [
      { "metric": "securityRating", "scope": "overall", "operator": "gt", "threshold": "A" },
      { "metric": "securityHotspots", "scope": "new", "operator": "gt", "threshold": 0 },
      { "metric": "coverage", "scope": "new", "operator": "lt", "threshold": 90 },
      { "metric": "testFailures", "operator": "gt", "threshold": 0 }
    ]
  }
}
```

- `operator` 为 `gt`（值更大或评级更差时不通过）或 `lt`（值更小时不通过）。
- `threshold` 是一个数字，对于评级类指标则是评级字母。
- `scope` 为 `overall`（默认）或 `new`。

## 指标

| 指标 | 整体 | 新代码 |
|---|---|---|
| `reliabilityRating`, `securityRating`, `maintainabilityRating` | 是 | 是 |
| `issues`, `blockerIssues`, `criticalIssues`, `majorIssues` | 是 | 是 |
| `bugs`, `vulnerabilities`, `securityHotspots`, `codeSmells` | 是 | 是 |
| `technicalDebtMinutes`, `debtRatio` | 是 | 是 |
| `coverage`, `lineCoverage`, `branchCoverage` | 是 | 是 |
| `duplicatedLinesDensity` | 是 | 是 |
| `testFailures`（失败 + 错误）、`testSuccessDensity` | 是 | 否 |
| `failedFiles`：插件无法分析的文件，它们不计入其他任何度量 | 是 | 否 |
| `uncheckedDependencies`：没有任何公告来源能够检查的包版本（检查关闭时没有数据） | 是 | 否 |

不一致的条件（对数值指标使用字母、对新代码使用测试指标）会使分析以退出代码 2 停止。
