---
title: Language plugin guide
description: The complete technical contract of a Qualis language plugin, for engineers adding a new programming language: protocol, manifest, rules, issues, positions, suppressions, every metric, errors, testing, packaging and trust.
---
This guide is the reference for engineers who add a programming language to Qualis. It describes, message by message and field by field, what the host sends, what a language plugin must answer, and how the core uses each value. [Write a plugin](plugins.html) is the short introduction; this page is the contract in full. Every statement here matches the code of the host ([`packages/core/src/plugins`]({{tree-url}}/packages/core/src/plugins), [`packages/core/src/analyze.ts`]({{tree-url}}/packages/core/src/analyze.ts)), the API package ([`packages/plugin-api`]({{tree-url}}/packages/plugin-api)) and the schemas ([`packages/schema/schemas`]({{tree-url}}/packages/schema/schemas)) of this version.

A language plugin is correct when, for every file it owns, it returns issues that only the enabled rules raise, at exact positions, honours the suppression comments, and returns measures that follow the definitions below, so that a file in your language is measured the same way as a TypeScript or C# file.

## What the plugin does and what the core does

| The plugin | The core |
|---|---|
| Declares its language ids, file extensions and rules (the manifest). | Discovers the files, assigns each to a plugin by extension, reads it (UTF-8, BOM removed). |
| Parses each file and runs the enabled rules on it. | Decides which rules are enabled, with their parameters, severity and scope (production or test code). |
| Applies the `qualis-ignore-*` suppression comments. | Drops issues of rules that are disabled or excluded for that file, or out of scope for test code. |
| Returns the measures of the file and of each function, the Halstead counts, the code lines, the executable lines and the duplication tokens. | Computes everything else: duplications, coverage, tests, new code, ratings, technical debt, maintainability index, hotspots, the quality gate and the report. |

The plugin never sees configuration other than its own options, never reads coverage or git, and never computes ratings. Keep it focused on parsing and measuring.

## Choose a transport

| | In-process module | Separate process |
|---|---|---|
| Written in | JavaScript or TypeScript | Any language |
| Runs | Inside the Qualis Node.js process | As a child process; JSON-RPC 2.0 over stdin/stdout |
| Entry point | Default export of an npm package: a plugin object, or a function (async or not) returning one | Any executable, started with the configured `command` and `args` |
| Result validation | Manifest always; file results only with `--strict-plugins` | Manifest and every result, always |
| Typical use | A parser available on npm (TypeScript compiler, tree-sitter in WebAssembly) | The language's own compiler or parser (Roslyn for C#, `ast` for Python, `go/parser` for Go) |
| Reference | [`plugins/csharp`]({{tree-url}}/plugins/csharp) (tree-sitter), [`plugins/typescript`]({{tree-url}}/plugins/typescript) | [`plugins/roslyn/dotnet`]({{tree-url}}/plugins/roslyn/dotnet) |

Prefer the language's official parser in either case: the measures are only as good as the syntax tree. A parser that tolerates syntax errors (tree-sitter, Roslyn, the TypeScript compiler) lets the plugin still measure a file that does not compile.

## Lifecycle

Each analysis loads every configured plugin once, then:

1. **initialize** (process plugins only; a module is read directly): the host asks for the manifest and validates it.
2. **prepare**, once, with every file assigned to the plugin and the enabled rules. It is called only when the plugin owns at least one file in this analysis.
3. **analyzeFile**, once per file, **one request at a time**, files in discovery order. Different plugins run in parallel with each other, but one plugin never receives two requests at once.
4. **shutdown** (`dispose()` for a module), once at the end, even when the analysis fails. A process then receives the `exit` notification.

State may be kept between requests: build a project-wide model in `prepare` (types, symbol tables, a compilation) and reuse it for every file. The plugin is restarted for each analysis, so a cache does not need to survive between runs. With a solution layout (several projects in one folder), each project is a separate analysis with its own plugin instance.

## The process protocol

The host spawns `command args` with the working directory `cwd` (relative to the project root, default the project root) and the environment of Qualis plus `env`. It then speaks **JSON-RPC 2.0** ([specification](https://www.jsonrpc.org/specification)) over the child's standard streams:

- **stdin and stdout carry only protocol messages**: one JSON object per line, UTF-8, terminated by `\n`. Do not pretty-print and do not write anything else to stdout: every line that is not JSON becomes a warning in the report diagnostics ("wrote a non-JSON line to stdout"). Flush after each message.
- **stderr is free** for your own logs. The host keeps its last 8 KB and shows them if the process exits unexpectedly.
- Request ids are integers chosen by the host. Answer each request with the same `id`, either `result` or `error`, never both.
- Ignore notifications you do not know (messages without `id`); answer unknown requests with error `-32601` (method not found).

### initialize

```json title="request"
{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"apiVersion":1,"host":{"name":"qualis","version":"0.1.1"}}}
```

| Param | Type | Meaning |
|---|---|---|
| `apiVersion` | `1` | Version of the contract the host speaks. If it is not a version you implement, answer error `-32602` (invalid params) with a clear message. |
| `host.name`, `host.version` | string | For your logs only. |

**Result**: the manifest (see [The manifest](#the-manifest)). Time limit: 30 s. An invalid manifest stops the analysis with an error that lists the schema violations.

### prepare

```json title="request"
{"jsonrpc":"2.0","id":2,"method":"prepare","params":{"baseDir":"/work/repo","files":[{"path":"src/app.py","absolutePath":"/work/repo/src/app.py","language":"python"}],"options":{"strict":true},"rules":[{"id":"python:bare-except","params":{}}]}}
```

| Param | Type | Meaning |
|---|---|---|
| `baseDir` | string | Absolute path of the project root. |
| `files[]` | `{ path, absolutePath, language }` | Every file assigned to this plugin in this analysis. `path` is relative to `baseDir` with forward slashes; it is the identity of the file in the report. `language` is one of your language ids. |
| `options` | object | The `options` of this plugin's entry in `qualis.config.json`, as written (`{}` when absent). Validate them yourself. |
| `rules[]` | `{ id, params }` | The rules of this plugin enabled for this analysis (the same list every `analyzeFile` receives). |

**Result**: `null`. Time limit: 30 min, for plugins that build or restore a project. Use `prepare` for project-wide work, never for per-file work the user would wait for twice.

### analyzeFile

```json title="request"
{"jsonrpc":"2.0","id":3,"method":"analyzeFile","params":{"file":{"path":"src/app.py","absolutePath":"/work/repo/src/app.py","language":"python"},"content":"def f(x):\n    ...\n","rules":[{"id":"python:bare-except","params":{}}]}}
```

| Param | Type | Meaning |
|---|---|---|
| `file` | `{ path, absolutePath, language }` | As in `prepare`. |
| `content` | string | The file's text decoded as UTF-8, byte order mark removed. Analyse this string, not the file on disk: every position you return refers to it. |
| `rules[]` | `{ id, params }` | Enabled rules with their effective parameters: each declared parameter is present, with the value from the configuration when it has the declared type, otherwise the default. |

**Result**: a file analysis (see [The file analysis](#the-file-analysis)). Time limit: 2 min per file. Files larger than 2 MB are never sent (the core skips them as generated or minified code).

### shutdown and exit

`shutdown` (params `{}`, time limit 10 s) asks the plugin to release its resources; answer `null`. The notification `exit` follows: exit the process. If the process has not exited 2 s later, the host kills it.

### log (plugin → host)

```json title="notification"
{"jsonrpc":"2.0","method":"log","params":{"level":"warning","message":"pyproject.toml not found: using Python 3.12 grammar"}}
```

Send it at any time. `warning` and `error` become report diagnostics attributed to your plugin id; `debug` and `info` are printed only with `qualis analyze --verbose`. For a problem tied to one file, prefer a `diagnostics` entry in that file's result: it carries the file path.

### Errors

Answer a failed request with a standard JSON-RPC error object; the host shows `message` to the user, so make it specific.

| Code | Use |
|---|---|
| `-32700` | A line that is not valid JSON (answer with `id: null`). |
| `-32601` | Unknown method. |
| `-32602` | Invalid params, such as an unsupported `apiVersion` or invalid `options`. |
| `-32603` | Any other failure. |

### A complete exchange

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

`runStdioPlugin(plugin)` from `@qualis/plugin-api` ([`packages/plugin-api/src/stdio.ts`]({{tree-url}}/packages/plugin-api/src/stdio.ts)) is the reference implementation of the plugin side in 90 lines; [`plugins/roslyn/dotnet/Qualis.Roslyn/PluginServer.cs`]({{tree-url}}/plugins/roslyn/dotnet/Qualis.Roslyn/PluginServer.cs) is the same loop in C#.

## The API package

`@qualis/plugin-api` holds the types of the contract and the helpers an in-process plugin uses:

| Export | What it is |
|---|---|
| `definePlugin`, `defineRule`, `PLUGIN_API_VERSION` | Type the plugin object (a language plugin or a rule pack) and a rule definition; the API version, `1`. |
| `PluginManifest`, `RuleDefinition`, `Reference`, `RuleParameter`, `LanguageDescriptor` | The manifest and its parts. |
| `AnalyzeFileRequest`, `PrepareContext`, `EnabledRule` | What `analyzeFile` and `prepare` receive. |
| `FileAnalysis`, `RulePackAnalysis`, `FileMeasures`, `PluginIssue`, `TextRange`, `SecondaryLocation`, `PluginDiagnostic`, `FunctionMetrics`, `HalsteadCounts`, `CpdToken` | What they return. |
| `LineIndex` | Line and column positions of offsets in a text, with the [line conventions](#positions). |
| `Suppressions`, `CommentInfo` | The suppression directives of a file's comments. |
| `HalsteadCounter` | Counts operators and operands for the Halstead measures. |
| `runStdioPlugin` | Serves a plugin object over the process protocol. |

## The in-process interface

A module default-exports a plugin object or a function returning one (the function receives no arguments; options arrive in `prepare`). The object is the manifest plus three methods; the types come from `@qualis/plugin-api`:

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

`prepare` and `analyzeFile` may be synchronous or return a promise. `log.log(level, message)` in `prepare` behaves like the `log` notification. A module may instead return `{ command, args, env }` to be started as a process (see [Packaging](#packaging)).

## The manifest

Schema: [`plugin-manifest.schema.json`](schemas/plugin-manifest.schema.json). The host validates it when the plugin loads and refuses the plugin on any violation.

| Field | Required | Rules |
|---|---|---|
| `apiVersion` | yes | `1`. |
| `kind` | no | `language` (default) or `rule-pack`. This guide is about `language`. |
| `id` | yes | `^[a-z][a-z0-9-]*$`, for example `go`, `python`, `kotlin`. It prefixes every rule id and identifies the plugin in the report. Two loaded plugins with the same id stop the analysis. |
| `name` | yes | Display name: `Go`. |
| `version` | yes | Version of the plugin (semver recommended), recorded in the report under `tool.plugins`. |
| `description`, `homepage` | no | Display information. |
| `languages[]` | yes, at least one | `{ id, name, extensions }`. `id` matches `^[a-z][a-z0-9+#.-]*$`; `extensions` are lower case and start with a dot (`^\.[a-z0-9.+-]+$`). |
| `rules[]` | yes (may be empty) | Rule definitions (see [Rules](#rules)). Each id must start with `<plugin id>:` and be unique. |

**How files are assigned.** The core lower-cases each file path and picks the **longest** registered extension it ends with, so `.d.ts` could be claimed apart from `.ts`, and `App.GO` belongs to `.go`. When two language plugins claim the same extension, the one listed first in the configuration keeps it and the report gets a warning. Choose the language id with care: rule packs target files by language id, so `go` should mean Go for every plugin that will ever add rules to it. Files are claimed by extension only: a file named exactly like an extension (`.env`) is claimed by it, but names without a common extension (`Dockerfile`, `.env.local`) cannot be claimed today.

## Rules

Schema: `RuleDefinition` in [`common.schema.json`](schemas/common.schema.json). The rule metadata is what users read in `qualis rules`, in the report and in the rule catalog, so it is part of the product, not decoration.

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | `<plugin id>:<rule name>`, matching `^[a-z][a-z0-9-]*:[a-z0-9][a-z0-9-]*$`, for example `go:unchecked-error`. Never rename a published id: configurations and suppression comments refer to it. |
| `name` | yes | A sentence that states the expectation: "Errors returned by functions should be checked". |
| `languages` | yes | Language ids the rule applies to. **The host does not filter by this field**: a plugin with several languages receives the same enabled rules for every file and must skip the rules that do not apply to `file.language`. |
| `type` | yes | `bug` (reliability), `vulnerability` (security), `security-hotspot` (security code a person must review) or `code-smell` (maintainability). The type decides the rating the issue affects and whether it counts as technical debt (code smells only). |
| `severity` | yes | `blocker`, `critical`, `major`, `minor`, `info`. The worst severity of the bugs sets the reliability rating (blocker E, critical D, major C, minor B, info A), and likewise for vulnerabilities and security; the default quality gate fails on any blocker. Users may override it. |
| `tags` | yes (may be empty) | Lower-case keywords; include the CWE (`cwe-396`) when there is one. |
| `enabledByDefault` | yes | `true` for rules with few false positives that every project should follow; `false` for opinionated or noisy rules. |
| `effortMinutes` | yes | Typical time to fix one issue. For code smells it is the technical debt, which drives the maintainability rating. An issue may carry its own `effortMinutes` when the effort depends on the case (for example proportional to how far a function exceeds a threshold). |
| `scope` | no | `main` (production code), `test` or `all`. Default: `all` for bugs, `main` for the other types. The core applies it; the plugin analyses test files like any other. |
| `description` | yes | What the rule reports, one or two sentences. |
| `rationale` | yes | Why it matters, **in your own words**, consistent with the references. |
| `exceptions` | no | Cases the rule deliberately does not report. |
| `noncompliantExample`, `compliantExample` | no, but expected | Complete, parseable snippets in the plugin's language. Your tests must check that the first raises the rule and the second does not. |
| `params[]` | no | `{ name, description, type, default }`; `name` matches `^[a-zA-Z][a-zA-Z0-9]*$`, `type` is `integer`, `number`, `string` or `boolean`. The core type-checks the configured value and falls back to the default with a warning. |
| `references[]` | yes, at least one | `{ publisher, id?, title, url }`, `url` must start with `https://`. |
| `supersedes[]` | no | Rule ids replaced by this rule when it runs. Meant for rule packs (see [Write a plugin](plugins.html#language-plugins-and-rule-packs)). |

### References

Every rule cites at least one source published by an authority on the subject, linked to the exact section:

- the language specification or the vendor's documentation (the Go specification, the Python Language Reference and PEPs, Microsoft Learn, docs.oracle.com);
- a standard: MITRE CWE, ISO/IEC 5055 (OMG ASCQM), NIST, IETF RFCs, OWASP cheat sheets for security;
- the original paper for a metric (McCabe for cyclomatic complexity, Campbell for cognitive complexity).

Do not cite blogs, Q&A sites or the documentation of a competing analyzer as the authority, and do not copy text from them: write the rationale yourself. Prefer a `security-hotspot` to a `vulnerability` when only a person can tell whether the code is exploitable. Keep the references of a plugin in one module ([`plugins/csharp/src/references.ts`]({{tree-url}}/plugins/csharp/src/references.ts) is the model) and check every URL once by opening it.

### Metric rules

Rules that judge a metric (function complexity, parameters, file length) read the same values you return in `functions` and `measures`, with a parameter for the threshold. Use the defaults of the bundled plugins so that languages are judged alike: cognitive complexity per function above 15 (on by default), cyclomatic complexity above 10 (NIST SP 500-235, off by default), more than 7 parameters (ISO/IEC 5055).

## The file analysis

Schema: [`file-analysis.schema.json`](schemas/file-analysis.schema.json).

| Field | Required | Used by the core for |
|---|---|---|
| `issues` | yes | Issues, ratings, technical debt, new-code issues. |
| `measures` | yes | Size, complexity and comment measures of the file and of the project. |
| `functions` | no, but expected | Function statistics, complexity distribution, hotspots, maintainability index. |
| `halstead` | no, but expected | Halstead volume, effort and delivered bugs of the file and the project. |
| `codeLines` | no, but expected | Lines of code of the new code; lines to cover of files missing from coverage reports. |
| `executableLines` | no | Lines to cover of files missing from coverage reports. |
| `cpdTokens` | no, but expected | Duplication detection. |
| `diagnostics` | no | Warnings shown with the file in the report. |

A field that is absent is not the same as an empty one: without `functions` the files contribute no function statistics; without `cpdTokens` the file is never compared for duplication; without `codeLines` the core falls back to non-blank lines, which wrongly includes comment lines in the new code. A complete language plugin returns all of them.

### Positions

Every position in the contract follows the `TextRange` of [`common.schema.json`](schemas/common.schema.json):

| Property | Convention |
|---|---|
| Lines | 1-based. |
| Columns | 1-based, counted in **UTF-16 code units** (as JavaScript strings, LSP and SARIF do). |
| `endColumn` | **Exclusive**: the column just after the last character. A one-character token at column 5 is `startColumn: 5, endColumn: 6`. |
| Line terminators | `\r\n`, `\n` and `\r`, and only these. A final terminator does not start a new line. |
| Bounds | Inside `content`; an empty range (`end` = `start`) is allowed, `end` before `start` is not. |

Convert carefully when your parser counts otherwise:

| Parser reports | Convert to UTF-16 column |
|---|---|
| UTF-8 bytes (Python `ast.col_offset`, 0-based; Go `token.Position.Column`, 1-based; tree-sitter's C, Rust and Go bindings, 0-based) | Take the 0-based byte offset in the line, decode that prefix and count UTF-16 units: in Python, `len(line_bytes[:offset].decode("utf-8").encode("utf-16-le")) // 2 + 1`. |
| Code points (Python strings, Rust `char`) | Count characters above U+FFFF twice. |
| 0-based columns | Add 1. |

Line splitting matters too: Python's `str.splitlines()` also splits on `\v`, `\f`, `\x1c`–`\x1e`, `\x85`, U+2028 and U+2029, so it can return more lines than Qualis counts; split on `\r\n|\r|\n` instead. In JavaScript, `LineIndex` from `@qualis/plugin-api` implements exactly these conventions (`range(startOffset, endOffset)`, `position(offset)`, `lineText(line)`, `lineCount`).

Wrong positions are not cosmetic: the core attaches an issue to the new code by its `startLine`, highlights `range` in the UI and SARIF, and derives the issue's stable id from the text of its first line.

### Issues

```json
{
  "ruleId": "go:unchecked-error",
  "message": "Check the error returned by \"os.Remove\".",
  "range": { "startLine": 12, "startColumn": 2, "endLine": 12, "endColumn": 22 },
  "secondaryLocations": [{ "range": { "startLine": 8, "startColumn": 6, "endLine": 8, "endColumn": 9 }, "message": "declared here" }],
  "effortMinutes": 5
}
```

| Field | Rules |
|---|---|
| `ruleId` | One of **your** rule ids, enabled in the request. An issue for an unknown, disabled or foreign rule is dropped with a warning in the diagnostics. |
| `message` | Says what to change in this occurrence, in the imperative, naming the element ("Check the error returned by …"). Not the rule name repeated. |
| `range` | The smallest span that identifies the problem: the call, the condition, the function name, not the whole function body. |
| `secondaryLocations` | Other places in the **same file** that explain the issue, each with an optional message. |
| `effortMinutes` | Overrides the rule's effort for this occurrence. |

The schema forbids any other property on an issue. Report each problem once; when two of your rules would report the same thing, make one of them stop.

**Stable ids.** The core gives each issue an id from the rule id, the file path, the trimmed text of the issue's first line and the rank of identical issues on identical lines. The id survives moving the code, so the UI and history keep track of an issue across analyses, as long as the plugin keeps reporting it on the same line of code.

**Scope and exclusions are the core's job.** Return issues for every enabled rule in every file, test files included: the core drops those outside the rule's `scope` and in files the user excluded for that rule.

### Suppression comments

Users silence issues with comments. **The plugin applies them; the core does not.** The syntax is the same in every language, written in that language's comments:

| Directive | Silences |
|---|---|
| `qualis-ignore-line [ruleId, …] [-- reason]` | Issues whose `startLine` is the line where the comment starts. |
| `qualis-ignore-next-line [ruleId, …] [-- reason]` | Issues whose `startLine` is the line after the line where the comment ends. |
| `qualis-ignore-file [ruleId, …] [-- reason]` | Issues anywhere in the file. |

Without rule ids, the directive applies to every rule. Rule ids are recognised by the pattern `[a-z][a-z0-9-]*:[a-z0-9][a-z0-9-]*` before an optional `--`, after which everything is a free reason; ids and reason may be separated by spaces or commas. Directives are found anywhere in a comment, also in block comments, never in strings. Several directives for the same line add up.

```go title="example.go"
// qualis-ignore-next-line go:unchecked-error -- best effort cleanup
os.Remove(tmp)
os.Remove(lock) // qualis-ignore-line
```

In JavaScript, collect every comment, also the ones at the end of a line of code, as `{ startLine, endLine, text }`, where `text` is the comment as written, its markers (`#`, `//`, `/* */`) included, and use `Suppressions.parse(comments).isSuppressed(ruleId, range.startLine)` before adding an issue. In another language, implement the grammar of the table: find `qualis-ignore-(file|line|next-line)` in the comment text, take what follows up to the end of the comment or a `--`, split it on every character that cannot be part of a rule id (anything but `a-z`, `0-9`, `:` and `-`), and keep the words that match the rule id pattern; none means every rule.

### Measures of the file

All eight values are required and are non-negative integers. They follow [Metrics](metrics.html); the details below are what an implementation needs.

| Measure | Definition |
|---|---|
| `lines` | Physical lines, with the [line conventions](#positions). Empty file: 0. `"a\n"`: 1. `"a\nb"`: 2. |
| `ncloc` | Lines containing at least one character of a token that is not a comment. A token spanning several lines (a multi-line string) counts on each line where it has non-blank text. Blank lines, comment-only lines and lines holding only whitespace of a multi-line token are excluded. |
| `commentLines` | Lines on which a comment has text with at least one letter or digit (Unicode classes L and N). `/*`, `*/`, `//` and `// ------` alone are not counted. Each line of a block comment is judged on its own. A line with code and a comment counts in both `ncloc` and `commentLines`. Documentation comments are comments. |
| `functions` | Number of function-like elements **with a body**: functions, methods, constructors and destructors, property accessors, operators, local and nested functions, lambdas and anonymous functions. Abstract and interface declarations without body are not counted. Must equal `functions.length` when you return `functions`. |
| `classes` | Classes and their equivalents that hold state and behaviour (classes, structs, records; Go struct types, Rust structs and enums with impl blocks, Python classes). Interfaces, traits, protocols and type aliases are not counted. State your choice for the language in the plugin's README. |
| `statements` | Executable statements and declarations of local variables. Blocks, empty statements and declarations of nested functions are not counted. |
| `complexity` | Cyclomatic complexity of the file: the **sum of the `complexity` of every function** (nested ones included, each counting only its own decision points) **plus the decision points outside any function**. |
| `cognitiveComplexity` | Cognitive complexity of the file: the **sum over top-level functions only** (a function's value already includes the functions nested in it) **plus the increments of code outside any function**. |

### Languages without code

A configuration or data language (`.properties`, `.env`, CSV, YAML) has no functions, classes or decisions. Return:

- `functions`, `classes`, `complexity`, `cognitiveComplexity`: 0, and no `functions` or `halstead` field;
- `ncloc` and `codeLines`: the lines that hold an entry (a key and value, a record), also the continuation lines of a value that spans several;
- `statements`: one per entry;
- `executableLines`: `[]`. Nothing in the file is executed, so it has nothing to cover. Without the field, a project that imports coverage reports would count every code line of the file as not covered;
- `cpdTokens`: only if repeated blocks are worth reporting as duplication in the language; leave it out otherwise.

### Functions

One entry per function-like element counted in `measures.functions`, nested ones included, in source order:

| Field | Definition |
|---|---|
| `name` | What a developer would search for. Qualify methods with their type: `Type.Method`; accessors as `Property.get` / `Property.set`; constructors with the type name; anonymous functions `<lambda>`; nested functions by their own name. |
| `kind` | `function` (free function), `method`, `constructor` (constructors and destructors), `accessor` (getters, setters, property bodies), `lambda` (lambdas, closures, anonymous functions), `local-function` (named function declared inside another). |
| `range` | The whole declaration, signature and body included. |
| `ncloc` | Lines of code (as `ncloc`) inside `range`, nested functions included. |
| `parameters` | Declared parameters, variadic counted once; receivers and implicit `this`/`self` excluded (Python's `self` and `cls` are written but are receivers: exclude them). A lambda with one implicit parameter counts 1. |
| `complexity` | Cyclomatic complexity: 1 + decision points of the function's own body, **not** counting those inside nested functions. |
| `cognitiveComplexity` | Cognitive complexity, **including** the structures of nested functions and lambdas (with their nesting increment). |
| `maxNestingDepth` | Deepest nesting of `if`, loops, `switch`/`match` and `try` in the body (the body itself is depth 0; an `else if` chain counts as one level; nested functions are not entered). |
| `halstead` | Halstead counts of the tokens inside `range` (nested functions included). Required for the function's maintainability index. |

The asymmetry between cyclomatic (nested functions excluded) and cognitive (included) is deliberate: it is how McCabe counts paths per routine and how Campbell measures what a reader must hold in mind, and it is how the bundled plugins do it. Follow it so that totals and hotspots compare across languages.

### Cyclomatic complexity

1 + one per decision point. Map each construct of your language to the list below, and document the result in the plugin's README:

| Counts +1 | Examples |
|---|---|
| Conditional statement or expression | `if`, `elif`/`else if` (each), ternary `?:`, conditional expressions (`a if c else b`), `guard` |
| Loop | `for`, `foreach`, `for … in`, `while`, `do … while`, `loop`, comprehension `for` and each of its `if` filters |
| Each case that is taken by a value | each `case` label, each arm of a `switch`/`match` expression; not `default` and not the catch-all (`_`, `else`) |
| Exception handler | each `catch`/`except`/`rescue` |
| Short-circuit operator | each `&&`, `\|\|`, `and`, `or`, `??`, and the assignments `&&=`, `\|\|=`, `??=` |

Not counted: `else`, `default`, `finally`, `try`, `return`, `break`, `continue`, `goto`, plain `?.`. The reference examples in the tests of the bundled plugins are the acceptance criteria: in C#, `if (x > 0) … else if (x < 0 && a && b || c) … return y ?? 2;` has complexity 7.

### Cognitive complexity

Implement G. Ann Campbell's specification ([Cognitive Complexity: An Overview and Evaluation](https://doi.org/10.1145/3194164.3194186), TechDebt 2018):

| Rule | Detail |
|---|---|
| **Structural increment +1, plus the current nesting level** | `if`, ternary, `switch`/`match` (once for the whole statement, not per case), each loop, each `catch`. |
| **Hybrid increment +1, no nesting bonus** | `else if`/`elif` and `else`. |
| **Fundamental increment +1** | `goto`, `break`/`continue` to a label, each **sequence of like logical operators** (`a && b && c` is +1; `a && b \|\| c` is +2; parentheses do not separate a sequence), each direct **recursive call** of the function to itself. |
| **Nesting level increases** | inside the body of the structures above, and inside nested functions and lambdas: their structures count toward the enclosing function with that extra level. |
| **Free** | `?.`, `??`, `try` and `finally` blocks, `return`, early `break`/`continue` without label, plain sequences of statements. |

Acceptance examples, from the white paper and the C# tests ([`plugins/csharp/test/metrics.test.ts`]({{tree-url}}/plugins/csharp/test/metrics.test.ts)): `sumOfPrimes` (two nested loops, an `if`, a labelled `continue`) is 7, `getWords` (a `switch` with four cases) is 1, and the `if / else if (… && && ||) / else` function above is 5. Port these examples to your language and check that your plugin returns the same numbers.

### Halstead counts

```json
{ "distinctOperators": 18, "distinctOperands": 25, "totalOperators": 74, "totalOperands": 61 }
```

Walk the tokens of the file (or of the function's `range`) in order, comments and whitespace excluded:

- **Operands**: identifiers, literals (numbers, strings, characters; a plain string literal is one operand, while the expressions inside an interpolated string count as tokens of their own), and the keywords that denote values: `this`, `self`, `super`, `base`, `true`, `false`, `null`, `nil`, `None`.
- **Operators**: every other token: keywords (`if`, `return`, `func`), operators, punctuation, opening brackets.
- **Closing brackets** `)`, `]`, `}` are skipped: a pair is counted once, through its opening bracket.
- Distinct counts compare the token **text**: `x` used three times is 1 distinct operand, 3 total.

The core derives vocabulary, length, volume, difficulty, effort, time and delivered bugs, and the maintainability index of each function with `halstead` (from its volume, `complexity` and `ncloc`). `HalsteadCounter` in `@qualis/plugin-api` does the counting.

### Code lines and executable lines

| Field | Content |
|---|---|
| `codeLines` | The sorted line numbers that make up `ncloc`, so `codeLines.length` equals `ncloc`. |
| `executableLines` | The lines a coverage tool for the language would instrument: statements, function body delimiters where the language's coverage tool counts them, field and property initialisers. Declarations without code (interfaces, type aliases, abstract members, imports) have none. A file of declarations only returns `[]`. |

When the project has coverage reports and the user keeps `coverage.missingFiles: "uncovered"` (the default), a source file absent from every report counts its `executableLines` as not covered (or its `codeLines` when `executableLines` is absent). Returning only the lines the language's coverage tools really count keeps the coverage of a project with untested files fair.

### Duplication tokens

```json
[{ "image": "func", "startLine": 3, "endLine": 3 }, { "image": "Load", "startLine": 3, "endLine": 3 }, { "image": "(", "startLine": 3, "endLine": 3 }]
```

The core finds type-1 clones (identical token sequences, layout and comments ignored) by hashing windows of `duplication.minTokens` tokens (default 100) across all production files; a block is reported when it also spans `duplication.minLines` lines (default 10). See [Duplications](duplications.html). The plugin supplies the token stream:

- every token in **source order**, with its exact text as `image` and the lines it starts and ends on;
- **no** comments and no whitespace;
- **without** the import declarations of the language (`import`, `using`, `package`, `#include`, `require` at top level, `use`): similar import lists are not duplication;
- do not rename identifiers or normalise literals: the core reports exact copies only, and two files must give the same images for the same code.

### Diagnostics

`{ level: "error" | "warning" | "info", message }`, shown in the report with the file's path. Use a warning when the file has syntax errors and the results may be incomplete ("Syntax error near line 42; results for this file may be incomplete."), and an error when a single rule failed on this file but the rest of the analysis is valid.

## Invariants

The host validates the schema, not the meaning. Check these in your own tests:

| Invariant | Why |
|---|---|
| `ncloc ≤ lines`, `commentLines ≤ lines` | Densities above 100 % otherwise. |
| `codeLines.length == ncloc`, every value in `1..lines` | New-code size and coverage are computed from `codeLines`. |
| `executableLines ⊆ codeLines` | A line without code cannot be executed. |
| `functions.length == measures.functions` | Totals and averages agree. |
| `complexity` == Σ `functions[].complexity` + decisions outside functions | The file total is not double-counted. |
| `functions[].complexity ≥ 1`, `cognitiveComplexity ≥ 0` | Every function has at least one path. |
| Ranges inside the content, `start ≤ end` | Issues outside the file are not shown, or land on the wrong code. |
| Every issue's `ruleId` is in the request's `rules` and is not suppressed | Otherwise it is dropped with a warning, or silenced issues reappear. |
| Same content → same result | Analyses are compared over time; do not depend on time, randomness or iteration order. |

## Failures and what users see

| What happens | Effect |
|---|---|
| Invalid manifest, unsupported `apiVersion`, duplicate rule id, two plugins with the same id | The analysis stops with an error (exit code 2). |
| The command cannot start | The analysis stops: "Cannot start plugin …". |
| `prepare` throws or answers an error | Error diagnostic; **none of the plugin's files are analysed**. |
| `analyzeFile` throws, answers an error, times out or returns an invalid result | Error diagnostic for that file, and **the file is left out of the report entirely**: no issues and no measures. The analysis goes on and its exit code does not change. |
| The process exits or crashes | Every pending and later request fails: all remaining files of the plugin are left out, each with an error diagnostic that includes the end of stderr. |
| A line on stdout that is not JSON | Warning diagnostic, line ignored. |
| An issue for an unknown or disabled rule | Issue dropped, warning diagnostic. |

So **do not throw for a problem in one file** when you can still measure it: parse with error recovery, return what is reliable, and add a warning diagnostic. Run each rule inside its own `try`/`catch` and turn a crash into an `error` diagnostic, as [`plugins/csharp/src/index.ts`]({{tree-url}}/plugins/csharp/src/index.ts) does, so that one faulty rule never removes a file from the measures. Throw only when nothing reliable can be returned.

## Configuration and options

Users enable the plugin in `qualis.config.json` (see [Add plugins](add-plugins.html)); the `plugins` list replaces the default one:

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

| Entry | Fields |
|---|---|
| Package name | `"qualis-plugin-go"` |
| Module with options | `module`, `options` |
| Command | `command`, `args`, `cwd` (relative to the project root), `env` (added to Qualis's environment), `options` |

`options` reach the plugin only in `prepare`. Keep them few, give each a default that works, document them in the README, and fail `prepare` with error `-32602` and a precise message when one is invalid. Rule settings (`on`/`off`, severity, `params`, `scope`, `exclude`) are resolved by the core: the plugin only ever sees the resulting `rules` list.

## Packaging

| Form | How users reference it | Notes |
|---|---|---|
| npm package, in-process | `"qualis-plugin-go"` | `"type": "module"`, default export, `@qualis/plugin-api` as a dependency (outside this repository: `npm install @qualis/plugin-api@npm:{{npm-scope}}/qualis-plugin-api`). Ship compiled JavaScript and any grammar or WebAssembly file in `files`. |
| npm package that starts a process | `"qualis-plugin-go"` | The default export returns `{ command, args, env }`; the host starts it and speaks the protocol. Check prerequisites in the module (as [`plugins/roslyn/src/index.ts`]({{tree-url}}/plugins/roslyn/src/index.ts) checks .NET 10) and return a stand-in plugin whose `prepare` explains what is missing, rather than failing to load. |
| A program in the repository | `{ "command": …, "args": […] }` | Nothing to install, but the project must be [trusted](#security-and-trust). |

Name a published package `qualis-plugin-<language>`. Declare `engines.node` (Qualis needs Node.js 20.19 or later; a published plugin ships JavaScript, so it runs there too, while running TypeScript source directly needs Node.js 22.18). Keep the plugin `version` in the manifest equal to the package version (the bundled plugins read it from `package.json`), and add a README with the languages and extensions, the options, the metric choices for the language (what counts as a class, a decision point, an executable line) and the rule list. A plugin contributed to this repository goes under `plugins/<name>` with its tests (see [Contribute](contributing.html)); its rules then appear in the generated [rule catalog](rules/index.html).

## Security and trust

A plugin runs with the permissions of the person running `qualis`. A repository that names its own plugin code could run anything on the machine that analyses it, so the host loads project-provided code **only when the project is trusted**:

| Reference | Loaded without trust? |
|---|---|
| Package name installed with the CLI (the bundled plugins, or one installed next to it) | Yes, resolved from the CLI's installation first, so a copy in the project's `node_modules` cannot replace it. |
| Package name installed only in the analysed project | No. |
| Module named by a path (`./tools/plugin.js`) | No. |
| `command` | No, always. |

Trust is given with `qualis analyze --trust` (also `qualis rules --trust`), `QUALIS_TRUST=1`, or a yes when Qualis asks on a terminal. Without it, the analysis stops with "… runs only when the project is trusted". When the project contains its own copy of a bundled plugin, Qualis uses the installed one and adds a security warning to the report.

What this means for plugin authors:

- Tell users in the README that the plugin needs `--trust` when it is referenced by path or command, and how to run it in CI (`QUALIS_TRUST=1` in a pipeline that analyses its own repository).
- Treat `content` and every file of the project as **untrusted input**: never evaluate, import or execute code from the analysed project, never run its build scripts unless that is the documented purpose of the plugin and an option enables it.
- Do not use the network during an analysis; analyses must work offline and must not send code anywhere.
- Write only to a temporary directory you create and remove, never into the project.
- Read files only below `baseDir`; the core already refuses symbolic links that leave the project, do not follow them yourself.
- Bound the work per file (deep recursion, huge literals) so that a hostile file cannot hang the plugin past the 2-minute limit.

## Testing and validating

### 1. Unit tests on snippets

Analyse code strings with every rule enabled and their default parameters, as [`plugins/csharp/test/helpers.ts`]({{tree-url}}/plugins/csharp/test/helpers.ts) does:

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

Cover at least:

- **Every rule's examples**: the noncompliant example raises the rule, the compliant one does not ([`plugins/csharp/test/rules.test.ts`]({{tree-url}}/plugins/csharp/test/rules.test.ts), "rule examples").
- **Rule metadata**: at least one `https://` reference per rule and a real rationale.
- **Metrics against reference values**: the cognitive complexity examples of the white paper, cyclomatic counts per construct, `lines`/`ncloc`/`commentLines` on a file with blank lines, block comments, decorative comments, a multi-line string, `\r\n` endings, and a file without a final newline ([`plugins/csharp/test/metrics.test.ts`]({{tree-url}}/plugins/csharp/test/metrics.test.ts)).
- **Positions**: an issue after non-ASCII text (`"é"`, an emoji) on the same line, to prove UTF-16 columns.
- **Suppressions**: each directive, with and without rule ids, with a reason.
- **Parameters**: a threshold changed through `params` changes the result.
- **Syntax errors**: a broken file still returns measures and a warning diagnostic.

### 2. Contract test through the host

Load the plugin with the same loader as the CLI. `PluginLoader.load` from `@qualis/core` (outside this repository: `npm install @qualis/core@npm:{{npm-scope}}/qualis-core`) validates the manifest, and with `validateModuleResults: true` validates every result against the schema, for modules as for processes:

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

An invalid result throws a `PluginError` that lists each violation with its JSON pointer, for example `/issues/0/range/startColumn must be >= 1`.

### 3. The contract check

`qualis plugin check <module>`, or `qualis plugin check --command <program> [args…]` for a process plugin, loads the plugin as the CLI does and, for every rule, analyses its examples: the noncompliant one must raise the rule (in any file type of its language), the compliant one must not. A rule that looks at several files names them in its examples: a comment with only the path (`// order.ts`, `# order.rb`) starts each one. It checks each result against the schemas and the [invariants](#invariants) (measures that agree, issues inside the content and of the enabled rules, the same result twice), and lists what it found; a rule without examples is a warning. It exits with 1 when the plugin breaks the contract, so it can run in your CI. It runs the plugin without the trust question, because you name your own code; do not use it on a plugin you do not trust. It checks only what the examples exercise: the meaning of a measure (whether a comment line has text), suppressions and positions after non-ASCII text are for your own tests. The bundled plugins and the examples of the tutorials pass it in the tests of this repository.

### 4. Protocol smoke test

For a process plugin, check the framing by hand: one line in, one line out, nothing else on stdout.

```bash
printf '%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"apiVersion":1,"host":{"name":"test","version":"0"}}}' \
  '{"jsonrpc":"2.0","id":2,"method":"initialize","params":{"apiVersion":2,"host":{"name":"test","version":"0"}}}' \
  '{"jsonrpc":"2.0","id":3,"method":"nope"}' \
  '{"jsonrpc":"2.0","id":4,"method":"shutdown","params":{}}' \
  '{"jsonrpc":"2.0","method":"exit"}' | python3 qualis_python.py
```

Expect four lines: the manifest, error `-32602`, error `-32601`, and `null`; then the process exits.

### 5. End to end on real repositories

```bash
qualis rules --trust                                       # the rules load, with their default state
qualis analyze --trust --strict-plugins --verbose --issues
qualis validate                                            # the report matches report.schema.json
```

`--strict-plugins` validates the results of in-process plugins too; `--verbose` prints your `debug` and `info` logs. Then read the report's `diagnostics`: there must be no `analysis failed` and no `ignored` entry. Run it on several real open-source projects of the language, including a large one (time per file well under the limit) and one with syntax errors, and compare a few files by hand with the language's own tools: line counts with `cloc` or `scc`, complexity with the language's established linter, executable lines with its coverage tool.

## Checklist before release

- [ ] Manifest valid; ids follow the patterns; extensions lower case.
- [ ] Every rule has a precise name, description, rationale in your own words, at least one authoritative reference, and tested examples.
- [ ] `qualis plugin check` passes.
- [ ] Only enabled rules report; rules are skipped for languages they do not list.
- [ ] Suppression comments honoured, all three forms.
- [ ] Positions 1-based, UTF-16 columns, exclusive end, `\r\n`/`\n`/`\r` lines.
- [ ] All eight measures, plus `functions` (with `halstead`), `halstead`, `codeLines`, `executableLines`, `cpdTokens`.
- [ ] Cyclomatic and cognitive complexity reproduce the reference examples; the [invariants](#invariants) hold.
- [ ] A file with syntax errors is measured and gets a warning diagnostic; a rule crash becomes an error diagnostic.
- [ ] Nothing but protocol messages on stdout; errors as JSON-RPC errors; unsupported `apiVersion` refused.
- [ ] No network, no execution of project code, no writes into the project.
- [ ] `qualis analyze --trust --strict-plugins` on real repositories: no `analysis failed`, no ignored issues.
- [ ] README: languages, extensions, options, metric choices, rule list, trust requirement.
