---
title: 分析仓库
description: 设置仓库，运行 qualis analyze，在终端和 .qualis 文件夹中查看结果。
source: 2b5c5e9d44dca54e
---
本页带您从仓库的第一次分析走到可以使用的结果。所有选项都列在[命令行](cli.html)中。

## 设置仓库

Qualis 无需配置即可工作：它按文件扩展名识别语言，并跳过 git 忽略的文件。不过，仍值得在仓库根目录做一个一次性的小步骤：创建配置文件，以便日后更改质量门禁、要分析的文件、规则或[插件](add-plugins.html)：

```bash
qualis init
```

该命令写入 `qualis.config.json`，其中包含默认的质量门禁、覆盖率和测试报告的常见位置以及 SARIF 输出，并且绝不会覆盖已有文件。在 git 仓库中，它还会把结果文件夹 `.qualis/` 添加到 `.gitignore`，因为每次分析都会重写它。如果不使用 `qualis init`，请自行添加这一行。每项设置都在[配置](configuration.html)中说明。

如果 Qualis 是项目的[开发依赖](installation.html#or-add-it-to-a-project)，还可以添加一个脚本：

```json title="package.json"
{
  "scripts": {
    "analyze": "qualis analyze"
  }
}
```

选项追加在脚本之后：`pnpm analyze --issues`，使用 npm 时则为 `npm run analyze -- --issues`。

## 运行分析

在仓库根目录运行 `qualis analyze`，或指定文件夹：

```bash
cd ~/projects/my-app
qualis analyze
```

Qualis 按文件扩展名识别语言（自带插件支持 TypeScript、JavaScript、C# 和 Ruby），跳过 git 忽略的文件，分析其余文件。首次运行不需要任何配置。

## 阅读摘要

该命令先输出质量门禁，然后是评级、覆盖率、重复和复杂度：

```text title="Terminal"
my-app  1 files, 12 lines of code, 813 ms

Quality gate "Qualis default": PASSED
  – issues (new code) = no data  fails when > 0
  – coverage (new code) = no data  fails when < 80
  ✓ failedFiles (overall) = 0  fails when > 0

Overall code
  Security        D  1 vulnerabilities
  Reliability     C  1 bugs
  Maintainability A  0 code smells, debt 0min (0%)
  Coverage        –  no coverage report
  Duplications     0.0%  0 blocks, 0 lines

Complexity
  Cyclomatic      5 total, 2.5 avg/function, max 4
  Cognitive       7 total, 3.5 avg/function, max 7
  Most complex functions:
      4  total  src/app.ts:1

Report: .qualis/report.json
Report: .qualis/history/20261105T204734603Z.json
```

- 门禁条件通过时显示 **✓**，未通过时显示 **✗**，没有数据时显示 **–**。在没有新内容的默认分支上，或没有 git 时，新代码条件没有数据；请参阅[新代码](new-code.html)。
- 评级从 A（最好）到 E。[评级和技术债务](ratings.html)说明了计算方法。
- 最后的列表是代码读取的[环境变量](environment-variables.html)，并标出新代码添加的变量：部署前请确保它们都已设置值。
- 退出代码把结果告诉脚本：`0` 表示门禁通过，`1` 表示未通过，`2` 表示分析无法运行。

## 查看问题

添加 `--issues` 可输出所有问题，每行一个，包含位置、严重程度、消息和规则：

```bash
qualis analyze --issues
```

```text title="Terminal"
src/app.ts:11:18  critical Do not hard-code the value of "password"; load it from the environment or a secret store.  typescript:no-hardcoded-credentials
src/app.ts:12:32  major    Await this promise or handle its rejection with .catch().  typescript:no-floating-promises
```

每条规则及其官方来源都记录在[规则](rules/index.html)中。要列出项目中启用的规则，请运行 `qualis rules`。要就地忽略某个问题或关闭某条规则，请参阅[配置](configuration.html)。

## .qualis 中的结果

每次分析都会写入仓库的 `.qualis/` 文件夹：

| 文件 | 内容 |
|---|---|
| `.qualis/report.json` | 最新的分析：质量门禁、度量、文件、问题、规则、重复、测试。 |
| `.qualis/history/<timestamp>.json` | 每次近期分析的副本，包括最新的一次；保留最新的 20 份（`--history`）。 |
| `.qualis/report.sarif` | SARIF 2.1.0，当格式中包含 `sarif` 时生成（`--format json,sarif`，或由 `qualis init` 写入的配置）。 |

如何使用它们：

- **构建自己的页面或工具**。`report.json` 遵循[已发布的 JSON Schema](report-format.html)，`@qualis/schema` 中有 TypeScript 类型；`qualis validate` 可据此检查文件。
- **在 Qualis UI 中浏览**。[安装 Qualis UI](ui-install.html)并[连接仓库](web-ui.html)：它在每次访问时读取 `.qualis/`，因此新的分析会自动出现。
- **在代码扫描中展示**。将 `report.sarif` 上传到 GitHub 或 Azure DevOps（请参阅 [CI 集成](ci.html)）。

## 添加覆盖率和测试结果

Qualis 不运行您的测试：它读取测试运行器写出的报告。请先运行带覆盖率的测试，再进行分析：

```bash tab=Node.js
npx vitest run --coverage --coverage.reporter=lcov --reporter=junit --outputFile=reports/junit.xml
qualis analyze --coverage coverage/lcov.info --tests reports/junit.xml
```

```bash tab=.NET
dotnet test --logger trx --collect "XPlat Code Coverage;Format=opencover"
qualis analyze --coverage "**/coverage.opencover.xml" --tests "**/*.trx"
```

覆盖率报告可以是 LCOV、Cobertura、OpenCover、JaCoCo、Clover 或 Go 覆盖率配置文件；测试报告可以是 JUnit XML 或 TRX。`--coverage` 和 `--tests` 可重复使用，并接受 glob 模式；将它们写入 `qualis.config.json` 可避免重复输入。覆盖率报告中缺少的源文件按未覆盖计算：请参阅[覆盖率和测试](coverage-and-tests.html)。

## 与分支比较

在功能分支上，Qualis 将代码与其起始分支进行比较，并只对更改的行应用门禁的新代码条件。参考会自动检测；如果检测结果不是您想要的，请自行指定：

```bash
qualis analyze --new-code origin/main
```

## 在 CI 中运行

门禁未通过时，退出代码会停止流水线。写出 SARIF 可在 GitHub 或 Azure DevOps 的代码扫描中显示问题：

```bash
qualis analyze --format json,sarif
```

[CI 集成](ci.html)提供了适用于 GitHub Actions 和 Azure DevOps 的完整流水线。
