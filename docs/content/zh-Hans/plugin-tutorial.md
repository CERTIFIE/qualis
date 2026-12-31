---
title: 教程：TypeScript 插件
description: 从一个空文件夹开始，用 TypeScript 编写、测试、检查并发布一个 Qualis 语言插件，附带可用插件的完整代码。
source: cee43cbb412e8051
---
本教程为 Java 的 `.properties` 文件编写一个语言插件，包含两条规则：重复定义的键，以及以空格结尾的值。完成后，您将得到一个可用的插件、它的测试以及一个可以发布的包。本页展示的每个文件都是 Qualis 测试实际运行的代码，因此照原样即可使用。

您需要 Node.js 22.18 或更高版本（它可以像本教程这样直接运行 TypeScript 源码）以及 npm。第 6 步发布的包是 JavaScript，与 Qualis 一样可在 Node.js 20.19 上运行。[语言插件指南](language-plugins.html)是完整的契约；本页只介绍第一个插件所需的部分。

## 1. 创建包

```bash
mkdir qualis-plugin-properties && cd qualis-plugin-properties
npm init -y
npm install @qualis/plugin-api@npm:{{npm-scope}}/qualis-plugin-api
npm install --save-dev vitest
```

API 以它在源码中的名称 `@qualis/plugin-api` 安装，因此下面的导入无需修改即可使用。它是普通依赖，而不是开发依赖：插件在运行时会用到它。它提供契约的类型和几个辅助工具：`definePlugin`、`LineIndex`（行列位置）、`Suppressions`（`qualis-ignore-*` 注释）。

{{include:examples/properties-plugin/package.json}}

编辑 `npm init` 生成的 `package.json`，使其如下所示：`"type": "module"`，并用 `exports` 代替 `main`。`exports` 指向 TypeScript 源码，Node.js 会直接运行它。如需发布，请参阅[第 6 步](#6-publish-it)。

## 2. 描述插件及其规则

插件由它的**清单**（id、名称、版本、它负责的语言以及规则）和宿主调用的函数组成。清单就是下面文件末尾传给 `definePlugin` 的对象。

每条规则都声明它报告什么以及为什么。其中三个字段最重要：

- `references`：问题的至少一个官方来源。这里是 `java.util.Properties.load` 的文档，它说明了文件的读取方式。没有来源的规则会被 schema 拒绝（[规则需要来源](plugins.html#rules-need-sources)）。
- `rationale`：用自己的话描述的问题，而不是从来源复制的内容。
- `noncompliantExample` 和 `compliantExample`：一段会触发规则的代码和一段不会触发的代码。第 4 步的测试和 `qualis plugin check` 都会运行它们。

规则 id 以插件 id 开头（`properties:duplicate-key`）；类型（`bug`、`vulnerability`、`security-hotspot`、`code-smell`）决定问题会拉低哪一项评级（[评级](ratings.html)）。

## 3. 分析一个文件

宿主对每个文件调用一次 `analyzeFile`，传入文件、文件内容和已启用的规则。它返回一个**文件分析**：

- `issues`：每个问题一条，包含规则 id、消息和范围。位置是从 1 开始的行和列，列按 UTF-16 代码单元计数；结束列不包含在内（[位置](language-plugins.html#positions)）。只报告请求中列出的规则。
- `measures`：行数、代码行数、注释行数、函数数、类数、语句数以及两种复杂度，定义见[指标](metrics.html)。注释行只有在包含字母或数字时才计数，因此 `# ----` 不算。`.properties` 文件没有函数，所以大多数值为 0（[没有代码的语言](language-plugins.html#languages-without-code)）。
- `codeLines`：包含代码的行，使 Qualis 可以逐行度量[新代码](new-code.html)。
- `executableLines`：`[]`，因为文件中没有任何内容会执行；如果没有这个字段，带有覆盖率报告的项目会把这些行算作未覆盖。

抑制注释无需额外工作：`Suppressions.parse` 从您传入的注释中读取 `qualis-ignore-line`、`qualis-ignore-next-line` 和 `qualis-ignore-file` 指令（每条注释带有它的行号和文本，包括 `#`），`isSuppressed` 则告诉您某个问题是否已被抑制。

插件只有一个文件。如需拆分，请用 `.ts` 扩展名导入其他文件（`import { RULES } from "./rules.ts"`）：Node.js 会直接运行它们，而第 6 步的 `tsconfig.json` 会把导入改写为 `.js`。

{{include:examples/properties-plugin/src/index.ts}}

## 4. 测试

用每条规则自己的示例以及容易出错的情况来测试它：位置、续行、抑制。`analyzeProperties` 是普通函数，因此测试可以直接调用它。

{{include:examples/properties-plugin/test/plugin.test.ts}}

```bash
npx vitest run
```

## 5. 在项目中试用

在要分析的项目中，在 `qualis.config.json` 里用路径指定插件。路径以 `./` 或 `../` 开头（相对于项目根目录），或者是绝对路径；不带这些前缀的名称则是包名：

```json title="qualis.config.json"
{
  "plugins": [{ "module": "../qualis-plugin-properties/src/index.ts" }]
}
```

```bash
qualis rules            # the two rules of the plugin are listed
qualis analyze --trust  # a plugin named by path is code of the project: Qualis asks before it runs it
```

然后让 Qualis 按照契约检查插件：它会运行每条规则的示例并检查每个结果。`plugin check` 接受路径或包名，并且不经询问就运行插件，因为您指定的是自己的代码。

```bash
qualis plugin check ../qualis-plugin-properties/src/index.ts
```

## 6. 发布

npm 包发布的是 JavaScript：用 `tsc` 编译源码，并让 `exports` 指向编译结果。

```json title="tsconfig.json"
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "outDir": "dist",
    "declaration": true,
    "strict": true,
    "rewriteRelativeImportExtensions": true
  },
  "include": ["src"]
}
```

在 `package.json` 中设置 `"exports": "./dist/index.js"`，添加 `"files": ["dist"]` 和一个 `"build": "tsc"` 脚本，然后运行 `npm publish`。用户安装该包后，在 `plugins` 中用包名指定它（[添加插件](add-plugins.html)）；与 CLI 安装在一起的插件不需要信任。

接下来：用另一种语言编写插件的相同步骤，见[教程：用任意语言编写插件](process-plugin-tutorial.html)。
