---
title: 配置
description: qualis.config.json 文件：文件、插件、规则、报告、新代码、质量门禁和输出。
source: cb008c5ea880f786
---
Qualis 从项目根目录读取 `qualis.config.json`（或 `.qualis.json`）。所有字段都是可选的；`qualis init` 会写出一个起始文件。该文件会按 [config.schema.json](schemas/config.schema.json) 验证，无效的文件会使分析以退出代码 2 停止。

```json title="qualis.config.json"
{
  "$schema": "{{site-url}}schemas/config.schema.json",
  "project": { "key": "shop", "name": "Shop" },
  "exclude": ["**/generated/**"],
  "coverage": { "reports": ["coverage/lcov.info"] },
  "tests": { "run": "npm test", "reports": ["reports/junit.xml"] },
  "newCode": { "reference": "auto" },
  "rules": {
    "typescript:strict-equality": "off",
    "typescript:cognitive-complexity": { "params": { "max": 20 } }
  },
  "output": { "dir": ".qualis", "formats": ["json", "sarif"] }
}
```

## 项目由什么组成

Qualis 会查看除测试之外的包、文件和代码，并为项目加上适用的标签。它们显示在报告、终端和 [Web UI](web-ui.html) 中；解决方案拥有其所有项目的标签。

| 标签 | 何时 |
|---|---|
| `frontend` | 页面和样式：React 或 Blazor 等页面框架、视图（`.cshtml`、`.erb`、`.tsx`…）、样式表。 |
| `backend` | 服务器：Express、Fastify、NestJS、ASP.NET Core、Rails 等，Next.js 的路由，`createServer()`。 |
| `api` | 除了自己的页面，其他人的程序也可以调用的后端。满足以下一项即可：读取调用者的 API 密钥、向其他应用提供令牌、接收 webhook，或响应任意网站的页面。OpenAPI 描述只有与带版本的地址（`/v1/…`）同时出现时才计入，因为许多服务器只是为自己的页面描述其功能。 |
| `database` | 驱动程序或 ORM、迁移、架构或 `.sql` 文件。 |

关于 API 的安全规则不依赖标签：它们会在每个服务器上运行。代码中并不总是写明谁在调用 API：当某个标签缺失或有误时，请手动设置全部标签。该列表会取代 Qualis 找到的内容，`[]` 表示没有标签：

```json
{ "project": { "tags": ["backend", "api", "database"] } }
```

## 多个项目

在包含多个项目的文件夹（带有工作区的 monorepo、包含多个 `.csproj` 的 .NET 解决方案）中，由根目录的文件说明如何分析。请参阅[一个文件夹中的多个项目](several-projects.html)。

| 字段 | 含义 |
|---|---|
| `layout` | `"project"`：整个文件夹一份报告。`"solution"`：每个检测到的项目一份报告。 |
| `solution.name` | 解决方案名称（默认：`.sln`、根目录 `package.json` 的名称或文件夹名）。 |
| `solution.projects` | 相对于根目录的成员文件夹或 glob（`packages/*`、`!packages/docs`）；默认：检测到的项目。存在 `solution` 部分即意味着 `"layout": "solution"`。 |
| `extends` | 成员文件中的 `false`：忽略根目录的设置。否则成员使用根目录的配置，并由自己的配置覆盖。 |

## 文件

| 字段 | 默认值 | 含义 |
|---|---|---|
| `include` | `["**/*"]` | 要分析的文件的 glob 模式，相对于项目根目录。 |
| `exclude` | `[]` | 要跳过的其他模式。 |
| `respectGitignore` | `true` | 在 git 工作树中，只考虑被 git 跟踪或未被忽略的文件。 |

以下模式始终被排除：`node_modules`、`.git`、`.qualis`、`dist`、`out`、`obj`、`*.min.js`、`*.Designer.cs`、`*.g.cs`、`*.g.i.cs`、`vendor/bundle`、`db/schema.rb`。大于 2 MB 的文件会被跳过，并列在报告的诊断信息中。只有当某个插件处理文件的扩展名时，该文件才会被分析。

名为 `bin`、`build` 和 `coverage` 的文件夹可能存放源代码，也可能存放工具的输出，因此 Qualis 会逐个判断。如果 git 跟踪其中的文件，或者该文件夹既不在项目根目录，也不在清单文件（`package.json`、`*.csproj`、`Gemfile` 等）旁边，例如 `src/coverage`，就会分析它。在 git 之外，只适用第二种情况。在这些文件夹中，source map、程序集（`*.dll`）和覆盖率报告（`lcov.info` 等）表明这是输出：与它们同级或位于其下的内容都会被跳过，即使在仓库中也是如此。要跳过保存在 git 中的其他输出，例如没有 source map 的打包文件，请将其加入 `exclude`。

### 测试代码

`tests.sources` 列出测试代码的 glob 模式。测试文件会被分析并列入报告（`"test": true`），但不计入规模、复杂度、重复和覆盖率的度量，其行数也不计入债务比率。它们的规模单独报告在 `measures.overall.testCode` 中。

| 字段 | 默认值 | 含义 |
|---|---|---|
| `tests.sources` | `**/*.test.*`, `**/*.spec.*`, `**/*.cy.*`, `**/__tests__/**`, `**/__mocks__/**`, `**/test/**`, `**/tests/**`, `**/e2e/**`, `**/cypress/**`, `**/*.Tests/**`, `**/*.UnitTests/**`, `**/*.IntegrationTests/**`, `**/*Tests.cs`, `**/spec/**/*.rb`, `**/*_spec.rb`, `**/*_test.rb` | 测试代码的模式。替换默认列表；`[]` 会把每个文件都视为生产代码。 |

默认值不包括 `testing/` 之类的文件夹，其中可能有测试辅助代码，但也可能有生产代码（文档页面、发布给用户的 `*.Testing` 库）。如果它们是测试代码，请添加：

```json
{ "tests": { "sources": ["**/*.test.*", "**/tests/**", "packages/indexer/src/testing/**"] } }
```


每条规则都有一个**范围**：`main`（生产代码）、`test`（测试代码）或 `all`。没有声明范围的规则，如果报告的是 bug，则适用于所有代码，否则只适用于生产代码：命名约定、复杂度上限和安全热点在测试中很少有意义，而测试中的 bug 会使测试本身出错。测试代码中的问题与其他问题一样计入总数和评级。规则目录显示每条规则的范围；规则配置中的 `scope` 可以更改它。

## 插件

`plugins` 列出要加载的插件，并替换默认列表。关于自带的插件、它们的选项以及如何添加其他插件，请参阅[添加插件](add-plugins.html)。

## 规则

`rules` 的每个键都是一个规则 id。值为以下之一：

| 值 | 效果 |
|---|---|
| `"off"` | 关闭规则。 |
| `"on"` | 以默认严重程度启用规则。 |
| `"blocker"` … `"info"` | 以此严重程度启用规则。 |
| `{ "enabled", "severity", "params", "exclude", "scope" }` | 完整形式：`params` 设置规则参数，`exclude` 列出规则不适用的文件的 glob 模式，`scope`（`main`、`test` 或 `all`）设置其适用的代码（请参阅[测试代码](#test-code)）。 |

```json
{
  "rules": {
    "csharp:no-hardcoded-credentials": { "exclude": ["samples/**"] },
    "typescript:no-unsafe-html-sink": { "scope": "all" },
    "typescript:too-many-parameters": { "severity": "minor", "params": { "max": 5 } }
  }
}
```

未知的规则 id 和参数会在报告的诊断信息中作为警告报告。导入报告的规则（`external:<tool>:<rule>`，请参阅[外部问题](external-issues.html)）接受相同的设置，`params` 除外。[规则目录](rules/index.html)列出每条规则及其参数。

有些规则默认关闭，因为它们是否有用取决于项目：多次书写的文本（`typescript:repeated-text`、`csharp:repeated-text`、`ruby:repeated-text`）、没有名称的数字（`eslint:no-magic-numbers`、`eslint:ts-no-magic-numbers`、`csharp:magic-number`、`ruby:magic-number`）、控制台输出（`eslint:no-console`、`csharp:console-output`）、服务器没有发送的安全标头（`typescript:missing-security-headers`、`csharp:missing-security-headers`），以及语言本身就足够时使用的 jQuery（`typescript:jquery-native-equivalent`）。可以用 `"on"` 或参数启用它们：

```json
{
  "rules": {
    "csharp:magic-number": "on",
    "typescript:repeated-text": { "enabled": true, "params": { "max": 5 } }
  }
}
```

规则包中的某些规则会**取代**等价的 Qualis 规则：例如 `roslyn:ca5351` 取代 `csharp:no-weak-hash`，`eslint:no-eval` 取代 `typescript:no-eval`。只要取代它的规则已启用且其规则包能够运行，被取代的规则就不会运行（没有 .NET 的 Roslyn 规则包会让 C# 规则保持原样）。在 `rules` 中写入被取代的规则会同时保留两者。报告的诊断信息会列出每一处取代。

### 由项目的 linter 决定

配置了 linter 的团队已经选择了自己的规则。当被分析的项目有 ESLint、Oxlint 或 .NET 分析器的配置时，每条与其中某条规则检测相同问题的 Qualis 规则都遵循 linter 的设置，除非 `rules` 对其进行了设置：

| linter 将等价规则设为 | Qualis 规则 |
|---|---|
| `off`（ESLint `0`、Oxlint `allow`、.NET `none` 或 `silent`） | 不运行。 |
| `error`（ESLint `2`、Oxlint `deny`、.NET `error`） | 运行，严重程度为 `major` 或自身更高的级别。 |
| `warn`（ESLint `1`、.NET `warning`） | 运行，严重程度为 `minor` 或自身更低的级别。 |
| .NET `suggestion` | 运行，严重程度为 `info`。 |
| 无 | 保持其默认值。 |

当 linter 启用了等价规则时，默认关闭的 Qualis 规则也会运行。当一条规则有多个等价规则（`no-unused-vars` 和 `@typescript-eslint/no-unused-vars`）时，以最高的设置为准。[规则目录](rules/index.html)中每条规则的页面都会列出其等价规则，而 `rules` 中的值始终优先于 linter。

Qualis 在项目文件夹中查找以下文件：

| Linter | 读取时不运行代码 | 仅在项目[受信任](security.html)时读取 |
|---|---|---|
| ESLint | `.eslintrc.json`、`.eslintrc`、`package.json` 中的 `eslintConfig`（它们设置的 `rules`） | `eslint.config.js`（`.mjs`、`.cjs`、`.ts`、`.mts`、`.cts`）、`.eslintrc.js`、`.eslintrc.cjs`：由项目中安装的 ESLint 计算其规则，包括预设 |
| Oxlint | `.oxlintrc.json` | `oxlint.config.ts`（以及 `.js`、`.mjs`……）：项目的 `oxlint --print-config` |
| .NET 分析器 | `.editorconfig` 中的 `dotnet_diagnostic.<id>.severity`，然后是 `.globalconfig` | |

当项目不受信任或配置无法读取时，Qualis 不知道其设置：与之重叠的 Qualis 规则不会运行，报告诊断信息中的警告会说明有多少条。请使用 `--trust` 运行，或用 [`--external`](external-issues.html) 导入 linter 自己的报告。

### 抑制问题

如果某个问题是有意的例外，请在注释中写一条指令，并在 `--` 之后写明原因：

```ts
// qualis-ignore-next-line typescript:no-weak-hash -- ETag only, not a security use
const etag = createHash("md5").update(body).digest("hex");

const data = eval(trusted); // qualis-ignore-line typescript:no-eval -- input built above
```

| 指令 | 范围 |
|---|---|
| `qualis-ignore-line [rule-id …]` | 注释所在的行。 |
| `qualis-ignore-next-line [rule-id …]` | 注释之后的一行。 |
| `qualis-ignore-file [rule-id …]` | 整个文件。 |

不带规则 id 时，指令适用于所有规则。最好写明规则 id，这样同一行上的新问题仍会被报告。

## 报告

| 字段 | 含义 |
|---|---|
| `coverage.reports` | LCOV、Cobertura XML、OpenCover XML、JaCoCo XML、Clover XML 或 Go 覆盖率配置文件的 glob 模式。请参阅[覆盖率和测试](coverage-and-tests.html)。 |
| `coverage.missingFiles` | 对于报告中出现的语言，`"uncovered"`（默认）将没有任何报告提到的源文件计为未覆盖；`"ignore"` 则将其排除。 |
| `coverage.exclude` | 除测试代码外不要求覆盖的文件（默认：`*.d.ts` 和 `*.config.*` 文件）。替换默认列表。 |
| `tests.run` | 在分析之前从项目根目录在系统 shell 中运行的命令行或命令行列表，例如 `"dotnet test --logger trx"` 或 `["npm test", "pytest --junitxml=reports/pytest.xml"]`。命令失败只是警告；分析会继续。仅在项目受信任时运行（`--trust`，请参阅[安全模型](security.html)）。请参阅[在分析前运行测试](coverage-and-tests.html#run-the-tests-before-the-analysis)。 |
| `tests.timeoutMinutes` | 每条 `tests.run` 命令的时间限制，以分钟为单位（默认 60）。到时仍在运行的命令会连同它启动的所有进程一起停止，并作为警告报告；分析会继续。 |
| `tests.reports` | JUnit XML 或 Visual Studio TRX 文件的 glob 模式。 |
| `externalIssues.reports` | 其他 linter 和分析器的 SARIF 2.1.0 或 ESLint JSON 报告的 glob 模式。请参阅[外部问题](external-issues.html)。 |
| `externalIssues.types` | 每个外部规则 id 对应的问题类型（`external:<tool>:<rule>`，`*` 匹配任意文本）。默认：代码异味；工具标记为安全的规则则为安全热点。 |
| `externalIssues.dotnetErrorLogs` | 针对每个 `.csproj` 和 `.vbproj` 的文件读取该项目的构建错误日志（SARIF）（默认 `true`）。请参阅 [.NET 构建错误日志](external-issues.html#net-build-error-logs)。 |
| `externalIssues.effortMinutes` | 修复一个外部问题的工作量，以分钟为单位（默认 5）。 |
| `dependencies.enabled` | 检查锁定的包版本是否存在已知漏洞（默认 `true`）。请参阅[有漏洞的依赖](dependencies.html)。 |
| `dependencies.sources` | 公告数据库：`osv`、`github`、`nvd` 中的任意几个（默认全部三个）。 |
| `dependencies.offline` | 只使用公告缓存（默认 `false`）。 |
| `dependencies.cacheDir`, `dependencies.cacheHours` | 缓存文件夹（默认为用户的缓存文件夹；`null` 表示禁用）和结果的有效期（默认 24 小时）。对于不受信任的项目，位于项目之外的文件夹会替换为默认文件夹。 |
| `dependencies.privatePackages` | `skip`（默认）：来自私有注册表的包不会发送给公告数据库，并在说明中列出；`check`：同样发送。 |
| `dependencies.timeoutSeconds` | 每个来源的时间限制（默认 120）。 |
| `dependencies.exclude` | 绝不发送给来源的包名（glob）。 |
| `dependencies.ignore` | 已接受的漏洞：`{ "id", "reason", "package"?, "until"? }`。 |

命令行选项 `--coverage`、`--tests`、`--run-tests` 和 `--external` 会覆盖这些列表；`--no-run-tests` 会跳过 `tests.run`。

## 新代码

`newCode.reference` 设置新代码所比较的 git 参考：`"auto"`（默认）、分支、标签或提交，如 `"origin/main"`，或用 `null` 关闭新代码检测。请参阅[新代码](new-code.html)。

## 重复

| 字段 | 默认值 | 含义 |
|---|---|---|
| `duplication.enabled` | `true` | 开启或关闭重复检测。 |
| `duplication.minTokens` | `100` | 重复块的最小长度，以词法单元计。 |
| `duplication.minLines` | `10` | 一个块必须跨越的最少行数。 |
| `duplication.exclude` | `[]` | 会被分析但不检查重复的文件。 |

## 质量门禁和评级

`qualityGate` 定义门禁（请参阅[质量门禁](quality-gate.html)）。`ratings.developmentCostMinutesPerLine`（默认 30）和 `ratings.maintainabilityThresholds`（默认 `[5, 10, 20, 50]`）用于调整可维护性评级（请参阅[评级和技术债务](ratings.html)）。

## 阈值

Qualis 默认应用的所有阈值以及更改它们的位置。默认值遵循大多数代码分析工具所采用的数值。

| 阈值 | 默认值 | 更改方式 |
|---|---|---|
| 函数的认知复杂度 | 15 | `rules["typescript:cognitive-complexity"].params.max`, `rules["csharp:cognitive-complexity"].params.max`, `rules["ruby:cognitive-complexity"].params.max` |
| 函数的圈复杂度（规则默认关闭） | 10 | `rules["typescript:function-complexity"].params.max`, `rules["csharp:function-complexity"].params.max`, `rules["ruby:function-complexity"].params.max` |
| 函数的参数 | 7 | `rules["typescript:too-many-parameters"].params.max`, `rules["csharp:too-many-parameters"].params.max`, `rules["ruby:too-many-parameters"].params.max` |
| 文件的代码行数 | 1000 | `rules["typescript:file-too-long"].params.max`, `rules["csharp:file-too-long"].params.max`, `rules["ruby:file-too-long"].params.max` |
| 重复块 | 100 个词法单元，10 行 | `duplication.minTokens`, `duplication.minLines` |
| 可维护性评级：A、B、C、D 的债务比率上限 | 5, 10, 20, 50 % | `ratings.maintainabilityThresholds` |
| 用于债务比率的每行开发成本 | 30 分钟 | `ratings.developmentCostMinutesPerLine` |
| 针对新代码的质量门禁 | 0 个新问题，0 个新安全热点，覆盖率 ≥ 80%，重复行 ≤ 3% | `qualityGate` |
| 针对整个项目的质量门禁 | 安全评级为 C 或更好，0 个失败的测试，0 个未分析的文件 | `qualityGate` |

仓库中的一项测试会将此表与代码中的默认值进行核对。

## 输出

| 字段 | 默认值 | 含义 |
|---|---|---|
| `output.dir` | `.qualis` | 报告的目录，相对于项目根目录。 |
| `output.formats` | `["json"]` | `json` 写出 `report.json`，`sarif` 写出 `report.sarif`。 |
| `output.includeSources` | `false` | 将文件内容嵌入 `report.json`，供无法访问源代码的查看器使用。 |
| `output.history` | `20` | `<dir>/history` 中保留的分析数量，包括最新的一次；`0` 会关闭历史。 |
