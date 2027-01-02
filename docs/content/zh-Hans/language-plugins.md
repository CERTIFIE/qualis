---
title: 语言插件指南
description: Qualis 语言插件的完整技术契约，面向要添加新编程语言的作者：协议、清单、规则、问题、位置、抑制、全部指标、错误、测试、打包和信任。
source: 94d3320cba1805f7
---
本指南是为 Qualis 添加编程语言的作者准备的参考。它逐条消息、逐个字段地说明宿主发送什么、语言插件必须回应什么，以及核心如何使用每个值。[编写插件](plugins.html)是简短的介绍；本页则是完整的契约。这里的每项说明都与本版本的宿主代码（[`packages/core/src/plugins`]({{tree-url}}/packages/core/src/plugins)、[`packages/core/src/analyze.ts`]({{tree-url}}/packages/core/src/analyze.ts)）、API 包（[`packages/plugin-api`]({{tree-url}}/packages/plugin-api)）和 schema（[`packages/schema/schemas`]({{tree-url}}/packages/schema/schemas)）一致。

一个正确的语言插件，对它负责的每个文件只返回已启用规则的问题，位置准确，遵守抑制注释，并按照下文的定义返回度量，使您的语言的文件与 TypeScript 或 C# 文件以相同的方式度量。

## 插件做什么，核心做什么

| 插件 | 核心 |
|---|---|
| 声明它的语言 id、文件扩展名和规则（清单）。 | 查找文件，按扩展名把每个文件分配给一个插件，并读取文件（UTF-8，去除 BOM）。 |
| 解析每个文件，并对其运行已启用的规则。 | 决定启用哪些规则，以及它们的参数、严重程度和范围（生产代码或测试代码）。 |
| 应用 `qualis-ignore-*` 抑制注释。 | 丢弃已停用、对该文件排除或不适用于测试代码的规则所产生的问题。 |
| 返回文件和每个函数的度量、Halstead 计数、代码行、可执行行以及用于重复检测的词法单元。 | 计算其余一切：重复、覆盖率、测试、新代码、评级、技术债务、可维护性指数、热点、质量门禁和报告。 |

插件只能看到自己的选项，看不到其他配置，从不读取覆盖率或 git，也从不计算评级。请让它只负责解析和度量。

## 选择传输方式

| | 进程内模块 | 独立进程 |
|---|---|---|
| 编写语言 | JavaScript 或 TypeScript | 任意语言 |
| 运行位置 | 在 Qualis 的 Node.js 进程内 | 作为子进程；通过 stdin/stdout 使用 JSON-RPC 2.0 |
| 入口点 | npm 包的默认导出：一个插件对象，或返回插件对象的函数（可以是异步函数） | 任何可执行文件，用配置的 `command` 和 `args` 启动 |
| 结果验证 | 清单始终验证；文件结果只在使用 `--strict-plugins` 时验证 | 清单和每个结果始终验证 |
| 典型用途 | npm 上可用的解析器（TypeScript 编译器、WebAssembly 版 tree-sitter） | 语言自己的编译器或解析器（C# 用 Roslyn，Python 用 `ast`，Go 用 `go/parser`） |
| 参考实现 | [`plugins/csharp`]({{tree-url}}/plugins/csharp)（tree-sitter）、[`plugins/typescript`]({{tree-url}}/plugins/typescript) | [`plugins/roslyn/dotnet`]({{tree-url}}/plugins/roslyn/dotnet) |

无论哪种方式，都请优先使用语言的官方解析器：度量的质量取决于语法树的质量。能容忍语法错误的解析器（tree-sitter、Roslyn、TypeScript 编译器）使插件即使面对无法编译的文件也能进行度量。

## 生命周期

每次分析都会把每个已配置的插件加载一次，然后：

1. **initialize**（仅限进程插件；模块会被直接读取）：宿主请求清单并进行验证。
2. **prepare**，执行一次，传入分配给该插件的所有文件和已启用的规则。只有当插件在本次分析中至少负责一个文件时才会调用。
3. **analyzeFile**，每个文件一次，**一次只处理一个请求**，文件按找到的顺序排列。不同的插件彼此并行运行，但一个插件绝不会同时收到两个请求。
4. **shutdown**（模块则为 `dispose()`），在结束时执行一次，即使分析失败也会执行。随后进程会收到 `exit` 通知。

可以在请求之间保留状态：在 `prepare` 中建立整个项目的模型（类型、符号表、一次编译），并在每个文件中复用。每次分析都会重新启动插件，因此缓存不需要跨运行保留。对于解决方案（一个文件夹中有多个项目），每个项目都是一次独立的分析，拥有自己的插件实例。

## 进程协议

宿主以工作目录 `cwd`（相对于项目根目录，默认也是项目根目录）和 Qualis 的环境变量加上 `env` 来启动 `command args`。然后它通过子进程的标准流使用 **JSON-RPC 2.0**（[规范](https://www.jsonrpc.org/specification)）通信：

- **stdin 和 stdout 只传输协议消息**：每行一个 JSON 对象，使用 UTF-8，以 `\n` 结尾。不要把 JSON 格式化成多行，也不要向 stdout 写入其他内容：每一行非 JSON 内容都会成为报告诊断中的警告（"wrote a non-JSON line to stdout"）。每条消息之后都要刷新缓冲区。
- **stderr 可以自由使用**，用来写您自己的日志。宿主会保留最后 8 KB，并在进程意外退出时显示。
- 请求 id 是由宿主选择的整数。用相同的 `id` 回应每个请求，附带 `result` 或 `error` 之一，绝不能两者都有。
- 忽略您不认识的通知（没有 `id` 的消息）；对未知的请求用错误 `-32601`（找不到方法）回应。

### initialize

```json title="request"
{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"apiVersion":1,"host":{"name":"qualis","version":"0.1.1"}}}
```

| 参数 | 类型 | 含义 |
|---|---|---|
| `apiVersion` | `1` | 宿主使用的契约版本。如果您没有实现该版本，请用错误 `-32602`（参数无效）和清楚的消息回应。 |
| `host.name`, `host.version` | 字符串 | 仅用于您的日志。 |

**结果**：清单（参见[清单](#the-manifest)）。超时：30 秒。清单无效时，分析会停止并报错，列出违反 schema 的内容。

### prepare

```json title="request"
{"jsonrpc":"2.0","id":2,"method":"prepare","params":{"baseDir":"/work/repo","files":[{"path":"src/app.py","absolutePath":"/work/repo/src/app.py","language":"python"}],"options":{"strict":true},"rules":[{"id":"python:bare-except","params":{}}]}}
```

| 参数 | 类型 | 含义 |
|---|---|---|
| `baseDir` | 字符串 | 项目根目录的绝对路径。 |
| `files[]` | `{ path, absolutePath, language }` | 本次分析中分配给该插件的所有文件。`path` 相对于 `baseDir`，使用正斜杠；它是文件在报告中的标识。`language` 是您的语言 id 之一。 |
| `options` | 对象 | `qualis.config.json` 中该插件条目的 `options`，保持原样（没有时为 `{}`）。请自行验证。 |
| `rules[]` | `{ id, params }` | 本次分析中启用的该插件的规则（与每次 `analyzeFile` 收到的列表相同）。 |

**结果**：`null`。超时：30 分钟，供需要构建或还原项目的插件使用。请把 `prepare` 用于整个项目的工作，绝不要用于会让用户等待两次的逐个文件的工作。

### analyzeFile

```json title="request"
{"jsonrpc":"2.0","id":3,"method":"analyzeFile","params":{"file":{"path":"src/app.py","absolutePath":"/work/repo/src/app.py","language":"python"},"content":"def f(x):\n    ...\n","rules":[{"id":"python:bare-except","params":{}}]}}
```

| 参数 | 类型 | 含义 |
|---|---|---|
| `file` | `{ path, absolutePath, language }` | 与 `prepare` 相同。 |
| `content` | 字符串 | 以 UTF-8 解码的文件文本，不含字节顺序标记。请分析这个字符串，而不是磁盘上的文件：您返回的每个位置都是针对它的。 |
| `rules[]` | `{ id, params }` | 已启用的规则及其实际参数：每个已声明的参数都存在；如果配置中的值符合声明的类型，就使用该值，否则使用默认值。 |

**结果**：文件分析（参见[文件分析](#the-file-analysis)）。超时：每个文件 2 分钟。大于 2 MB 的文件绝不会发送（核心会把它们当作生成的或压缩过的代码跳过）。

### shutdown 和 exit

`shutdown`（参数 `{}`，超时 10 秒）要求插件释放资源；请回应 `null`。随后是 `exit` 通知：请结束进程。如果 2 秒后仍未退出，宿主会强制终止它。

### log（插件 → 宿主）

```json title="notification"
{"jsonrpc":"2.0","method":"log","params":{"level":"warning","message":"pyproject.toml not found: using Python 3.12 grammar"}}
```

可以随时发送。`warning` 和 `error` 会成为报告中归属于您的插件 id 的诊断；`debug` 和 `info` 只在使用 `qualis analyze --verbose` 时打印。如果问题与某个文件有关，最好在该文件的结果中添加 `diagnostics` 条目：它带有文件路径。

### 错误

用标准的 JSON-RPC 错误对象回应失败的请求；宿主会向用户显示 `message`，因此请写得具体。

| 代码 | 用途 |
|---|---|
| `-32700` | 某一行不是有效的 JSON（用 `id: null` 回应）。 |
| `-32601` | 未知的方法。 |
| `-32602` | 参数无效，例如不支持的 `apiVersion` 或无效的 `options`。 |
| `-32603` | 任何其他失败。 |

### 一次完整的交换

```text title="stdin / stdout"
→ {"jsonrpc":"2.0","id":1,"method":"initialize","params":{"apiVersion":1,"host":{"name":"qualis","version":"0.1.1"}}}
← {"jsonrpc":"2.0","id":1,"result":{"apiVersion":1,"id":"python","name":"Python","version":"0.1.0","languages":[{"id":"python","name":"Python","extensions":[".py"]}],"rules":[…]}}
→ {"jsonrpc":"2.0","id":2,"method":"prepare","params":{"baseDir":"/work/repo","files":[…],"options":{},"rules":[{"id":"python:bare-except","params":{}}]}}
← {"jsonrpc":"2.0","id":2,"result":null}
→ {"jsonrpc":"2.0","id":3,"method":"analyzeFile","params":{"file":{…},"content":"…","rules":[…]}}
← {"jsonrpc":"2.0","method":"log","params":{"level":"debug","message":"parsed src/app.py in 4 ms"}}
← {"jsonrpc":"2.0","id":3,"result":{"issues":[…],"measures":{…},"functions":[…],"halstead":{…},"codeLines":[…],"executableLines":[…],"cpdTokens":[…]}}
→ {"jsonrpc":"2.0","id":4,"method":"shutdown","params":{}}
← {"jsonrpc":"2.0","id":4,"result":null}
→ {"jsonrpc":"2.0","method":"exit"}
```

`@qualis/plugin-api` 的 `runStdioPlugin(plugin)`（[`packages/plugin-api/src/stdio.ts`]({{tree-url}}/packages/plugin-api/src/stdio.ts)）是插件端的参考实现，共 90 行；[`plugins/roslyn/dotnet/Qualis.Roslyn/PluginServer.cs`]({{tree-url}}/plugins/roslyn/dotnet/Qualis.Roslyn/PluginServer.cs) 是用 C# 编写的同一个循环。

## API 包

`@qualis/plugin-api` 包含契约的类型，以及进程内插件使用的辅助工具：

| 导出 | 说明 |
|---|---|
| `definePlugin`, `defineRule`, `PLUGIN_API_VERSION` | 为插件对象（语言插件或规则包）和规则定义提供类型；API 版本为 `1`。 |
| `PluginManifest`, `RuleDefinition`, `Reference`, `RuleParameter`, `LanguageDescriptor` | 清单及其组成部分。 |
| `AnalyzeFileRequest`, `PrepareContext`, `EnabledRule` | `analyzeFile` 和 `prepare` 收到的内容。 |
| `FileAnalysis`, `RulePackAnalysis`, `FileMeasures`, `PluginIssue`, `TextRange`, `SecondaryLocation`, `PluginDiagnostic`, `FunctionMetrics`, `HalsteadCounts`, `CpdToken` | 它们返回的内容。 |
| `LineIndex` | 按照[行约定](#positions)，把文本中的偏移量转换为行列位置。 |
| `Suppressions`, `CommentInfo` | 文件注释中的抑制指令。 |
| `HalsteadCounter` | 统计 Halstead 度量所需的运算符和操作数。 |
| `runStdioPlugin` | 通过进程协议提供一个插件对象。 |

## 进程内接口

模块的默认导出是一个插件对象，或返回插件对象的函数（该函数不接收参数；选项在 `prepare` 中传入）。该对象由清单加上三个方法组成；类型来自 `@qualis/plugin-api`：

```ts title="src/index.ts"
import { definePlugin, LineIndex, PLUGIN_API_VERSION, Suppressions, type FileAnalysis } from "@qualis/plugin-api";
import { RULES } from "./rules.js";

export default async function createPlugin() {
  const parser = await loadParser(); // once per process
  return definePlugin({
    apiVersion: PLUGIN_API_VERSION,
    id: "go",
    name: "Go",
    version: "1.0.0",
    languages: [{ id: "go", name: "Go", extensions: [".go"] }],
    rules: RULES.map((r) => r.definition),
    prepare({ baseDir, files, options, rules, log }) {
      // project-wide work; throw to report that the plugin cannot run
    },
    analyzeFile({ file, content, rules }): FileAnalysis {
      const tree = parser.parse(content);
      const lines = new LineIndex(content);
      // … issues, measures, functions, halstead, codeLines, executableLines, cpdTokens
    },
    dispose() {
      parser.delete();
    },
  });
}
```

`prepare` 和 `analyzeFile` 可以是同步的，也可以返回 promise。`prepare` 中的 `log.log(level, message)` 与 `log` 通知的行为相同。模块也可以返回 `{ command, args, env }`，从而作为进程启动（参见[打包](#packaging)）。

## 清单

Schema：[`plugin-manifest.schema.json`](schemas/plugin-manifest.schema.json)。宿主在加载插件时进行验证，只要有任何违反之处就会拒绝该插件。

| 字段 | 必需 | 规则 |
|---|---|---|
| `apiVersion` | 是 | `1`. |
| `kind` | 否 | `language`（默认）或 `rule-pack`。本指南介绍的是 `language`。 |
| `id` | 是 | `^[a-z][a-z0-9-]*$`，例如 `go`、`python`、`kotlin`。它是每个规则 id 的前缀，并在报告中标识该插件。加载两个 id 相同的插件会使分析停止。 |
| `name` | 是 | 显示名称：`Go`。 |
| `version` | 是 | 插件版本（建议使用 semver），记录在报告的 `tool.plugins` 中。 |
| `description`, `homepage` | 否 | 显示信息。 |
| `languages[]` | 是，至少一个 | `{ id, name, extensions }`。`id` 须符合 `^[a-z][a-z0-9+#.-]*$`；`extensions` 使用小写，并以点开头（`^\.[a-z0-9.+-]+$`）。 |
| `rules[]` | 是（可以为空） | 规则定义（参见[规则](#rules)）。每个 id 都必须以 `<plugin id>:` 开头，并且唯一。 |

**文件如何分配**。核心把每个文件路径转换为小写，并采用其结尾所匹配的**最长**已注册扩展名，因此 `.d.ts` 可以与 `.ts` 分开认领，而 `App.GO` 属于 `.go`。如果两个语言插件认领同一个扩展名，则归配置中排在前面的那个，报告会收到一条警告。请谨慎选择语言 id：规则包按语言 id 选择文件，因此对于将来为它添加规则的每个插件来说，`go` 都应该表示 Go。文件只能按扩展名认领：名称恰好等于某个扩展名的文件（`.env`）会被包括在内，但目前无法认领没有共同扩展名的名称（`Dockerfile`、`.env.local`）。

## 规则

Schema：[`common.schema.json`](schemas/common.schema.json) 中的 `RuleDefinition`。规则的元数据就是用户在 `qualis rules`、报告和规则目录中读到的内容，因此它是产品的一部分，而不是装饰。

| 字段 | 必需 | 含义 |
|---|---|---|
| `id` | 是 | `<plugin id>:<rule name>`，须符合 `^[a-z][a-z0-9-]*:[a-z0-9][a-z0-9-]*$`，例如 `go:unchecked-error`。绝不要重命名已发布的 id：配置和抑制注释都会引用它。 |
| `name` | 是 | 一句陈述期望的话："Errors returned by functions should be checked"。 |
| `languages` | 是 | 规则适用的语言 id。**宿主不会按此字段过滤**：支持多种语言的插件对每个文件都会收到相同的已启用规则，必须自行跳过不适用于 `file.language` 的规则。 |
| `type` | 是 | `bug`（可靠性）、`vulnerability`（安全性）、`security-hotspot`（必须由人审查的安全相关代码）或 `code-smell`（可维护性）。类型决定问题影响哪一项评级，以及是否计入技术债务（只有代码异味计入）。 |
| `severity` | 是 | `blocker`、`critical`、`major`、`minor`、`info`。bug 中最高的严重程度决定可靠性评级（blocker 为 E，critical 为 D，major 为 C，minor 为 B，info 为 A），漏洞与安全性同理；只要有一个 blocker，默认的质量门禁就不通过。用户可以覆盖它。 |
| `tags` | 是（可以为空） | 小写关键字；如果有对应的 CWE，请包含它（`cwe-396`）。 |
| `enabledByDefault` | 是 | `true` 用于误报很少、每个项目都应遵守的规则；`false` 用于带有主观倾向或产生大量问题的规则。 |
| `effortMinutes` | 是 | 修复一个问题的典型时间。对代码异味而言，它就是技术债务，决定可维护性评级。当工作量取决于具体情况时（例如与函数超出阈值的程度成正比），问题可以带有自己的 `effortMinutes`。 |
| `scope` | 否 | `main`（生产代码）、`test` 或 `all`。默认值：bug 为 `all`，其他类型为 `main`。由核心应用；插件像分析其他文件一样分析测试文件。 |
| `description` | 是 | 用一两句话说明规则报告什么。 |
| `rationale` | 是 | 说明为什么重要，**用自己的话**，并与参考资料一致。 |
| `exceptions` | 否 | 规则有意不报告的情况。 |
| `noncompliantExample`, `compliantExample` | 否，但应当提供 | 用插件的语言编写的完整、可解析的代码片段。您的测试必须验证前者会触发规则，而后者不会。 |
| `params[]` | 否 | `{ name, description, type, default }`；`name` 须符合 `^[a-zA-Z][a-zA-Z0-9]*$`，`type` 为 `integer`、`number`、`string` 或 `boolean`。核心会检查配置值的类型，如果不符，则给出警告并改用默认值。 |
| `references[]` | 是，至少一个 | `{ publisher, id?, title, url }`，`url` 必须以 `https://` 开头。 |
| `supersedes[]` | 否 | 该规则运行时所取代的规则 id。用于规则包（参见[编写插件](plugins.html#language-plugins-and-rule-packs)）。 |

### 参考资料

每条规则至少引用一个由该领域权威发布的来源，并链接到确切的章节：

- 语言规范或供应商文档（Go 规范、Python Language Reference 和 PEP、Microsoft Learn、docs.oracle.com）；
- 标准：MITRE CWE、ISO/IEC 5055（OMG ASCQM）、NIST、IETF RFC，安全方面则有 OWASP 速查表；
- 指标的原始论文（圈复杂度为 McCabe，认知复杂度为 Campbell）。

不要把博客、问答网站或竞争分析器的文档当作权威来源引用，也不要从中复制文字：理由请自己撰写。如果只有人才能判断代码是否可被利用，请优先使用 `security-hotspot`，而不是 `vulnerability`。请把插件的参考资料集中在一个模块中（以 [`plugins/csharp/src/references.ts`]({{tree-url}}/plugins/csharp/src/references.ts) 为范例），并逐个打开 URL 检查一次。

### 关于指标的规则

判断指标的规则（函数复杂度、参数个数、文件长度）读取的就是您在 `functions` 和 `measures` 中返回的值，并用一个参数作为阈值。请使用内置插件的默认值，使各种语言得到同等的评判：每个函数的认知复杂度超过 15（默认启用）、圈复杂度超过 10（NIST SP 500-235，默认停用）、参数超过 7 个（ISO/IEC 5055）。

## 文件分析

Schema：[`file-analysis.schema.json`](schemas/file-analysis.schema.json)。

| 字段 | 必需 | 核心用它来 |
|---|---|---|
| `issues` | 是 | 问题、评级、技术债务、新代码的问题。 |
| `measures` | 是 | 文件和项目的规模、复杂度与注释度量。 |
| `functions` | 否，但应当提供 | 函数统计、复杂度分布、热点、可维护性指数。 |
| `halstead` | 否，但应当提供 | 文件和项目的 Halstead 容量、工作量和预计 bug 数。 |
| `codeLines` | 否，但应当提供 | 新代码的代码行；覆盖率报告中缺失的文件的待覆盖行。 |
| `executableLines` | 否 | 覆盖率报告中缺失的文件的待覆盖行。 |
| `cpdTokens` | 否，但应当提供 | 重复检测。 |
| `diagnostics` | 否 | 在报告中随文件显示的警告。 |

缺少字段与字段为空并不相同：没有 `functions`，文件就不会为函数统计提供数据；没有 `cpdTokens`，文件就永远不会参与重复比较；没有 `codeLines`，核心会退而使用非空行，从而错误地把注释行算入新代码。完整的语言插件会返回所有这些字段。

### 位置

契约中的每个位置都遵循 [`common.schema.json`](schemas/common.schema.json) 的 `TextRange`：

| 属性 | 约定 |
|---|---|
| 行数 | 从 1 开始。 |
| 列 | 从 1 开始，按 **UTF-16 代码单元**计数（与 JavaScript 字符串、LSP 和 SARIF 相同）。 |
| `endColumn` | **不包含**：最后一个字符之后的那一列。位于第 5 列的单字符词法单元为 `startColumn: 5, endColumn: 6`。 |
| 换行符 | `\r\n`、`\n` 和 `\r`，仅限这些。末尾的换行符不会开始新的一行。 |
| 边界 | 在 `content` 之内；允许空范围（`end` = `start`），但不允许 `end` 在 `start` 之前。 |

如果您的解析器采用其他计数方式，请仔细转换：

| 解析器给出 | 转换为 UTF-16 列 |
|---|---|
| UTF-8 字节（Python 的 `ast.col_offset`，从 0 开始；Go 的 `token.Position.Column`，从 1 开始；tree-sitter 的 C、Rust 和 Go 绑定，从 0 开始） | 取得行内从 0 开始的字节偏移量，解码这段前缀，再统计 UTF-16 单元数：在 Python 中为 `len(line_bytes[:offset].decode("utf-8").encode("utf-16-le")) // 2 + 1`。 |
| 码点（Python 字符串、Rust 的 `char`） | 大于 U+FFFF 的字符要计两次。 |
| 从 0 开始的列 | 加 1。 |

还要注意行的拆分方式：Python 的 `str.splitlines()` 还会在 `\v`、`\f`、`\x1c`–`\x1e`、`\x85`、U+2028 和 U+2029 处拆分，因此返回的行数可能多于 Qualis 统计的行数；请改为按 `\r\n|\r|\n` 拆分。在 JavaScript 中，`@qualis/plugin-api` 的 `LineIndex` 正好实现了这些约定（`range(startOffset, endOffset)`、`position(offset)`、`lineText(line)`、`lineCount`）。

错误的位置并不只是外观问题：核心根据 `startLine` 判断问题是否属于新代码，在 UI 和 SARIF 中突出显示 `range`，并从问题第一行的文本推导出问题的稳定 id。

### 问题

```json
{
  "ruleId": "go:unchecked-error",
  "message": "Check the error returned by \"os.Remove\".",
  "range": { "startLine": 12, "startColumn": 2, "endLine": 12, "endColumn": 22 },
  "secondaryLocations": [{ "range": { "startLine": 8, "startColumn": 6, "endLine": 8, "endColumn": 9 }, "message": "declared here" }],
  "effortMinutes": 5
}
```

| 字段 | 规则 |
|---|---|
| `ruleId` | **您自己的**规则 id 之一，并且在请求中已启用。未知、已停用或属于他人的规则所产生的问题会被丢弃，并在诊断中给出警告。 |
| `message` | 用祈使句说明这一处应当修改什么，并指出具体元素（"Check the error returned by …"）。不要只是重复规则名称。 |
| `range` | 能够标识问题的最小范围：调用、条件、函数名称，而不是整个函数体。 |
| `secondaryLocations` | **同一文件**中有助于解释问题的其他位置，每个位置都可以附带一条消息。 |
| `effortMinutes` | 覆盖规则为这一处设定的工作量。 |

Schema 禁止问题带有任何其他属性。每个问题只报告一次；如果您的两条规则会报告同一件事，请让其中一条不再报告。

**稳定的 id**。核心为每个问题生成一个 id，它由规则 id、文件路径、问题第一行去除首尾空白后的文本，以及它在相同行的相同问题中的序号推导而来。移动代码时 id 保持不变，因此只要插件继续在同一行代码上报告该问题，UI 和历史记录就能在多次分析之间跟踪它。

**范围和排除由核心负责**。请为每个文件（包括测试文件）返回每条已启用规则的问题：核心会丢弃超出规则 `scope` 的问题，以及用户为该规则排除的文件中的问题。

### 抑制注释

用户通过注释来抑制问题。**由插件而不是核心应用它们**。语法在每种语言中都相同，写在该语言的注释里：

| 指令 | 抑制的内容 |
|---|---|
| `qualis-ignore-line [ruleId, …] [-- reason]` | `startLine` 为注释开始所在行的问题。 |
| `qualis-ignore-next-line [ruleId, …] [-- reason]` | `startLine` 为注释结束所在行的下一行的问题。 |
| `qualis-ignore-file [ruleId, …] [-- reason]` | 文件中任何位置的问题。 |

如果没有规则 id，指令适用于所有规则。规则 id 通过可选的 `--` 之前的模式 `[a-z][a-z0-9-]*:[a-z0-9][a-z0-9-]*` 来识别，其后的内容都是自由填写的原因；id 与原因之间可以用空格或逗号分隔。指令可以出现在注释中的任何位置，包括块注释，但绝不会在字符串中识别。同一行的多条指令会累加。

```go title="example.go"
// qualis-ignore-next-line go:unchecked-error -- best effort cleanup
os.Remove(tmp)
os.Remove(lock) // qualis-ignore-line
```

在 JavaScript 中，把每条注释（包括代码行末尾的注释）收集为 `{ startLine, endLine, text }`，其中 `text` 是注释的原文，包括它的标记（`#`、`//`、`/* */`），并在添加问题之前调用 `Suppressions.parse(comments).isSuppressed(ruleId, range.startLine)`。在其他语言中，请实现表中的语法：在注释文本中查找 `qualis-ignore-(file|line|next-line)`，取其后直到注释结束或 `--` 为止的内容，在每个不能属于规则 id 的字符处（除 `a-z`、`0-9`、`:` 和 `-` 以外的任何字符）拆分，并保留符合规则 id 模式的词；如果没有，则表示所有规则。

### 文件的度量

全部八个值都是必需的，并且是非负整数。它们遵循[指标](metrics.html)中的定义；下面是实现时需要的细节。

| 度量 | 定义 |
|---|---|
| `lines` | 物理行数，遵循[行约定](#positions)。空文件：0。`"a\n"`：1。`"a\nb"`：2。 |
| `ncloc` | 至少包含一个非注释词法单元字符的行。跨多行的词法单元（多行字符串）在其有非空白文本的每一行都计数。空白行、只有注释的行，以及只包含多行词法单元中空白字符的行都不计入。 |
| `commentLines` | 注释文本中至少有一个字母或数字（Unicode 类别 L 和 N）的行。单独的 `/*`、`*/`、`//` 和 `// ------` 不计入。块注释的每一行都单独判断。既有代码又有注释的行同时计入 `ncloc` 和 `commentLines`。文档注释也是注释。 |
| `functions` | **带有函数体**的类函数元素数量：函数、方法、构造函数和析构函数、属性访问器、运算符、局部函数和嵌套函数、lambda 和匿名函数。没有函数体的抽象声明和接口声明不计入。返回 `functions` 时，必须等于 `functions.length`。 |
| `classes` | 包含状态和行为的类及其等价物（类、结构体、记录；Go 的 struct 类型、带有 impl 块的 Rust 结构体和枚举、Python 类）。接口、trait、协议和类型别名不计入。请在插件的 README 中说明您为该语言所做的选择。 |
| `statements` | 可执行语句和局部变量声明。代码块、空语句和嵌套函数声明不计入。 |
| `complexity` | 文件的圈复杂度：**每个函数的 `complexity` 之和**（包括嵌套函数，每个函数只计自己的判定点）**加上所有函数之外的判定点**。 |
| `cognitiveComplexity` | 文件的认知复杂度：**仅对顶层函数求和**（函数的值已经包含其中嵌套的函数）**加上所有函数之外的代码的增量**。 |

### 没有代码的语言

配置语言或数据语言（`.properties`、`.env`、CSV、YAML）没有函数、类或判定。请返回：

- `functions`、`classes`、`complexity`、`cognitiveComplexity`：0，并且不返回 `functions` 或 `halstead` 字段；
- `ncloc` 和 `codeLines`：包含条目（一个键及其值、一条记录）的行，包括跨多行的值的续行；
- `statements`：每个条目一条；
- `executableLines`：`[]`。文件中没有任何内容会执行，因此没有需要覆盖的内容。如果没有这个字段，导入覆盖率报告的项目会把文件的每一行代码都算作未覆盖；
- `cpdTokens`：仅当该语言中重复的代码块值得作为重复报告时才返回；否则请省略。

### 函数

`measures.functions` 中计入的每个类函数元素对应一个条目，包括嵌套的元素，按源码顺序排列：

| 字段 | 定义 |
|---|---|
| `name` | 开发者会搜索的名称。方法带上其类型：`Type.Method`；访问器写成 `Property.get` / `Property.set`；构造函数用类型名称；匿名函数写成 `<lambda>`；嵌套函数用它们自己的名称。 |
| `kind` | `function`（独立函数）、`method`、`constructor`（构造函数和析构函数）、`accessor`（getter、setter、属性体）、`lambda`（lambda、闭包、匿名函数）、`local-function`（在另一个函数内声明的具名函数）。 |
| `range` | 整个声明，包括签名和函数体。 |
| `ncloc` | `range` 内的代码行数（与 `ncloc` 相同），包括嵌套函数。 |
| `parameters` | 已声明的参数，可变参数只计一次；不包括接收者和隐式的 `this`/`self`（Python 的 `self` 和 `cls` 虽然会写出来，但属于接收者：请排除）。带有隐式参数的 lambda 计为 1。 |
| `complexity` | 圈复杂度：1 + 函数自身函数体中的判定点，**不包括**嵌套函数内的判定点。 |
| `cognitiveComplexity` | 认知复杂度，**包括**嵌套函数和 lambda 的结构（及其嵌套增量）。 |
| `maxNestingDepth` | 函数体中 `if`、循环、`switch`/`match` 和 `try` 的最大嵌套深度（函数体本身深度为 0；`else if` 链算作一层；不进入嵌套函数）。 |
| `halstead` | `range` 内词法单元的 Halstead 计数（包括嵌套函数）。计算函数的可维护性指数时需要。 |

圈复杂度（不包括嵌套函数）与认知复杂度（包括嵌套函数）之间的不对称是有意为之：McCabe 就是这样按例程计算路径的，Campbell 就是这样度量读者必须记住的内容的，内置插件也是这样做的。请遵循这一做法，使总计和热点可以在不同语言之间比较。

### 圈复杂度

1 + 每个判定点加一。请把您的语言的每种结构对应到下面的列表，并在插件的 README 中记录结果：

| 计 +1 | 示例 |
|---|---|
| 条件语句或条件表达式 | `if`、`elif`/`else if`（每一个）、三元运算符 `?:`、条件表达式（`a if c else b`）、`guard` |
| 循环 | `for`、`foreach`、`for … in`、`while`、`do … while`、`loop`、推导式的 `for` 及其每个 `if` 过滤条件 |
| 按值选择的每个分支 | 每个 `case` 标签、`switch`/`match` 表达式的每个分支；不包括 `default` 或兜底分支（`_`、`else`） |
| 异常处理程序 | 每个 `catch`/`except`/`rescue` |
| 短路运算符 | 每个 `&&`、`\|\|`、`and`、`or`、`??`，以及赋值 `&&=`、`\|\|=`、`??=` |

不计入：`else`、`default`、`finally`、`try`、`return`、`break`、`continue`、`goto`、普通的 `?.`。内置插件测试中的参考示例就是验收标准：在 C# 中，`if (x > 0) … else if (x < 0 && a && b || c) … return y ?? 2;` 的复杂度为 7。

### 认知复杂度

请实现 G. Ann Campbell 的规范（[Cognitive Complexity: An Overview and Evaluation](https://doi.org/10.1145/3194164.3194186)，TechDebt 2018）：

| 规则 | 细节 |
|---|---|
| **结构增量 +1，再加当前嵌套层级** | `if`、三元运算符、`switch`/`match`（整条语句计一次，而不是每个分支一次）、每个循环、每个 `catch`。 |
| **混合增量 +1，不加嵌套附加值** | `else if`/`elif` 和 `else`。 |
| **基本增量 +1** | `goto`、跳转到标签的 `break`/`continue`、每个**相同逻辑运算符的序列**（`a && b && c` 为 +1；`a && b \|\| c` 为 +2；括号不会分隔序列）、函数对自身的每次直接**递归调用**。 |
| **嵌套层级增加** | 在上述结构的主体内，以及在嵌套函数和 lambda 内：它们的结构会以多出的这一层计入外层函数。 |
| **不计** | `?.`、`??`、`try` 和 `finally` 块、`return`、不带标签的提前 `break`/`continue`、普通的语句序列。 |

来自白皮书和 C# 测试（[`plugins/csharp/test/metrics.test.ts`]({{tree-url}}/plugins/csharp/test/metrics.test.ts)）的验收示例：`sumOfPrimes`（两个嵌套循环、一个 `if`、一个带标签的 `continue`）为 7，`getWords`（有四个分支的 `switch`）为 1，上文的 `if / else if (… && && ||) / else` 函数为 5。请把这些示例移植到您的语言，并验证插件返回相同的数值。

### Halstead 计数

```json
{ "distinctOperators": 18, "distinctOperands": 25, "totalOperators": 74, "totalOperands": 61 }
```

按顺序遍历文件（或函数的 `range`）中的词法单元，跳过注释和空白：

- **操作数**：标识符、字面量（数字、字符串、字符；普通字符串字面量是一个操作数，而插值字符串中的表达式作为各自的词法单元计数），以及表示值的关键字：`this`、`self`、`super`、`base`、`true`、`false`、`null`、`nil`、`None`。
- **运算符**：所有其他词法单元：关键字（`if`、`return`、`func`）、运算符、标点、左括号。
- **右括号** `)`、`]`、`}` 会被跳过：一对括号只通过左括号计一次。
- 不同项的计数比较的是词法单元的**文本**：使用三次的 `x` 是 1 个不同的操作数，总数为 3。

核心据此推导词汇量、长度、容量、难度、工作量、时间和预计 bug 数，以及每个带有 `halstead` 的函数的可维护性指数（根据其容量、`complexity` 和 `ncloc`）。计数由 `@qualis/plugin-api` 中的 `HalsteadCounter` 完成。

### 代码行和可执行行

| 字段 | 内容 |
|---|---|
| `codeLines` | 构成 `ncloc` 的行号，按顺序排列，因此 `codeLines.length` 等于 `ncloc`。 |
| `executableLines` | 该语言的覆盖率工具会插桩的行：语句、工具会计入的函数体定界符、字段和属性的初始化器。没有代码的声明（接口、类型别名、抽象成员、导入）没有这样的行。只包含声明的文件返回 `[]`。 |

当项目有覆盖率报告，并且用户保留 `coverage.missingFiles: "uncovered"`（默认值）时，所有报告中都没有的源文件会把它的 `executableLines` 算作未覆盖（如果没有 `executableLines`，则使用 `codeLines`）。只返回该语言的覆盖率工具真正计入的行，能让包含未测试文件的项目得到公平的覆盖率。

### 用于重复检测的词法单元

```json
[{ "image": "func", "startLine": 3, "endLine": 3 }, { "image": "Load", "startLine": 3, "endLine": 3 }, { "image": "(", "startLine": 3, "endLine": 3 }]
```

核心对所有生产文件中 `duplication.minTokens` 个词法单元（默认 100）的窗口计算哈希，以查找第 1 类克隆（忽略排版和注释后完全相同的词法单元序列）；如果代码块还跨越了 `duplication.minLines` 行（默认 10），就会被报告。参见[重复](duplications.html)。插件提供词法单元流：

- 按**源码顺序**排列的每个词法单元，`image` 为其准确文本，并带有开始和结束的行；
- **没有**注释，也没有空白；
- **不含**该语言的导入声明（`import`、`using`、`package`、`#include`、顶层的 `require`、`use`）：相似的导入列表不是重复；
- 不要重命名标识符，也不要规范化字面量：核心只报告完全相同的副本，两个文件对相同的代码必须给出相同的文本。

### 诊断

`{ level: "error" | "warning" | "info", message }`，在报告中与文件路径一起显示。如果文件有语法错误，结果可能不完整，请使用警告（"Syntax error near line 42; results for this file may be incomplete."）；如果只有一条规则在该文件上失败，而其余分析有效，请使用错误。

## 不变量

宿主验证的是 schema，而不是含义。请在您自己的测试中检查以下内容：

| 不变量 | 原因 |
|---|---|
| `ncloc ≤ lines`, `commentLines ≤ lines` | 否则密度会超过 100 %。 |
| `codeLines.length == ncloc`，每个值都在 `1..lines` 之内 | 新代码的规模和覆盖率根据 `codeLines` 计算。 |
| `executableLines ⊆ codeLines` | 没有代码的行无法执行。 |
| `functions.length == measures.functions` | 总计与平均值一致。 |
| `complexity` == Σ `functions[].complexity` + 函数之外的判定 | 文件的总计不会重复计算。 |
| `functions[].complexity ≥ 1`, `cognitiveComplexity ≥ 0` | 每个函数至少有一条路径。 |
| 范围在内容之内，`start ≤ end` | 文件之外的问题不会显示，或者会落在错误的代码上。 |
| 每个问题的 `ruleId` 都在请求的 `rules` 中，并且未被抑制 | 否则会被丢弃并给出警告，或者已抑制的问题会再次出现。 |
| 相同的内容 → 相同的结果 | 分析结果会随时间进行比较；不要依赖时间、随机数或遍历顺序。 |

## 失败以及用户看到的内容

| 发生的情况 | 效果 |
|---|---|
| 清单无效、不支持的 `apiVersion`、规则 id 重复、两个插件的 id 相同 | 分析停止并报错（退出代码 2）。 |
| 命令无法启动 | 分析停止："Cannot start plugin …"。 |
| `prepare` 抛出异常或以错误回应 | 错误诊断；**该插件的任何文件都不会被分析**。 |
| `analyzeFile` 抛出异常、以错误回应、超时或返回无效结果 | 该文件产生错误诊断，并且**该文件会完全从报告中排除**：没有问题，也没有度量。分析继续进行，其退出代码不变。 |
| 进程退出或崩溃 | 当前和之后的每个请求都会失败：插件剩余的所有文件都会被排除，每个文件都有一条包含 stderr 末尾内容的错误诊断。 |
| stdout 中有一行不是 JSON | 警告诊断，该行被忽略。 |
| 问题属于未知或已停用的规则 | 问题被丢弃，警告诊断。 |

因此，只要还能度量，就**不要因为单个文件中的问题而抛出异常**：以容错方式解析，返回可靠的内容，并添加一条警告诊断。让每条规则在自己的 `try`/`catch` 中运行，并把崩溃转换为 `error` 诊断，就像 [`plugins/csharp/src/index.ts`]({{tree-url}}/plugins/csharp/src/index.ts) 那样，使有缺陷的规则绝不会把文件从度量中移除。只有在无法返回任何可靠内容时才抛出异常。

## 配置和选项

用户在 `qualis.config.json` 中启用插件（参见[添加插件](add-plugins.html)）；`plugins` 列表会取代默认列表：

```json title="qualis.config.json"
{
  "plugins": [
    "@qualis/plugin-typescript",
    { "module": "qualis-plugin-go", "options": { "goVersion": "1.23" } },
    { "command": "python3", "args": ["tools/qualis_python.py"], "cwd": "tools", "env": { "PYTHONUTF8": "1" }, "options": { "strict": true } }
  ],
  "rules": {
    "go:unchecked-error": "critical",
    "go:function-complexity": { "params": { "max": 15 }, "exclude": ["**/*_gen.go"] }
  }
}
```

| 条目 | 字段 |
|---|---|
| 包名 | `"qualis-plugin-go"` |
| 带选项的模块 | `module`, `options` |
| 命令 | `command`、`args`、`cwd`（相对于项目根目录）、`env`（添加到 Qualis 的环境变量中）、`options` |

`options` 只会在 `prepare` 中传给插件。请让选项保持精简，为每个选项提供可用的默认值，在 README 中加以说明；如果某个选项无效，请让 `prepare` 以错误 `-32602` 和准确的消息失败。规则设置（`on`/`off`、严重程度、`params`、`scope`、`exclude`）由核心处理：插件只会看到最终得到的 `rules` 列表。

## 打包

| 形式 | 用户如何指定 | 说明 |
|---|---|---|
| npm 包，进程内 | `"qualis-plugin-go"` | `"type": "module"`，默认导出，以 `@qualis/plugin-api` 作为依赖（在本仓库之外：`npm install @qualis/plugin-api@npm:{{npm-scope}}/qualis-plugin-api`）。发布编译后的 JavaScript，并把语法文件或 WebAssembly 文件（如果有）放入 `files`。 |
| 启动进程的 npm 包 | `"qualis-plugin-go"` | 默认导出返回 `{ command, args, env }`；宿主启动该进程并使用协议通信。请在模块中检查先决条件（就像 [`plugins/roslyn/src/index.ts`]({{tree-url}}/plugins/roslyn/src/index.ts) 检查 .NET 10 那样），并返回一个替代插件，由它的 `prepare` 说明缺少什么，而不是在加载时失败。 |
| 仓库中的程序 | `{ "command": …, "args": […] }` | 无需安装任何内容，但项目必须是[受信任的](#security-and-trust)。 |

请把发布的包命名为 `qualis-plugin-<language>`。声明 `engines.node`（Qualis 需要 Node.js 20.19 或更高版本；已发布的插件提供的是 JavaScript，因此也能在该版本上运行，而直接运行 TypeScript 源码则需要 Node.js 22.18）。让清单中插件的 `version` 与包的版本保持一致（内置插件从 `package.json` 读取它），并添加 README，说明语言和扩展名、选项、针对该语言的指标选择（什么算作类、判定点、可执行行）以及规则列表。贡献给本仓库的插件连同其测试放在 `plugins/<name>` 中（参见[参与贡献](contributing.html)）；随后它的规则会出现在生成的[规则目录](rules/index.html)中。

## 安全与信任

插件以运行 `qualis` 的人的权限运行。如果仓库指定了自己的插件代码，它就可能在分析它的机器上运行任何东西，因此**只有当项目受信任时**，宿主才会加载项目提供的代码：

| 参考实现 | 没有信任时是否加载？ |
|---|---|
| 与 CLI 一起安装的包的名称（内置插件，或安装在它旁边的插件） | 是，首先从 CLI 的安装位置解析，因此项目 `node_modules` 中的副本无法取代它。 |
| 只安装在被分析项目中的包的名称 | 否。 |
| 由路径指定的模块（`./tools/plugin.js`） | 否。 |
| `command` | 否，绝不加载。 |

可以通过 `qualis analyze --trust`（或 `qualis rules --trust`）、`QUALIS_TRUST=1` 来给予信任，也可以在 Qualis 于终端中询问时回答"是"。没有信任时，分析会停止，并显示 "… runs only when the project is trusted"。如果项目包含某个内置插件的副本，Qualis 会使用已安装的那个，并在报告中添加一条安全警告。

这对插件作者意味着：

- 在 README 中告诉用户：通过路径或命令指定插件时需要 `--trust`，以及如何在 CI 中运行它（在分析自身仓库的流水线中使用 `QUALIS_TRUST=1`）。
- 把 `content` 和项目的每个文件都视为**不受信任的输入**：绝不要求值、导入或执行被分析项目的代码，也绝不要运行它的构建脚本，除非这是插件文档中说明的用途，并且由某个选项启用。
- 分析期间不要使用网络；分析必须能够离线进行，并且不得把代码发送到任何地方。
- 只写入您自己创建并删除的临时文件夹，绝不写入项目。
- 只读取 `baseDir` 之下的文件；核心已经拒绝指向项目之外的符号链接，您自己也不要跟随它们。
- 限制每个文件的工作量（深层递归、巨大的字面量），使恶意文件无法让插件卡住超过 2 分钟的限制。

## 测试和验证

### 1. 对代码片段进行单元测试

在启用所有规则并使用默认参数的情况下分析代码字符串，就像 [`plugins/csharp/test/helpers.ts`]({{tree-url}}/plugins/csharp/test/helpers.ts) 那样：

```ts title="test/helpers.ts"
import type { FileAnalysis } from "@qualis/plugin-api";
import createPlugin from "../src/index.js";

export async function analyzeSnippet(code: string, params: Record<string, Record<string, number | string | boolean>> = {}): Promise<FileAnalysis> {
  const plugin = await createPlugin(); // a default export that is the plugin object itself: use it as it is
  const rules = plugin.rules.map((r) => ({
    id: r.id,
    params: { ...Object.fromEntries((r.params ?? []).map((p) => [p.name, p.default])), ...params[r.id] },
  }));
  return plugin.analyzeFile({ file: { path: "snippet.go", absolutePath: "/virtual/snippet.go", language: "go" }, content: code, rules });
}
```

至少覆盖以下内容：

- **每条规则的示例**：不合规示例会触发规则，合规示例不会（[`plugins/csharp/test/rules.test.ts`]({{tree-url}}/plugins/csharp/test/rules.test.ts)，"rule examples"）。
- **规则的元数据**：每条规则至少有一个 `https://` 参考链接和真正的理由。
- **与参考值对照的指标**：白皮书中的认知复杂度示例、每种结构的圈复杂度计数，以及在含有空白行、块注释、装饰性注释、多行字符串、`\r\n` 换行的文件和末尾没有换行符的文件上的 `lines`/`ncloc`/`commentLines`（[`plugins/csharp/test/metrics.test.ts`]({{tree-url}}/plugins/csharp/test/metrics.test.ts)）。
- **位置**：同一行中位于非 ASCII 文本（`"é"`、一个表情符号）之后的问题，以证明使用的是 UTF-16 列。
- **抑制**：每种指令，包括带有和不带规则 id 的情况，以及附带原因的情况。
- **参数**：通过 `params` 更改阈值会改变结果。
- **语法错误**：有错误的文件仍会返回度量和一条警告诊断。

### 2. 通过宿主进行契约测试

使用与 CLI 相同的加载器来加载插件。`@qualis/core` 的 `PluginLoader.load`（在本仓库之外：`npm install @qualis/core@npm:{{npm-scope}}/qualis-core`）会验证清单，配合 `validateModuleResults: true` 还会按照 schema 验证每个结果，对模块和进程都是如此：

```js title="contract.mjs"
import { PluginLoader } from "@qualis/core";

const log = { log: (level, message) => console.error(level, message) };
const plugin = await PluginLoader.load(
  { command: "python3", args: ["qualis_python.py"] }, // or "qualis-plugin-go", or { module: "./dist/index.js" }
  { baseDir: process.cwd(), trustProject: true, validateModuleResults: true, log },
);
try {
  const rules = plugin.manifest.rules.map((r) => ({ id: r.id, params: Object.fromEntries((r.params ?? []).map((p) => [p.name, p.default])) }));
  const file = { path: "sample.py", absolutePath: `${process.cwd()}/sample.py`, language: "python" };
  await plugin.prepare(process.cwd(), [file], rules, log);
  const result = await plugin.analyzeFile({ file, content: "try:\n    x()\nexcept:\n    pass\n", rules });
  console.log(result.issues.map((i) => i.ruleId), result.measures);
} finally {
  await plugin.dispose();
}
```

无效的结果会抛出 `PluginError`，列出每处违反及其 JSON pointer，例如 `/issues/0/range/startColumn must be >= 1`。

### 3. 契约检查

`qualis plugin check <module>`（进程插件则用 `qualis plugin check --command <program> [args…]`）以与 CLI 相同的方式加载插件，并分析每条规则的示例：不合规示例必须触发规则（在其语言的任何一种文件中），合规示例则不得触发。查看多个文件的规则会在示例中写出它们的名称：每个文件以只包含路径的注释（`// order.ts`、`# order.rb`）开头。它按照 schema 和[不变量](#invariants)检查每个结果（度量彼此一致、问题位于内容之内且属于已启用的规则、两次运行结果相同），并列出发现的内容；没有示例的规则会产生警告。如果插件违反契约，它会以 1 退出，因此可以在您的 CI 中运行。它在运行插件时不会询问是否信任，因为您指定的是自己的代码；不要对您不信任的插件使用它。它只检查示例所涉及的内容：度量的含义（注释行是否有文本）、抑制，以及非 ASCII 文本之后的位置，都应由您自己的测试负责。内置插件和教程中的示例在本仓库的测试中都能通过该检查。

### 4. 协议冒烟测试

对于进程插件，请手动检查交换过程：输入一行，输出一行，stdout 上没有其他内容。

```bash
printf '%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"apiVersion":1,"host":{"name":"test","version":"0"}}}' \
  '{"jsonrpc":"2.0","id":2,"method":"initialize","params":{"apiVersion":2,"host":{"name":"test","version":"0"}}}' \
  '{"jsonrpc":"2.0","id":3,"method":"nope"}' \
  '{"jsonrpc":"2.0","id":4,"method":"shutdown","params":{}}' \
  '{"jsonrpc":"2.0","method":"exit"}' | python3 qualis_python.py
```

应当得到四行：清单、错误 `-32602`、错误 `-32601` 和 `null`；然后进程退出。

### 5. 在真实仓库上进行端到端测试

```bash
qualis rules --trust                                       # the rules load, with their default state
qualis analyze --trust --strict-plugins --verbose --issues
qualis validate                                            # the report matches report.schema.json
```

`--strict-plugins` 也会验证进程内插件的结果；`--verbose` 会打印您的 `debug` 和 `info` 日志。然后查看报告中的 `diagnostics`：其中不得有 `analysis failed`，也不得有带 `ignored` 的条目。请在该语言的多个真实开源项目上运行，包括一个大型项目（每个文件的时间远低于超时限制）和一个含有语法错误的项目，并手动将几个文件与该语言自己的工具进行比较：用 `cloc` 或 `scc` 比较行数，用公认的 linter 比较复杂度，用覆盖率工具比较可执行行。

## 发布前检查清单

- [ ] 清单有效；id 符合模式；扩展名为小写。
- [ ] 每条规则都有准确的名称、描述、用自己的话撰写的理由、至少一个权威参考资料以及经过测试的示例。
- [ ] `qualis plugin check` 通过。
- [ ] 只有已启用的规则会报告；规则未列出的语言会被跳过。
- [ ] 三种形式的抑制注释都得到遵守。
- [ ] 位置从 1 开始，使用 UTF-16 列，不包含结束列，行以 `\r\n`/`\n`/`\r` 分隔。
- [ ] 全部八项度量，以及 `functions`（含 `halstead`）、`halstead`、`codeLines`、`executableLines`、`cpdTokens`。
- [ ] 圈复杂度和认知复杂度与参考示例一致；[不变量](#invariants)成立。
- [ ] 含有语法错误的文件会得到度量和一条警告诊断；规则崩溃会成为错误诊断。
- [ ] stdout 上只有协议消息；错误以 JSON-RPC 错误的形式返回；拒绝不支持的 `apiVersion`。
- [ ] 不使用网络，不执行项目代码，不写入项目。
- [ ] 在真实仓库上运行 `qualis analyze --trust --strict-plugins`：没有 `analysis failed`，没有被忽略的问题。
- [ ] README：语言、扩展名、选项、指标选择、规则列表、信任要求。
