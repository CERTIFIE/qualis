---
title: 合规证据
description: 面向客户和审计人员的文档，通过指纹与分析数据绑定，并列出与 NIS2 及其他框架的关联点。
source: a9cce867990684a4
---
`qualis evidence` 将最新的分析转为可以交给客户或审计人员的文档：分析结果、结果对 NIS2 及其他文件的要求说明了什么、分析的局限，以及所依据数据的 SHA-256 指纹。

```bash
qualis analyze
qualis evidence
```

它在 `.qualis/evidence/` 中写入一个以指纹命名的文件夹：

| 文件 | 内容 |
|---|---|
| `evidence.pdf`、`evidence.html` | 文档。 |
| `report.json` | 指纹所对应的数据。请与文档一起交付。 |

生成 PDF 需要计算机上有 Chrome、Chromium 或 Edge。`QUALIS_BROWSER=<program>` 可指定 Qualis 找不到的浏览器；使用 `--format html` 则不需要浏览器。各选项见[命令行](cli.html#qualis-evidence)。

## 按时间浏览证据

之后的分析绝不会覆盖已有的证据：每份证据都有自己的文件夹。项目有证据时，[Qualis UI](web-ui.html) 会显示**证据**页面，最新的文档在最前面，之前的文档在它后面。使用按钮、左右方向键或时间线上的日期回到更早的时间，每份文档都会依次来到前面。在那里可以打开文档，并下载 PDF 和 `report.json`。

解决方案的证据页面把其所有项目的文档放在同一条时间线上。用 `--output` 写到其他位置的证据，UI 找不到。

## 它能证明什么，不能证明什么

该文档**不是合格证书**，也不由任何认可机构签发。它为他人进行的评估收集证据。指纹证明自文档生成以来 `report.json` 没有更改。它不能证明由谁或何时运行了分析。

请分析没有本地更改的提交：这样文档会注明它所针对的代码版本。无法注明时，文档会给出警告。

## 核实文档

```bash
qualis validate report.json --fingerprint <the fingerprint printed on the document>
```

数据不同时，该命令以 `2` 退出。[指纹的计算方法](report-format.html#fingerprint)是公开的，因此其他工具也可以检查它。

## 要求

每项要求都有一个状态，说明分析对它的覆盖程度，而不是结果是否良好。结果以数字列在旁边。文档为英文，状态名称也是英文。

| 状态 | 含义 |
|---|---|
| Evidence（有证据） | 分析覆盖了这一点。 |
| Partial evidence（部分证据） | 分析覆盖了一部分：有些包未检查，或者该要求还涉及代码分析看不到的内容。 |
| No evidence（无证据） | 没有关于这一点的数据。 |

| 文件 | 有关联点的要求 |
|---|---|
| [NIS2，指令 (EU) 2022/2555](https://eur-lex.europa.eu/eli/dir/2022/2555/oj) | 第 21 条第 2 款 (d) 和 (e) 项 |
| [实施条例 (EU) 2024/2690](https://eur-lex.europa.eu/eli/reg_impl/2024/2690/oj)，适用于其中列出的数字服务提供者 | 附件 6.2、6.5 和 6.10 |
| [ACN 基线措施](https://www.acn.gov.it/portale/nis)，意大利的 NIS2 | PR.PS-06、ID.RA-01、ID.RA-08、ID.AM-02、GV.SC-07 |
| [Cyber Resilience Act，条例 (EU) 2024/2847](https://eur-lex.europa.eu/eli/reg/2024/2847/oj) | 附件 I 第 I 部分 (2)(a)，第 II 部分 (1) 和 (3) |
| [DORA，授权条例 (EU) 2024/1774](https://eur-lex.europa.eu/eli/reg_del/2024/1774/oj) | 第 16 条第 3 款和第 8 款 |
| [ISO/IEC 27001:2022](https://www.iso.org/standard/27001) | A.5.21、A.8.8、A.8.25、A.8.28、A.8.29 |

这些引用于 2026 年 12 月 30 日核对。这些文件的其他要求，例如事件处理、备份、访问控制和培训，不在代码分析的范围内。

## 估算的重建成本

`--estimate` 会添加一个单独的部分：由传统团队从头重写该软件可能需要的成本。它既不是软件的市场价值，也不是合规证据。相同的数据和相同的费率总是得出相同的数字。

- **COCOMO II.2000**，Post-Architecture 模型，所有因子均取标称值：人月 = 2.94 ×（规模 / 1,000）^1.0997，每月 19 天，每天 8 小时（[模型定义手册](https://student.cs.uwaterloo.ca/~cs430/CII_modelman2000.0.pdf)）。该模型统计逻辑语句及其声明。Qualis 统计的可执行语句比它少，代码行数比它多，因此结果是两者之间的一个范围。测试代码不计入。
- **git 历史**，用于比较：一个人日是指某位作者至少提交过一次的一天。浅克隆（shallow）没有这项比较。

费率为每天 500 美元；`--day-rate 650` 可更改它。即使代码更差，行数越多估算也越高，而由工具或 AI 生成的代码会使估算大幅升高：与 git 历史差距很大可能就是一个迹象。

## 您自己的模板

`--template <file>` 使用另一个带有您品牌的 HTML 页面。请从 [Qualis 的模板]({{tree-url}}/packages/cli/templates/evidence.html)开始。语法是 Mustache 的一个小子集，模板不会运行任何代码：

| 标签 | |
|---|---|
| `{{project.name}}` | 写入一个值。每个值都会转义。 |
| `{{#findings.issues}}…{{/findings.issues}}` | 对列表中的每一项重复其内容，或在值存在时显示其内容。 |
| `{{^analysis.commit}}…{{/analysis.commit}}` | 在值缺失、为空或为零时显示其内容。 |

遇到未知名称时，命令会报错并停止。请保留指纹，以及说明该文档不是证书的那句话。
