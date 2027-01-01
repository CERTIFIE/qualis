---
title: 什么是 Qualis
description: Qualis 是一款开放的静态代码分析器：规则注明来源，指标面向人，报告格式开放，语言可通过插件扩展。
source: 0108127c2e12b587
---
Qualis 分析仓库的源代码，为团队回答一个问题：**这次更改是否足够好，可以发布**？它检查安全性、可靠性和可维护性，读取测试结果和覆盖率，查找重复代码，并评估决定构建成败的质量门禁。每条规则都来自官方来源。

## 三个组成部分

| 部分 | 作用 | 是否需要？ |
|---|---|---|
| **Qualis CLI** | `qualis` 命令。它分析仓库，输出结果，并以 JSON 形式保存到 `.qualis/`。 | 是 |
| **插件** | 让 CLI 支持一种语言。已包含 TypeScript、JavaScript、C# 和 Ruby。 | 已包含；需要时再添加其他插件 |
| **Qualis UI** | 展示各仓库结果的 Web 应用：质量门禁、问题、代码、覆盖率、历史。 | 可选 |

## 从零到得到结果

1. **[安装 CLI](installation.html)**：`npm install --global {{npm-scope}}/qualis`。
2. **[分析仓库](usage.html)**：在仓库根目录运行 `qualis analyze`，并在终端中查看结果。
3. **[添加插件](add-plugins.html)**，如果自带的插件不支持您的语言。
4. **使用结果**：`.qualis/report.json` 遵循[已发布的 JSON 格式](report-format.html)，因此您可以在此基础上构建自己的页面或工具，或者……
5. **[安装 Qualis UI](ui-install.html)**并**[连接仓库](web-ui.html)**，以浏览结果。

想扩展 Qualis？请参阅[编写插件](plugins.html)和[参与贡献](contributing.html)。

```text title="Terminal"
$ qualis analyze
Quality gate "Qualis default": FAILED
  ✗ issues (new code) = 3  fails when > 0
  ✓ failedFiles (overall) = 0  fails when > 0

Overall code
  Security        D  1 vulnerabilities
  Reliability     A  0 bugs
  Maintainability A  12 code smells, debt 2.1h (0.4%)
  Coverage        81.4%  lines 84.0%, branches 72.5%
  Duplications     1.2%  3 blocks, 41 lines

Report: .qualis/report.json
```

## 功能

```features
有来源的规则 | {{rule-count}} 条适用于 TypeScript、JavaScript、C# 和 Ruby 的规则：源自 CWE、OWASP、NIST、MDN 和 Microsoft Learn 的 Qualis 规则，以及 ESLint、typescript-eslint 和 Microsoft .NET 分析器。
面向人的指标 | 每个函数的圈复杂度和认知复杂度、嵌套、Halstead 以及可维护性指数，并指出应最先查看的热点。
质量门禁 | 针对评级、覆盖率、重复和测试的条件。门禁未通过时以代码 1 退出并停止构建。
新代码 | 自参考分支以来新增或更改的行单独计量，因此门禁评判的是这次更改。
开放的报告 | report.json 遵循已发布的 JSON Schema：任何工具都能读取。SARIF 输出可供代码扫描使用。
任意语言 | 语言即插件：一个 JavaScript 模块，或任何通过 stdio 使用 JSON-RPC 的可执行文件。
```

## 工作原理

1. **查找文件**。git 跟踪的（或匹配 `include` 的）文件会分配给处理其扩展名的插件。
2. **分析**。每个语言插件返回问题、度量、函数级指标以及用于检测重复的词法单元；规则包（ESLint、Roslyn）添加各自分析器的问题。
3. **汇总**。核心检测重复，导入覆盖率和测试报告，根据 git 计算新代码行，并计算评级。
4. **判定**。质量门禁评估其条件；报告以 JSON（以及 SARIF）写出。

## 原则

- **每条规则都有来源**。只有官方文档描述了某个问题，才会有相应的规则。规则页面用我们自己的话概括来源并附上链接；请参阅[来源](sources.html)。
- **诚实的数字**。如果某个阈值是惯例而非标准（例如默认的覆盖率目标），文档会如实说明，且该值可以配置。
- **开放的契约**。报告、配置和插件协议都是采用 Apache-2.0 许可证的 JSON Schema。
