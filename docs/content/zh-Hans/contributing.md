---
title: 参与贡献
description: Fork 仓库，从源代码构建，然后提交包含修复、规则、插件或文档的拉取请求。
source: 1c89c29b834b1feb
---
Qualis 是自由的开源软件，采用 Apache License 2.0。欢迎提交 bug 报告、文档、规则和插件。包含风格规则和发布流程的完整指南是 [CONTRIBUTING.md]({{repo-url}}/blob/main/CONTRIBUTING.md)。

## 帮助的方式

- 在 [issues]({{repo-url}}/issues) 中**报告 bug 或建议功能**。误报或漏报也是 bug：请附上规则 id 和一小段代码。
- **改进文档**：页面位于 `docs/content/`，使用 Markdown。
- 为自带的插件**修复 bug 或添加规则**。
- **编写插件**，在这里或在您自己的仓库中：请参阅[编写插件](plugins.html)。

## 从源代码构建

您需要 Node.js 20.19 或更高版本、pnpm 10（`corepack enable` 会安装仓库要求的版本）和 git。.NET SDK 10 是可选的，用于 Roslyn 规则包。

```bash
git clone {{repo-url}}.git qualis
cd qualis
pnpm install
pnpm build
pnpm test
```

要在任何文件夹中将您检出的代码用作 `qualis` 命令：

```bash
npm install --global ./packages/cli
```

npm 会将命令链接到检出的代码：执行 `git pull` 和 `pnpm build` 之后，它就会运行新代码，无需重新安装。如果没有全局安装，请从检出的根目录运行 `pnpm qualis analyze ~/projects/my-app`。`pnpm ui` 会从检出的代码启动 [Qualis UI](ui-install.html#from-the-source-code)。

## 提交拉取请求

**第 1 步**：在 GitHub 上 fork 仓库并克隆您的 fork。

**第 2 步**：从 `main` 创建分支：`git switch -c fix-my-bug`。

**第 3 步**：进行更改，并附上测试和文档。每条规则的不合规示例必须触发该规则，合规示例则不得触发：测试会运行本文档中显示的示例。

**第 4 步**：运行 `pnpm typecheck`、`pnpm check` 和 `pnpm test:coverage`。

**第 5 步**：将分支推送到您的 fork，并针对 [{{repo-url}}]({{repo-url}}) 的 `main` 提交拉取请求。请说明更改了什么以及原因。流水线会运行相同的检查以及 Qualis 对自身代码的质量门禁，但不包括需要 `--trust` 的规则；维护者会进行审查并合并。

提交拉取请求即表示您同意您的贡献以 Apache License 2.0 授权。

## Fork

您可以 fork Qualis，并为您的 fork 取任何名称。再分发的 fork 必须保留 LICENSE 和 NOTICE，其中包括对 Qualis 的署名和项目链接。如果您的 fork 修复了某些问题，回馈一个拉取请求会让所有人受益。
