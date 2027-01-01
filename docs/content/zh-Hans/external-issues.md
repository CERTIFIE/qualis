---
title: 外部问题
description: 导入项目已在使用的 linter 和分析器的问题（SARIF、ESLint JSON）。
source: 7b00874bdf0e0a6b
---
Qualis 可以把其他工具的结果加入自己的结果：使用自身配置和插件的项目 ESLint、.NET 编译器和分析器、Semgrep、Ruff、RuboCop、Brakeman、golangci-lint、CodeQL，或任何能写出 SARIF 的工具。Qualis 不运行这些工具：与覆盖率一样，它读取它们生成的报告。用 `externalIssues.reports`（glob 模式）或 `--external` 进行配置。

```json
{
  "externalIssues": {
    "reports": ["reports/eslint.json", "**/*.sarif"],
    "types": { "external:eslint:react-hooks/*": "bug" },
    "effortMinutes": 5
  }
}
```

## 格式

| 格式 | 生成工具 |
|---|---|
| SARIF 2.1.0 和 1.0 | `eslint -f @microsoft/eslint-formatter-sarif`、`dotnet build -p:ErrorLog=build.sarif`、`semgrep --sarif`、`ruff check --output-format sarif`、`golangci-lint run --out-format sarif`、CodeQL 以及许多其他工具 |
| ESLint JSON | `eslint -f json -o reports/eslint.json` |

格式根据内容识别。文件路径可以是绝对路径、`file://` URI、相对于 SARIF `originalUriBaseIds` 根的路径，或相对于项目根目录的路径。请在与分析相同的修订版本上运行工具：位于文件末尾之后的行上的问题会被丢弃并给出警告。

Qualis 会跳过以下结果：

- `kind` 为 `pass`、`notApplicable` 或 `informational`，`baselineState` 为 `absent`，或在源代码中被抑制或被接受为抑制的 SARIF 结果；
- 位于项目之外的文件或没有任何语言插件分析的文件中的问题（例如没有 Python 插件时的 Python）；报告的诊断信息会统计其数量；
- ESLint 解析错误，以及 `eslint-disable` 注释中引用了配置未加载的规则时出现的 "Definition for rule … was not found" 错误；两者都会在警告中报告。

## .NET 构建错误日志

C# 和 Visual Basic 编译器会把构建的每条诊断写入一个 SARIF 文件，即错误日志。其中包括编译器警告（`CS…`）、.NET 分析器（`CA…`、`IDE…`）以及项目的分析器包，如 StyleCop 或 Roslynator，它们由项目自己的 `.editorconfig` 配置。Qualis 无需配置即可读取找到的每个 `.csproj` 和 `.vbproj` 的错误日志：

```bash
dotnet build -p:ErrorLog=build.sarif
```

1. **位置**。Qualis 先查找项目文件中声明的 `ErrorLog` 属性，否则查找其 `Directory.Build.props` 中的该属性，例如 `<ErrorLog>$(MSBuildProjectDirectory)/build.sarif,version=2.1</ErrorLog>`。如果都没有，则读取项目文件夹中的 `*.sarif` 文件；命令行上的 `-p:ErrorLog=build.sarif` 会写到那里，因为相对路径是相对于每个项目的文件夹解析的。`$(MSBuildProjectDirectory)`、`$(MSBuildProjectName)` 和 `$(MSBuildThisFileDirectory)` 会被展开；任何其他属性匹配任意文本。不会计算条件。位于被分析文件夹之外的日志，例如您只分析解决方案中一个项目时该解决方案的 `artifacts/`，只有在项目[受信任](security.html)时才会读取。
2. **哪些文件**。一个项目的错误日志只对该项目的文件有效，即向上最近的项目文件就是该项目文件的那些文件，与 SDK 默认的 `Compile` 项相同。属于其他项目的文件（例如嵌套项目或链接文件）上的结果会被忽略，并在诊断信息中计数。只读取该文件中编译器的运行记录。
3. **时效**。如果项目的某个源文件在错误日志写出之后被修改过，会有警告要求重新构建项目。

这些规则命名为 `external:roslyn:<id>`，例如 `external:roslyn:CA1822`。`@qualis/plugin-roslyn` 规则包也会运行推荐的 CA 规则；当两者在同一行报告同一条规则时，只保留规则包的问题。将 `externalIssues.dotnetErrorLogs` 设为 `false` 可停止读取错误日志。同时匹配 `externalIssues.reports` 的错误日志只读取一次，并仅限于其所属项目。

## 规则

工具的每条规则在报告中都会成为规则 `external:<tool>:<rule>`，例如 `external:eslint:react-hooks/exhaustive-deps` 或 `external:semgrep-oss:js.eval-injection`。`<tool>` 是小写的工具名（`ESLint` 变为 `eslint`）。.NET 编译器则变为 `roslyn`。

| 属性 | 值 |
|---|---|
| 类型 | `code-smell`。被工具标记为 `security` 或带有 `security-severity` 的规则是 `security-hotspot`，需要审查。用 `externalIssues.types` 可指定其他类型：键为规则 id，其中 `*` 匹配任意文本。 |
| 严重程度 | 级别 `error` → major，`warning` → minor，`note` → info。ESLint 严重程度 2 是错误，1 是警告。以该规则所报告的最高级别为准。 |
| 工作量 | 每个问题 `externalIssues.effortMinutes`（默认 5），像任何代码异味一样计入技术债务。 |
| 范围 | 与 Qualis 规则相同：bug 也适用于测试代码，其他类型只适用于生产代码。 |
| 参考资料 | 工具给出的规则文档页面（如有）。 |

外部规则接受与 Qualis 规则相同的 `rules` 设置，`params` 除外：

```json
{
  "rules": {
    "external:eslint:no-console": "off",
    "external:eslint:react-hooks/exhaustive-deps": { "severity": "major", "exclude": ["src/legacy/**"] }
  }
}
```

外部规则的问题与其他问题一样计入评级、质量门禁和新代码。Qualis 不会检查它们，其规则也没有经过验证的参考资料。用 `types` 更改规则的类型会改变它所影响的评级：`vulnerability` 会降低安全评级。

## 与规则包重叠

`@qualis/plugin-eslint` 规则包使用自己的配置而不是项目的配置来运行 ESLint 推荐规则。当 Qualis 插件和导入的报告在同一行报告同一条规则时，例如 `eslint:no-eval` 和 `external:eslint:no-eval`，只保留 Qualis 的问题。如果只想依赖项目的 ESLint，请从 `plugins` 中移除 `@qualis/plugin-eslint`。
