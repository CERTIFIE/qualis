---
title: 安装 CLI
description: 从 npm 安装 qualis 命令，可全局安装，也可作为项目的开发依赖。
source: 8a214903d49db179
---
## 要求

- **Node.js 20.19** 或更高版本。
- **git**，用于跳过被忽略的文件并检测新代码。
- **.NET SDK 10**，可选：它启用 [Roslyn 规则包](rules/roslyn.html)，即 Microsoft 的 C# 分析器。没有它也能分析 C#（不需要 .NET）。

## 安装到您的计算机

从 npm 安装 `qualis` 命令：

```bash
npm install --global {{npm-scope}}/qualis{{npm-tag}}
qualis --version
```

包名为 `{{npm-scope}}/qualis`，命令为 `qualis`。不需要 `.npmrc` 或令牌：这些包在 [npmjs](https://www.npmjs.com/package/{{npm-scope}}/qualis) 上是公开的。要更新，再次运行同一命令；要移除：`npm uninstall --global {{npm-scope}}/qualis`。

## 或添加到项目

要让每位开发者和 CI 使用同一版本，请将 Qualis 添加为开发依赖（正式版本使用 `latest` 标签，测试版使用 `beta` 标签）：

```bash tab=npm
npm install --save-dev {{npm-scope}}/qualis{{npm-tag}}
npx qualis analyze
```

```bash tab=pnpm
pnpm add --save-dev {{npm-scope}}/qualis{{npm-tag}}
pnpm qualis analyze
```

## 不使用注册表：下载发布版本

当计算机无法访问 npmjs 时，请从 [GitHub]({{release-url}}) 下载该版本的归档。其中包含 `qualis` 命令及其全部依赖。本文档描述的是 Qualis {{version}}：

{{downloads}}

解压并全局安装：

```bash
tar -xzf qualis-{{version}}.tar.gz
npm install --global ./qualis-{{version}}
qualis --version
```

在 Windows 上，解压 `.zip`，并对解压后的文件夹运行同样的 `npm install --global`。

## 从 GitHub Packages 安装

同样的包也发布在 [GitHub Packages]({{repo-url}}/packages) 上，名为 `{{npm-scope}}/qualis`、`{{npm-scope}}/qualis-core`…… GitHub Packages 对公开的包也要求令牌：创建一个具有 `read:packages` 权限范围的 personal access token (classic)，然后在项目的 `.npmrc`（或 `~/.npmrc`）中告诉 npm `{{npm-scope}}` 包的位置：

```ini title=".npmrc"
{{npm-scope}}:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${GITHUB_TOKEN}
```

作用域这一行让 npm 从 GitHub Packages 获取所有 `{{npm-scope}}` 包；上面的安装命令保持不变。在 GitHub Actions 中，工作流自带的 `GITHUB_TOKEN` 加上 `permissions: packages: read` 就足够了。

## 检查安装

```bash
qualis --version
qualis rules
```

`qualis rules` 列出已配置插件的规则以及每条规则是否启用。如果缺少 Roslyn 规则，请在 C# 项目中运行 `qualis analyze --verbose`：日志会说明规则包被跳过的原因。

下一步：[分析仓库](usage.html)。要从源代码检出运行 Qualis，请参阅[参与贡献](contributing.html#build-from-source)。

## 包

CLI 依赖下面的所有包，因此安装它时也会一并安装。在源代码中它们名为 `@qualis/*`；在 npmjs 和 GitHub Packages 上，它们以 `{{npm-scope}}` 作用域发布，彼此之间的依赖是 npm 别名，因此代码仍然导入 `@qualis/*`。

| 包 | 发布名称 | 用途 |
|---|---|---|
| [`qualis`]({{tree-url}}/packages/cli) | `{{npm-scope}}/qualis`（在 npmjs 上也叫 `qualis`） | 命令行界面；依赖自带的插件。 |
| [`@qualis/core`]({{tree-url}}/packages/core) | `{{npm-scope}}/qualis-core` | 分析引擎，可作为库使用（`Analyzer.analyze()`、`ReportWriter.write()`）。 |
| [`@qualis/schema`]({{tree-url}}/packages/schema) | `{{npm-scope}}/qualis-schema` | 报告、配置和插件协议的 JSON Schema 与 TypeScript 类型。 |
| [`@qualis/plugin-api`]({{tree-url}}/packages/plugin-api) | `{{npm-scope}}/qualis-plugin-api` | 用于[编写插件](plugins.html)的契约和辅助函数。 |
| [`@qualis/plugin-typescript`]({{tree-url}}/plugins/typescript) | `{{npm-scope}}/qualis-plugin-typescript` | TypeScript 和 JavaScript 插件。 |
| [`@qualis/plugin-csharp`]({{tree-url}}/plugins/csharp) | `{{npm-scope}}/qualis-plugin-csharp` | C# 插件（tree-sitter，不需要 .NET）。 |
| [`@qualis/plugin-ruby`]({{tree-url}}/plugins/ruby) | `{{npm-scope}}/qualis-plugin-ruby` | Ruby、ERB 和 Ruby on Rails 插件（tree-sitter，不需要 Ruby）。 |
| [`@qualis/plugin-eslint`]({{tree-url}}/plugins/eslint) | `{{npm-scope}}/qualis-plugin-eslint` | 规则包：ESLint 和 typescript-eslint 的推荐规则。 |
| [`@qualis/plugin-roslyn`]({{tree-url}}/plugins/roslyn) | `{{npm-scope}}/qualis-plugin-roslyn` | 规则包：Microsoft .NET 代码分析规则（CA），由 .NET 辅助程序运行。 |
| [`@qualis/plugin-rubocop`]({{tree-url}}/plugins/rubocop) | `{{npm-scope}}/qualis-plugin-rubocop` | 规则包：RuboCop 的检查，由已安装的 RuboCop 运行。 |
| [`@qualis/plugin-brakeman`]({{tree-url}}/plugins/brakeman) | `{{npm-scope}}/qualis-plugin-brakeman` | 规则包：Brakeman 针对 Ruby on Rails 的安全检查，由已安装的 Brakeman 运行。默认不启用。 |
| [`@qualis/ui`]({{tree-url}}/packages/ui) | `{{npm-scope}}/qualis-ui`, `{{ui-image}}` | [Qualis UI](ui-install.html)，提供 `qualis-ui` 命令，也有容器镜像。它不是 CLI 的依赖：需单独安装。 |
