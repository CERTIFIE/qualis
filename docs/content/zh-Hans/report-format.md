---
title: 报告格式
description: report.json 的结构，以 JSON Schema 形式发布，让任何人都能构建查看器。
source: eadadfd6690f92f7
---
`report.json` 是分析器与显示其结果的工具之间的唯一接口。分析器将它写入项目的 `.qualis/` 文件夹，并在 `.qualis/history/` 中保存每次近期分析的副本。它由 [report.schema.json](schemas/report.schema.json)（JSON Schema 2020-12）描述，并用 `schemaVersion` 标明版本（目前为 `1.2.0`）：次要版本可以添加字段，但绝不会移除或更改字段。`@qualis/schema` 导出 TypeScript 类型，`qualis validate` 可检查任何文件。

所有路径都相对于项目根目录，并使用正斜杠。行和列从 1 开始，列以 UTF-16 代码单元计，`endColumn` 不包含在内，与 SARIF 相同。

## 顶层

| 字段 | 内容 |
|---|---|
| `schemaVersion` | 报告格式的版本。 |
| `tool` | Qualis 的版本和所用的插件（id、版本、传输方式、语言）。 |
| `project` | `key` 和 `name`；`tags`：项目由什么组成（`frontend`、`backend`、`api`、`database`）；`tagFiles`：体现每个标签的文件。 |
| `analysis` | id、开始和结束时间、时长、git 修订版本和分支、新代码参考和合并基础；没有新代码时，`newCodeStatus` 说明原因（`disabled`、`reference-branch` 或 `unavailable`，附带消息）；`parameters`：计算评级、重复和覆盖率时使用的设置（每行开发成本、可维护性阈值、重复阈值、覆盖率报告中缺失的文件如何计算，以及依赖检查的设置）；`phases`：每个阶段所用的时间（`commands`、`vcs`、`plugins`、`files`、`external issues`、`duplication`、`coverage`、`tests`、`dependencies`、`measures`），用于查看缓慢的分析把时间花在了哪里。 |
| `qualityGate` | 名称、`passed` 或 `failed`，以及每个条件的实际值和状态；没有数据的条件还有 `reason` 和所应用的 `onNoData` 策略。 |
| `measures.overall` | 项目度量（见下文）。 |
| `measures.newCode` | 新代码的度量，没有参考时为 `null`。 |
| `files` | 每个被分析的文件一个条目。 |
| `issues` | 所有问题。 |
| `rules` | 已启用的规则，包括完整文档、有效严重程度和参数。导入报告的规则带有 `plugin: "external"` 和一个 `external` 对象（`tool`、`ruleId`、`helpUri`）。 |
| `duplications` | 重复组及其出现位置。 |
| `tests` | 导入的测试套件，或 `null`。 |
| `coverageReports` | 已读取的覆盖率报告。 |
| `externalIssueReports` | 已读取的外部问题报告（如有）。 |
| `environment` | 生产代码所需的[环境变量](environment-variables.html)：`variables`（`name`、`hasDefault`、`isNew` 以及各带 `path` 和 `line` 的 `references`）和 `unnamedReads`，即读取环境时未写明名称的位置。绝不包含值。旧版本的报告中没有此字段。 |
| `diagnostics` | 分析的警告和错误（无法解析的文件、未知规则、未匹配的覆盖率路径……）。 |
| `fingerprint` | 报告其余部分的 SHA-256（见下文）。旧版本的报告中没有。 |

## 指纹

`fingerprint.value` 标识报告的数据：只要更改一个值，它就不再匹配。计算方法：删除 `fingerprint` 字段，将其余部分写成规范 JSON（[RFC 8785](https://www.rfc-editor.org/rfc/rfc8785)：无空白，键按顺序排列），再对其 UTF-8 文本计算 SHA-256。重新格式化文件不会改变它。

它说明数据相同，但不说明由谁或何时生成。更改报告的人也可以在其中写入新的指纹，因此请与保存在别处的副本进行比较：`qualis validate report.json --fingerprint <sha256>`。

`analysis.vcs.history` 统计通向所分析修订版的提交（不含合并的 `commits`，以及 `authors`、`authorDays`、`firstDay`、`lastDay`）。其中不含姓名或地址，浅克隆（shallow）中没有该项。

## 度量

`measures.overall` 包含规模（`files`、`lines`、`ncloc`、`commentLines`、`commentLinesDensity`、`functions`、`classes`、`statements`）、复杂度（`complexity`、`cognitiveComplexity`、`complexityDensity`）、`functionStats`（平均值、最大值、复杂度和可维护性分布）、`halstead`（容量、工作量、预计 bug 数）、`hotspots`、按严重程度和类型统计的 `issues` 数量、`ratings`、`technicalDebtMinutes`、`debtRatio`、`duplication`、`coverage` 和 `tests`。`measures.newCode` 包含对更改的行有意义的子集。

## 文件

```json title="files[n]"
{
  "path": "src/orders/service.ts",
  "language": "typescript",
  "plugin": "typescript",
  "measures": { "lines": 120, "ncloc": 96, "complexity": 18, "cognitiveComplexity": 11, "issues": 2, "duplicatedLines": 0, "maintainabilityIndex": 41, "...": "…" },
  "functions": [
    { "name": "OrderService.place", "kind": "method", "range": { "startLine": 12, "startColumn": 3, "endLine": 40, "endColumn": 4 },
      "ncloc": 25, "parameters": 2, "complexity": 7, "cognitiveComplexity": 9, "maxNestingDepth": 3, "maintainabilityIndex": 48, "halstead": { "volume": 812.4, "...": "…" } }
  ],
  "newLines": [14, 15, 22],
  "coverage": { "coveredLines": [12, 13], "uncoveredLines": [22], "partialLines": [{ "line": 15, "covered": 1, "total": 2 }] }
}
```

`newLines` 只有在存在新代码参考时才有；`coverage` 只有在某个报告覆盖该文件时才有；`source` 只有在使用 `--include-sources` 时才有。`sha256` 是所分析内容的 SHA-256（UTF-8，不含字节顺序标记）：从项目文件夹读取文件的查看器会比较它，以了解文件在分析后是否更改过。

## 问题

```json title="issues[n]"
{
  "id": "4f1c2a9e0b7d36e85a12",
  "ruleId": "typescript:no-sql-injection",
  "type": "vulnerability",
  "characteristic": "security",
  "severity": "critical",
  "message": "Pass this value as a query parameter instead of inserting it into the SQL text.",
  "path": "src/orders/repository.ts",
  "range": { "startLine": 31, "startColumn": 22, "endLine": 31, "endColumn": 70 },
  "effortMinutes": 30,
  "tags": ["injection", "sql", "cwe-89"],
  "isNew": true
}
```

`id` 是在行移动后仍保持不变的指纹（请参阅[新代码](new-code.html#stable-issues)）。`ruleId` 所指的规则在 `rules` 中，附有描述、理由、示例和参考资料，因此查看器无需其他来源即可解释每个问题。

## SARIF

使用 `--format sarif` 时，Qualis 还会写出包含规则和问题的 `report.sarif`（SARIF 2.1.0），供 GitHub 代码扫描、Azure DevOps 和编辑器使用。SARIF 不包含度量、评级或质量门禁：这些请使用 `report.json`。

## 其他 schema

| Schema | 描述内容 |
|---|---|
| [report.schema.json](schemas/report.schema.json) | 分析报告。 |
| [config.schema.json](schemas/config.schema.json) | `qualis.config.json`. |
| [plugin-manifest.schema.json](schemas/plugin-manifest.schema.json) | 插件声明的内容：语言和规则。 |
| [file-analysis.schema.json](schemas/file-analysis.schema.json) | 插件为每个文件返回的内容。 |
| [plugin-protocol.schema.json](schemas/plugin-protocol.schema.json) | stdio 协议请求的参数。 |
| [common.schema.json](schemas/common.schema.json) | 共享定义。 |
