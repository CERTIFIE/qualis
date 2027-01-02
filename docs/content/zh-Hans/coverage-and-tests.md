---
title: 覆盖率和测试
description: 导入代码覆盖率（LCOV、Cobertura、OpenCover、JaCoCo、Clover、Go）和测试结果（JUnit XML、TRX）。
source: fc96eb2e6a6ed3fb
---
Qualis 读取您的测试运行器生成的报告。用 `coverage.reports` 和 `tests.reports`（glob 模式）或 `--coverage` 和 `--tests` 进行配置。Qualis 也可以在分析前用 [`tests.run`](#run-the-tests-before-the-analysis) 中列出的命令自行运行测试。

## 在分析前运行测试

`tests.run` 包含一条命令行或一个命令行列表，`qualis analyze` 会在读取任何报告之前运行它们。这些命令与工具无关：Qualis 把每条命令交给系统 shell（Linux 和 macOS 上为 `/bin/sh`，Windows 上为 `cmd.exe`），与您在终端中输入时完全一样，因此任何测试运行器都可以使用，shell 的语法（`&&`、管道、重定向、变量）也都可用。

```json title="qualis.config.json"
{
  "tests": {
    "run": [
      "dotnet test --logger trx --collect \"XPlat Code Coverage\"",
      "npm test -- --coverage"
    ],
    "reports": ["**/*.trx", "reports/junit.xml"]
  },
  "coverage": { "reports": ["**/coverage.cobertura.xml", "coverage/lcov.info"] }
}
```

- 命令在项目根目录（被分析的文件夹）中按列出的顺序逐条运行。要在第一次失败时停止，请用 `&&` 把它们写成一条命令。
- 命令的输出会实时显示在终端中（写到 stderr，使 stdout 只保留摘要），每条命令前都有 `$ <command>`。`--quiet` 会隐藏输出。
- 命令失败（通常是因为有测试失败）**不会**停止分析：Qualis 在报告的 `diagnostics` 中记录一条警告，附上退出代码和输出的最后几行，然后运行后续命令，再读取它们写出的报告。失败的测试根据报告计数，并使默认质量门禁不通过（`testFailures`），因此构建仍会因正确的原因中断，报告也会显示哪些测试失败了。找不到程序时的失败方式相同（使用 `/bin/sh` 时退出代码为 127）。
- 先运行测试还会刷新分析所读取的测试和覆盖率报告以外的内容：例如 `dotnet test` 会构建项目并重写其[构建错误日志](external-issues.html#net-build-error-logs)。
- 命令运行之后，对于配置所匹配到的每个早于本次运行的测试或覆盖率报告，Qualis 都会发出警告：命令没有重写它，因此它可能属于更早的一次运行。

这些命令来自仓库，因此只有在项目受信任时才会运行：`qualis analyze --trust`、`QUALIS_TRUST=1`，或在终端中对 Qualis 的询问回答“是”。否则会跳过它们并发出警告（请参阅[安全模型](security.html)）。

`qualis analyze --no-run-tests` 会跳过这些命令，例如在前面的步骤已运行过测试的流水线中；`--run-tests <command>`（可重复）会在一次运行中替换该列表。

## 没有数据时

只有当 `tests.run` 要求且项目受信任时，Qualis 才会运行测试：没有报告，测试和覆盖率的度量就是空的。这时报告会在 `analysis.missingData.tests` 和 `analysis.missingData.coverage` 中说明原因，`qualis analyze` 的摘要以及 UI 的“测试”和“覆盖率”卡片也会显示：

| 原因 | 含义 |
|---|---|
| `not-configured` | 没有设置报告模式（`tests.reports`、`coverage.reports`）。 |
| `no-match` | 没有文件匹配这些模式：通常是没有运行测试，或运行时没有生成报告。 |
| `not-trusted` | `tests.run` 被跳过，因为项目不受信任。 |
| `command-failed` | `tests.run` 已运行，但没有写出与模式匹配的报告。 |
| `unmatched-files` | 覆盖率报告中没有提到任何被分析的文件。 |
| `no-test-code` | 项目没有测试代码（`tests.sources`），也没有报告。 |

每个条目都有 `message` 和 `fix`。当项目使用 Vitest、Jest、Mocha、Node 的测试运行器或 .NET 测试项目时，`runner` 包含运行测试并写出 Qualis 可读报告的命令，例如 `npx vitest run --reporter=default --reporter=junit --outputFile.junit=junit.xml`（加上 `--coverage --coverage.reporter=lcov` 可得到覆盖率）或 `dotnet test --logger trx --results-directory TestResults`。为了找到它，Qualis 只读取 `package.json` 和项目文件：不运行任何东西。

在解决方案中，每个项目都在自己的文件夹中分析，因此各自需要自己的报告：请运行每个项目的测试（或在项目自己的 `qualis.config.json` 中设置 `tests.run`），并使用 `**/junit.xml` 之类能在项目文件夹内匹配的模式。

## 覆盖率

| 格式 | 生成工具 |
|---|---|
| LCOV (`lcov.info`) | Vitest、Jest、c8、nyc、Istanbul、SimpleCov（simplecov-lcov）以及许多其他工具 |
| Cobertura XML | coverlet / `dotnet test --collect "XPlat Code Coverage"`、Python 的 coverage.py 以及许多其他工具 |
| OpenCover XML | 使用 `Format=opencover` 的 coverlet、OpenCover、AltCover |
| JaCoCo XML (`jacoco.xml`) | 使用 Maven（`jacoco:report`）或 Gradle（`jacocoTestReport`，启用 XML）的 JaCoCo、Kotlin 和其他 JVM 语言 |
| Clover XML (`clover.xml`) | PHPUnit（`--coverage-clover`）、OpenClover、Istanbul / Jest（`clover` 报告器） |
| Go 覆盖率配置文件 | `go test -coverprofile=coverage.out ./...` |

格式根据内容识别。报告中的路径会相对于项目根目录、报告所在文件夹或 Cobertura 文件的 `<source>` 根目录与被分析的文件匹配；在其他文件夹或容器中生成的报告则通过唯一的路径后缀匹配。报告中无法匹配的文件会在警告中计数。

- **JaCoCo** 以包和源文件来命名文件（`com/example/Cart.java`），不含源代码文件夹：Qualis 将其与路径以此结尾的唯一被分析文件匹配（例如 `src/main/java/com/example/Cart.java`）。
- **Go** 配置文件以导入路径命名文件（`example.com/shop/internal/cart/cart.go`）：Qualis 读取被分析的 `.go` 文件上层的 `go.mod` 文件中的 `module` 行，并将路径映射到该模块的文件夹，因此包含多个模块的仓库也能使用。没有匹配的 `go.mod` 时，按路径后缀匹配。模块之外的文件（`_/abs/path/file.go`）按绝对路径读取。
- **Clover** 文件通过其 `path` 属性匹配（在大多数报告中是绝对路径）。

覆盖率只计入被分析的文件，因此 Java、Kotlin、PHP 或 Go 的覆盖率需要该语言的[插件](plugins.html)。

| 度量 | 定义 |
|---|---|
| 待覆盖的行 | 报告列为可执行的行（LCOV 的 `DA` 记录、Cobertura 的行、OpenCover 的序列点、JaCoCo 中含指令的行、Clover 的 `stmt` 行、Go 中含语句的块的行）。只有分支记录的行计入其条件，而不计入行本身：Vitest 的 V8 覆盖率会在 JSX 行上写出这样的记录。 |
| 行覆盖率 | 已覆盖的行 ÷ 待覆盖的行 × 100。 |
| 分支覆盖率 | 已覆盖的条件 ÷ 待覆盖的条件 × 100（来自 LCOV 的 `BRDA` 记录、Cobertura 的 `condition-coverage`、OpenCover 的分支点、JaCoCo 的 `mb`/`cb` 计数器或 Clover 的 `cond` 行）。Go 配置文件没有分支数据。 |
| 覆盖率 | （已覆盖的行 + 已覆盖的条件）÷（待覆盖的行 + 待覆盖的条件）× 100。 |

### 报告中缺少的文件

测试运行器通常只报告测试加载过的文件：没有任何测试导入的页面或模块根本不会出现，忽略它们会高估覆盖率。因此默认情况下（`coverage.missingFiles: "uncovered"`），Qualis 会把没有任何报告提到的每个被分析的源文件计为**未覆盖**。如果语言插件提供了覆盖率工具会插桩的行，就以这些行作为待覆盖的行（`executableLines`），否则使用其代码行。这只适用于至少出现在一份报告中的语言：有 TypeScript 覆盖率而没有 .NET 覆盖率的项目，不会因其 C# 文件而受到影响。在报告中，这些文件带有 `coverage.notInReports: true`。

> [!NOTE]
> 缺失文件的待覆盖行是估算值。C# 插件像 coverlet 一样，计入语句、方法体的花括号、表达式体和初始化器；在一个真实项目中，结果与 coverlet 插桩的行相差不超过 6%，接口则不计任何行。TypeScript 插件像 Istanbul 和 Vitest 一样，计入每条语句的第一行；Node.js 和 c8 会报告每一行，因此与它们的报告一起使用时，缺失文件的权重低于报告中列出的文件。Ruby 插件标记的是 Ruby 自带的 `Coverage` 模块会标记的行。要获得精确值，请将测试运行器配置为报告所有源文件（例如 Vitest 的 `coverage.include`、c8 的 `--all`），或将 `coverage.missingFiles` 设为 `"ignore"` 以排除此类文件。

测试代码（[`tests.sources`](configuration.html#test-code)）从不要求被覆盖：它不计入报告，也不计入缺失的文件。其他文件用 `coverage.exclude` 排除；默认列表包含 `**/*.d.ts`、`**/*.config.{js,cjs,mjs,ts,cts,mts}`、`**/*.{gemspec,rake,ru}`、`**/config/{application,boot,environment,importmap,puma,routes}.rb`、`**/config/{environments,initializers}/**/*.rb` 和 `**/db/{migrate/**/*,seeds}.rb`。设置 `coverage.exclude` 会替换该列表。

OpenCover 报告计数的是*序列点*（语句）而不是行：Qualis 为序列点跨越的每一行标上其访问次数，并把每个分支点计为所在行的一个条件。生成的文件（例如源生成器在 `obj/` 中的输出）不属于分析范围，因此不计入总数；这就是覆盖率可能与 OpenCover 文件中的摘要略有不同的原因。

JaCoCo 度量字节码指令：一行中至少有一条指令运行过（`ci` > 0）就算已覆盖，它的每个分支（`mb` + `cb`）都是一个条件。

Go 配置文件是一个块列表，每个块带有语句数和执行次数：块跨越的每一行都得到该块的次数，因此只要某行上有任意一个块运行过，该行就算已覆盖。没有语句的块会被跳过。由多次运行合并而成的配置文件可能重复出现同一个块；它们的次数会相加。

Clover 报告因工具而异。OpenClover 为每个分支写一个 `cond` 行，记录它为真和为假的次数：Qualis 计为两个条件，次数大于零的条件算已覆盖。Istanbul（Jest 默认的 `clover.xml`）在 `cond` 行上写出该行已覆盖（`truecount`）和未覆盖（`falsecount`）的分支，Qualis 照此计数；两者可以区分，因为 Istanbul 还会写出该行的 `count`。`method` 行标记声明，与 LCOV 中一样不是待覆盖的行。Jest 默认同时写出 `clover.xml` 和 `lcov.info`：只需导入其中一个。

报告为每个文件保存已覆盖、未覆盖和部分覆盖的行，以便查看器为源代码着色。

## 测试

| 格式 | 生成工具 |
|---|---|
| JUnit XML | Vitest、Jest (jest-junit)、Node.js（`--test-reporter=junit`）、pytest、Maven Surefire 以及许多其他工具 |
| TRX | `dotnet test --logger trx` |

Node 的测试运行器把顶层测试直接写在 `<testsuites>` 下，没有 `<testsuite>`：Qualis 将它们按测试文件归为一个套件（其 `file` 属性，相对于项目）。

报告包含各套件和每个测试用例及其状态（`passed`、`failed`、`error`、`skipped`）、耗时和失败消息，以及总数和成功率：通过的测试 ÷ 执行的测试 × 100。
