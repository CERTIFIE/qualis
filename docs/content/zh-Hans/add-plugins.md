---
title: 添加插件
description: qualis 命令自带的插件、它们的选项，以及如何安装和启用其他插件。
source: 3fa01ea7ce503393
---
插件让 Qualis 支持一种语言，或为某种语言添加规则。CLI 自带六个插件，已安装并默认启用：如果您的代码是 TypeScript、JavaScript、C# 或 Ruby，则无需任何操作。

## 自带的插件

| 插件 | 种类 | 分析对象 |
|---|---|---|
| `@qualis/plugin-typescript` | 语言 | TypeScript 和 JavaScript（`.ts .tsx .mts .cts .js .jsx .mjs .cjs`），含类型信息 |
| `@qualis/plugin-csharp` | 语言 | C#（`.cs`）和 Razor 页面的标记（`.cshtml .razor`），使用 tree-sitter：不需要 .NET |
| `@qualis/plugin-ruby` | 语言 | Ruby（`.rb .rake .gemspec .ru`）和 ERB 模板（`.erb`），使用 tree-sitter：不需要 Ruby。其 Ruby on Rails 规则在项目使用 Rails 的地方运行 |
| `@qualis/plugin-eslint` | 规则包 | 为 TypeScript 和 JavaScript 添加 ESLint 和 typescript-eslint 的推荐规则、它们关于错误和可读性的其他规则，以及 React 关于 Hook 的规则 |
| `@qualis/plugin-roslyn` | 规则包 | 为 C# 添加 Microsoft .NET 代码分析规则（CA）；需要 .NET SDK 10 |
| `@qualis/plugin-rubocop` | 规则包 | 为 Ruby 添加 RuboCop 关于错误、安全、Ruby on Rails 和性能的检查；需要 [RuboCop](#the-tools-for-ruby) |
| `@qualis/plugin-brakeman` | 规则包 | 为 Ruby on Rails 应用添加 Brakeman 的安全检查；**默认不启用**，需要 [Brakeman](#the-tools-for-ruby) |

**语言**插件负责具有其扩展名的文件并对其进行度量；**规则包**则把现有分析器的规则添加到语言插件的文件上。所有插件的规则都在[规则](rules/index.html)中。要编写自己的插件，请按照[编写插件](plugins.html)及其教程操作。

## 添加插件

**第 1 步**。如果插件是 npm 包，请在仓库中安装它：

```bash
npm install --save-dev qualis-plugin-yaml   # example name of a plugin published on npm
```

插件也可以是磁盘上的任何程序，用任何语言编写：这时无需用 npm 安装任何东西。

**第 2 步**。将它列入 `qualis.config.json`。`plugins` 列表会**替换**默认列表，因此也要列出您仍想使用的自带插件：

```json title="qualis.config.json"
{
  "plugins": [
    "@qualis/plugin-typescript",
    "@qualis/plugin-eslint",
    "qualis-plugin-yaml",
    { "command": "python3", "args": ["tools/qualis_python.py"] }
  ]
}
```

每个条目可以是包名、带选项的包（`{ "module": "…", "options": { … } }`），或启动作为独立程序运行的插件的命令（`{ "command": "…", "args": [ … ], "options": { … } }`）。包名从 CLI 的安装位置解析，自带的插件就在那里。以路径指定的模块、命令以及仅安装在仓库中的包都是项目的代码：只有当项目受信任时（`qualis analyze --trust`、`QUALIS_TRUST=1`，或在终端中对 Qualis 的询问回答“是”）才会加载，此时会先在项目的 `node_modules` 中查找。请参阅[安全模型](security.html)。

**第 3 步**。检查结果：

```bash
qualis rules
```

它列出已配置插件的规则以及每条规则是否启用。然后像往常一样运行 `qualis analyze`。

## 插件选项

| 插件 | 选项 |
|---|---|
| `@qualis/plugin-typescript` | `tsconfig`：TypeScript 配置的路径（默认 `tsconfig.json`）。`typeCheck`：`false` 会禁用依赖类型的规则。 |
| `@qualis/plugin-ruby` | `rails`: `true` 或 `false` 为所有文件启用或禁用 Ruby on Rails 规则。默认情况下，当文件所在文件夹或其上级文件夹中的 `Gemfile`、`Gemfile.lock`、`gems.rb`、`gems.locked` 或 `*.gemspec` 提到 `rails` 或 `railties` 时，以及项目中没有这些文件时，规则会运行。 |
| `@qualis/plugin-eslint` | `typeChecked`：运行 typescript-eslint 中依赖类型的规则（默认：项目根目录中存在 `tsconfig.json` 时）。`dependencyCheck`：`false` 会关闭对缺失依赖的检查（见下文）。 |
| `@qualis/plugin-roslyn` | `solution` 或 `projects`：要加载的内容（默认：根目录中的 `.slnx`/`.sln`，否则为每个 `.csproj`）。`restore`：`false` 会跳过对从未还原过的项目自动执行 `dotnet restore`（还原会在 10 分钟后停止）。`timeoutMinutes`：整个分析允许的时长（默认 30）；加载目标必须位于被分析的文件夹内。 |
| `@qualis/plugin-rubocop` | `timeoutMinutes`：RuboCop 允许的运行时长（默认 10）。 |
| `@qualis/plugin-brakeman` | `confidence`：Brakeman 需要的把握程度，`high`、`medium`（默认）或 `weak`。`timeoutMinutes`：每个应用允许的运行时长（默认 15）。 |

```json title="qualis.config.json"
{
  "plugins": [
    { "module": "@qualis/plugin-typescript", "options": { "tsconfig": "tsconfig.app.json" } },
    "@qualis/plugin-csharp"
  ]
}
```

## Ruby 的工具

Ruby 的规则包会运行机器上安装的工具，并在 `PATH` 的文件夹中查找：

```bash
gem install rubocop rubocop-rails rubocop-performance
gem install brakeman
```

- **RuboCop** 1.72 或更高版本。如果没有安装它或它的某个扩展，会有警告说明，其他规则照常运行。关于代码风格的检查不包括在内。与 `@qualis/plugin-ruby` 的规则发现相同问题的检查一开始是禁用的；启用其中一个会替换那条规则。
- **Brakeman** 在整个应用中跟踪请求的数据，从控制器直到查询或页面。它[可免费用于非商业用途](https://github.com/presidentbeef/brakeman)，不是 Qualis 的一部分：请确认其许可证适合您，安装它，并将插件加入列表。

```json title="qualis.config.json"
{
  "plugins": [
    "@qualis/plugin-ruby",
    "@qualis/plugin-rubocop",
    { "module": "@qualis/plugin-brakeman", "options": { "confidence": "high" } }
  ]
}
```

这两个工具都不会从被分析的项目读取配置，因为 `.rubocop.yml` 和 `config/brakeman.yml` 可以指定要加载的代码：请在 `qualis.config.json` 中启用和禁用规则。`# rubocop:disable` 注释以及 `config/brakeman.ignore` 中接受的警告仍然有效。要使用项目的配置，请自行运行该工具并[导入其报告](external-issues.html)。

## 先安装依赖

依赖类型的规则需要代码所导入的包的类型。请在安装依赖（`npm ci`、`pnpm install`）**之后**再分析 JavaScript 或 TypeScript 项目：否则每个导入的值都会是 `any` 类型，`ts-no-unsafe-call` 或 `ts-no-unsafe-member-access` 之类的规则会对干净的代码报告成千上万个问题。

ESLint 插件会在分析前检查这一点。如果缺少导入的包或代码所需的类型（Node.js 代码的 `@types/node`、`tsconfig.json` 中的 `types`），它会写出一条列明缺失内容的警告，并跳过那些报告 `any` 类型值的规则（`ts-no-unsafe-*`、`ts-no-redundant-type-constituents`、`ts-restrict-template-expressions` 等）。其他规则照常运行。安装依赖后重新分析，即可恢复这些规则。别名不会被当作包：每个文件都按包含它的最近的 `tsconfig.json` 来判断，并考虑其 `extends` 和 `references` 的内容。

## 其他工具的结果

要导入您已在使用的 linter 的结果（SARIF 或 ESLint JSON），不需要插件：请参阅[外部问题](external-issues.html)。要编写自己的插件，请参阅[编写插件](plugins.html)。
