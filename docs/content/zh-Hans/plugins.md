---
title: 编写插件
description: 编写 Qualis 插件所需的内容和步骤（可以是 JavaScript 模块，也可以是任意语言的程序），以及完整的协议。
source: 3777be7e2f2324a3
---
插件声明它支持的语言和规则，并为每个文件返回问题（语言插件还返回度量）。其他一切（重复检测、覆盖率、测试、新代码、评级、质量门禁、报告）都由核心完成，因此插件可以保持小巧。

> [!TIP]
> 要添加新的编程语言？[语言插件指南](language-plugins.html)是完整的技术契约：每条协议消息、位置、抑制、每个指标的准确定义、错误处理、测试、打包和信任。

## 所需内容

| 要用以下语言编写…… | 您需要 |
|---|---|
| JavaScript 或 TypeScript | Node.js 20.19（要不经编译直接运行 TypeScript 源代码则需 22.18）和 `@qualis/plugin-api` 包，它提供 `definePlugin` 和辅助函数。 |
| 任何其他语言 | 只需一个通过 stdin/stdout 读写 JSON-RPC 2.0 消息的程序，每行一条消息。 |

无论哪种情况，每条规则都至少需要一个指向官方来源的参考资料，以及一个合规示例和一个不合规示例（请参阅[规则需要来源](#rules-need-sources)）。

## 步骤

**第 1 步：选择类型**。*语言插件*按扩展名负责文件并对其进行度量；*规则包*为现有语言插件的文件添加规则。请参阅[下文](#language-plugins-and-rule-packs)。

**第 2 步：跟随教程**。每个教程都从空文件夹开始构建一个完整且经过测试的插件：[使用 TypeScript](plugin-tutorial.html)，或[使用任意语言](process-plugin-tutorial.html)（示例为 Python）。在本仓库之外，请以源代码中的名称安装 API，这样导入无需更改即可工作：`npm install @qualis/plugin-api@npm:{{npm-scope}}/qualis-plugin-api`（来自 npmjs）。

**第 3 步：定义规则并分析每个文件**。返回已启用规则的问题；对于语言插件，还要返回文件的度量（请参阅[契约](#the-contract)）。

**第 4 步：检查并试用**。`qualis plugin check <module>`（或 `qualis plugin check --command <program> [args…]`）会运行每条规则的示例，并根据契约检查每个结果。然后将插件添加到某个仓库 `qualis.config.json` 的 `plugins` 中（请参阅[添加插件](add-plugins.html)），并运行 `qualis rules` 和 `qualis analyze`。

**第 5 步：发布**。在您自己的仓库中发布，例如在 npm 上以 `qualis-plugin-<language>` 发布，或作为针对本仓库 `plugins/<name>` 的拉取请求（请参阅[参与贡献](contributing.html)）。

## 语言插件和规则包

| 种类 | 负责文件 | 返回 | 示例 |
|---|---|---|---|
| `language`（默认） | 是：具有其扩展名的文件 | 问题和度量 | `@qualis/plugin-typescript`, `@qualis/plugin-csharp`、`@qualis/plugin-ruby` |
| `rule-pack` | 否：它接收所列语言的文件，这些文件由语言插件负责 | 仅问题 | `@qualis/plugin-eslint`, `@qualis/plugin-roslyn`, `@qualis/plugin-rubocop`, `@qualis/plugin-brakeman` |

规则包封装现有的分析器（ESLint、Roslyn、Semgrep、团队自己的检查），无需重新实现指标。规则可以声明 `supersedes: ["other-plugin:rule"]`：当它已启用且其规则包成功准备时，被取代的规则不会运行，因此同一问题不会报告两次。当规则包在 `prepare` 中抛出异常时（例如因为项目无法构建），其规则会被跳过并给出警告，被取代的规则照常运行。

## 契约

插件发布一个**清单**（[schema](schemas/plugin-manifest.schema.json)）：

| 字段 | 含义 |
|---|---|
| `apiVersion` | `1`. |
| `kind` | `language`（默认）或 `rule-pack`。 |
| `id` | 小写 id；规则 id 必须以 `id:` 开头。 |
| `name`, `version`, `description` | 显示信息。 |
| `languages` | 语言 id 和文件扩展名（`.py`），小写。 |
| `rules` | 规则定义：id、名称、语言、类型、严重程度、标签、默认状态、修复工作量、描述、理由、示例、参数以及**至少一个参考资料**。 |

对于每个文件，语言插件返回一个**文件分析**（[schema](schemas/file-analysis.schema.json)）；规则包只返回 `issues` 和 `diagnostics`：

| 字段 | 必需 | 含义 |
|---|---|---|
| `issues` | 是 | 规则 id、消息、范围，以及可选的次要位置和工作量。只有已启用的规则可以报告。 |
| `measures` | 是 | `lines`、`ncloc`、`commentLines`、`functions`、`classes`、`statements`、`complexity`、`cognitiveComplexity`，定义见[指标](metrics.html)。 |
| `functions` | 否 | 每个函数的指标；函数统计、热点和可维护性指数需要它们。 |
| `halstead` | 否 | 文件级的 Halstead 计数。 |
| `codeLines` | 否 | 包含代码的行；用于精确度量新代码。 |
| `executableLines` | 否 | 覆盖率工具会计为可执行的行；即覆盖率报告中缺失的文件的待覆盖行。 |
| `cpdTokens` | 否 | 按源代码顺序排列的词法单元及其文本和行，用于重复检测。 |
| `diagnostics` | 否 | 语法错误等警告。 |

## 进程内插件（JavaScript）

一个 npm 包，其默认导出为插件对象或返回插件对象的函数（[教程：TypeScript 插件](plugin-tutorial.html)会构建一个完整的插件）：

```ts title="index.ts"
import { definePlugin, LineIndex, PLUGIN_API_VERSION } from "@qualis/plugin-api";

export default definePlugin({
  apiVersion: PLUGIN_API_VERSION,
  id: "yaml",
  name: "YAML",
  version: "1.0.0",
  languages: [{ id: "yaml", name: "YAML", extensions: [".yml", ".yaml"] }],
  rules: [/* rule definitions with references */],
  analyzeFile({ content, rules }) {
    const lines = new LineIndex(content);
    return {
      issues: [],
      measures: { lines: lines.lineCount, ncloc: 0, commentLines: 0, functions: 0, classes: 0, statements: 0, complexity: 0, cognitiveComplexity: 0 },
    };
  },
});
```

可选的 `prepare({ baseDir, files, options, rules, log })` 在处理文件之前运行一次（`rules` 列出插件已启用的规则；TypeScript 插件在此构建其程序），`dispose()` 在结束时运行一次。`@qualis/plugin-api` 还提供 `HalsteadCounter`、`Suppressions`（`qualis-ignore-*` 指令）和 `LineIndex`。

## 进程外插件（任意语言）

任何可执行文件都可以是插件。宿主用配置的命令启动它，并通过其标准输入和输出使用 **JSON-RPC 2.0** 通信，**每行一条 JSON 消息**（UTF-8，以 `\n` 结尾）。标准错误可自由用于日志。

```json title="qualis.config.json"
{ "plugins": [{ "command": "dotnet", "args": ["tools/MyPlugin.dll"], "options": { "strict": true } }] }
```

| 步骤 | 消息 | 回应 |
|---|---|---|
| 1 | 请求 `initialize` `{ apiVersion: 1, host: { name, version } }` | 清单 |
| 2 | 请求 `prepare` `{ baseDir, files: [{ path, absolutePath, language }], options, rules: [{ id, params }] }` | `null` |
| 3 | 请求 `analyzeFile` `{ file, content, rules: [{ id, params }] }`，每个文件一次 | 文件分析 |
| 4 | 请求 `shutdown` `{}` | `null` |
| 5 | 通知 `exit` | 进程退出 |

插件可以随时发送通知 `log` `{ level: "debug" | "info" | "warning" | "error", message }`；警告和错误会出现在报告的诊断信息中。错误以标准的 JSON-RPC 错误对象回应。请求逐个发送。

```text title="stdin / stdout"
→ {"jsonrpc":"2.0","id":1,"method":"initialize","params":{"apiVersion":1,"host":{"name":"qualis","version":"0.1.0"}}}
← {"jsonrpc":"2.0","id":1,"result":{"apiVersion":1,"id":"python","name":"Python","version":"0.1.0","languages":[…],"rules":[…]}}
→ {"jsonrpc":"2.0","id":2,"method":"prepare","params":{"baseDir":"/repo","files":[…],"options":{}}}
← {"jsonrpc":"2.0","id":2,"result":null}
→ {"jsonrpc":"2.0","id":3,"method":"analyzeFile","params":{"file":{"path":"app.py",…},"content":"…","rules":[{"id":"python:bare-except","params":{}}]}}
← {"jsonrpc":"2.0","id":3,"result":{"issues":[…],"measures":{…}}}
```

宿主根据 schema 验证清单和每个结果，并以明确的错误拒绝无效的回应。时间限制：`initialize` 为 30 秒，`prepare` 为 30 分钟，每次 `analyzeFile` 为 2 分钟，`shutdown` 为 10 秒。

### 在 npm 上发布进程插件

JavaScript 模块可以请求宿主启动一个进程，而不是返回插件对象，这样用其他语言编写的插件就能像任何包一样安装和引用：

```js title="index.js"
import { fileURLToPath } from "node:url";

export default () => ({ command: "dotnet", args: [fileURLToPath(new URL("./bin/MyPlugin.dll", import.meta.url))] });
```

`@qualis/plugin-roslyn` 就是这样工作的：其模块检查是否安装了 .NET 10，并返回其 .NET 辅助程序的命令；否则返回一个替代规则包，在 `prepare` 中说明无法运行的原因。

`@qualis/plugin-rubocop` 和 `@qualis/plugin-brakeman` 留在 Qualis 的进程中，在 `prepare` 中用 `@qualis/plugin-api` 的 `runTool` 运行机器上的程序。它只在 `PATH` 的文件夹中查找该程序，并在插件自己的文件夹中运行：在被分析的项目中，程序可能会读取指定要加载代码的设置。

> [!TIP]
> [教程：用任意语言编写插件](process-plugin-tutorial.html)用 Python 逐条消息地构建一个完整的进程插件。Roslyn 规则包（`plugins/roslyn/dotnet`）是一个用 C# 编写的更大的示例，而 `@qualis/plugin-api` 中的 `runStdioPlugin()` 可以通过同一协议提供任何 JavaScript 插件。

## 规则需要来源

schema 要求每条规则至少有一个参考资料。为了保持目录可信：

- 每条规则都应以该领域权威机构发布的文档为依据：语言或平台的供应商、标准（CWE、ISO、NIST、IETF）或 OWASP。
- 在 `rationale` 中**用自己的话**说明问题，并在 `references` 中链接到确切的章节。如果权威来源定义了格式，却没有说明其中的陷阱（文件格式的规范很少说明重复的键会怎样），请链接到定义了引发该问题的行为的章节，并在 `rationale` 中说明后果。
- 给出一个不合规示例和一个合规示例，并用测试验证前者会触发规则，而后者不会。
- 如果只有人才能判断代码是否有问题，请优先使用安全热点，而不是漏洞。
