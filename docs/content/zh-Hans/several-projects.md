---
title: 一个文件夹中的多个项目
description: Monorepo、工作区和 .NET 解决方案：将文件夹作为一个项目分析，或作为每个项目一份报告的解决方案分析。
source: be722da6a807164b
---
运行 `qualis analyze` 的文件夹就是项目，其 `.qualis/` 包含对其下所有内容的分析。当该文件夹明显包含多个项目时，例如带有工作区的 monorepo 或包含多个 `.csproj` 的 .NET 解决方案，Qualis 不会自行决定它是一个项目还是一个解决方案：它会询问一次，并把答案保存在 `qualis.config.json` 中，这样不会再次询问，CI 的做法也与开发者的计算机一致。

## Qualis 如何查找项目

在运行任何插件之前，Qualis 会查看该文件夹之下最多 4 层的清单文件。被 git 忽略的文件、隐藏文件夹以及 `node_modules`、`bin`、`obj`、`dist`、`build`、`out`、`coverage`、`target` 和 `vendor` 会被跳过。子文件夹具有以下内容时即为项目：

| 标志 | 说明 |
|---|---|
| 根目录的工作区声明：`pnpm-workspace.yaml`，或根目录 `package.json` 中的 `workspaces`（npm、Yarn、Bun） | JavaScript 项目恰好就是工作区的包。 |
| 带有 `name` 的 `package.json` | 没有工作区声明时。`test`、`tests`、`__tests__` 和 `fixtures` 文件夹中的清单文件是测试数据，不是项目。 |
| A `.csproj` | 每个 `.csproj` 都是一个项目；`.sln` 或 `.slnx` 不会将它们归组，只提供解决方案的默认名称。测试项目（`*.Tests.csproj`、`*.Test.csproj`、`<IsTestProject>true</IsTestProject>`）会列出，但默认不选中：它们的测试和覆盖率报告属于它们所测试的项目。 |
| 一个 `qualis.config.json` 或 `.qualis/report.json` | 已有人单独配置或分析过它。 |

根目录本身绝不是其中之一，位于另一个项目内部的项目属于那个项目。当 Qualis 找到**至少两个项目**（测试项目除外）时会询问；只有一个项目的文件夹按原来的方式分析。

## 询问

在终端中，`qualis analyze`（以及 `qualis init`）会显示找到的内容并询问：

```text
$ qualis analyze
This folder contains 5 projects:
  packages/core               package.json       @gitcat/core
  packages/desktop            package.json       @gitcat/desktop
  packages/mcp-server         package.json       @gitcat/mcp-server
  packages/vscode-extension   package.json       @gitcat/vscode-extension
  packages/website            package.json       @gitcat/website

How should Qualis analyse it?
  1) As one project: one report for the whole folder
  2) As a solution: one report per project, grouped as a solution
  3) As a solution, choosing the projects
Choice [1-3]: 2
Solution name [gitcat]:
Save this in qualis.config.json? [Y/n] y
```

答案保存在根目录的 `qualis.config.json` 中（没有则创建）：

```json title="qualis.config.json"
{ "layout": "project" }
```

或

```json title="qualis.config.json"
{
  "solution": {
    "name": "gitcat",
    "projects": ["packages/*"]
  }
}
```

`projects` 接受相对于根目录的文件夹和 glob（`packages/*`；以 `!` 开头表示排除），因此新包无需编辑即可加入。如果选择了工作区的所有包，Qualis 会保存工作区模式本身。没有 `projects` 或使用 `"layout": "solution"` 时，成员就是 Qualis 每次运行时检测到的项目。如果不保存，选择只对本次运行有效，下次运行会再次询问。

## 在 CI 中

流水线无法回答。当需要询问而没有终端（或设置了 `CI`）时，`qualis analyze` **以 2 退出而不进行分析**：

```text
error: this folder contains 5 projects (packages/core, packages/desktop, …).
Decide how to analyse it, either in qualis.config.json ("layout": "project", or a "solution" section)
or on the command line: qualis analyze --as project | --as solution [--projects <glob,...>]
Run `qualis init` in a terminal to choose interactively.
```

静默的默认值会使 CI 得到与开发者计算机不同的结果。请提交已保存的选择，或在命令行中传入：`--as project`、`--as solution` 和 `--projects <glob,...>`（隐含 `--as solution`）也会在一次运行中覆盖已保存的选择。

## 解决方案分析写出的内容

- 每个项目都像普通项目一样从自己的文件夹进行分析：有自己的 `.qualis/report.json` 和 `history/`，以及自己的项目键和名称（取自其配置，否则为包名或 `.csproj` 名称）。覆盖率和测试报告的 glob **在每个项目的文件夹中**查找，因此 `coverage/lcov.info` 是它所在项目的覆盖率，没有报告的项目就没有覆盖率，而不会拉低其他项目。
- 根目录会得到 `.qualis/solution.json`，这是一个小型索引（[solution.schema.json](schemas/solution.schema.json)）：包含解决方案名称，以及每个成员的文件夹、键、名称、最新报告和[标签](configuration.html#what-a-project-is-made-of)，以及整个解决方案的标签。合并指标由每个成员的最新报告计算得出。
- 终端会显示解决方案的摘要：每个项目一行，包含其门禁、评级、覆盖率和问题，以及每类评级中最差的一个，还有按待覆盖行数加权的覆盖率及有覆盖率的项目数。任何项目的质量门禁不通过时退出代码为 `1`，有项目无法分析时为 `2`。
- [Qualis UI](web-ui.html) 会把带有 `.qualis/solution.json` 的文件夹作为解决方案导入，使用其中的名称和项目。

在某个成员的文件夹中运行 `qualis analyze` 只会分析该项目，使用与在解决方案中相同的设置，并更新其报告：解决方案绝不会保留过时的数字。

## 各项目的配置

解决方案中的项目使用根目录的配置，如果自己有 `qualis.config.json`，则由其**覆盖**，与 ESLint 或 tsconfig 中 `extends` 的方式相同：

- `rules` 按规则 id 合并：项目可以关闭或调整一条规则，而无需重复其他规则；
- `qualityGate` 整体替换：门禁是一个整体决定，合并条件会产生没有人写过的门禁；
- 其他部分（`coverage`、`tests`、`externalIssues`、`duplication`、`newCode`、`ratings`、`output`）按键合并；数组（`exclude`、报告 glob、`plugins`）会被替换而不是拼接，因此项目可以移除某个条目；
- glob 模式（`include`、`exclude`、报告 glob、测试源代码）无论来自哪个文件，都在项目内部匹配；根目录文件中的本地插件路径仍相对于根目录；
- `project`、`layout` 和 `solution` 描述根文件夹，不会被继承；
- 项目文件中的 `"extends": false` 会完全忽略根目录的设置。
