---
title: 命令行
description: qualis CLI 的命令和选项。
source: 8c6f00d8a4f47b4e
---
运行 `qualis --help` 可查看命令摘要，运行 `qualis --version` 可查看已安装的版本。[分析仓库](usage.html)展示了这些命令在项目上的实际使用。

## qualis analyze

```bash
qualis analyze [dir] [options]
```

分析 `dir`（默认：当前目录）中的项目，写出报告并评估质量门禁。

结果始终写入项目的 `.qualis/` 文件夹（或 `--output`）：`report.json` 是最新的分析，`history/` 保存每次近期分析带时间戳的副本，包括最新的一次。[Qualis UI](web-ui.html) 导入的就是这个文件夹。请将 `.qualis/` 保留在项目的 `.gitignore` 中：`qualis init` 会添加它。

如果自最近一次分析以来没有任何变化，`analyze` 不会重复分析：它会说明这一点，再次显示上次的结果，并以相同的退出码结束，不运行测试。如果最近一次分析没有通过质量门禁，这次同样不会通过。没有变化是指以下内容都相同：仓库中的文件（不在 git 中时为文件夹中的文件）、提交和新代码的参照、配置和选项、覆盖率、测试和 linter 的报告、已安装的包、Qualis 及其插件。以下情况仍会重新分析：

- 使用了 `--force`，例如测试依赖仓库之外的内容；
- 在 CI 中运行；
- 最近一次分析出现过错误，例如测试命令失败，或漏洞数据库没有响应；
- 依赖项的检查已超过 [`dependencies.cacheHours`](dependencies.html) 小时；
- 报告被修改过，或来自另一台计算机：Qualis 把自己做过的分析记录在仓库之外的 `~/.config/qualis/analyses/` 中。

当 `dir` 包含多个项目（工作区、多个 `.csproj`）而配置没有说明如何分析时，`analyze` 会在终端中询问，在 CI 中则以 2 退出：请参阅[一个文件夹中的多个项目](several-projects.html)。作为解决方案分析时，每个项目有自己的 `.qualis/`，根目录则得到 `.qualis/solution.json`。

| 选项 | 含义 |
|---|---|
| `--as project\|solution` | 整个文件夹一份报告，或每个项目一份报告。在本次运行中覆盖配置的 `layout`/`solution`。 |
| `--projects <globs>` | 解决方案的项目，以逗号分隔的文件夹或 glob（`packages/*,!packages/docs`）。隐含 `--as solution`。 |
| `-c, --config <file>` | 配置文件（默认：`dir` 中的 `qualis.config.json`）。 |
| `-o, --output <dir>` | 输出目录（默认：`output.dir`、`.qualis`）。 |
| `-f, --format <list>` | 以逗号分隔的格式：`json`、`sarif`。 |
| `--new-code <ref>` | 新代码所比较的 git 参考。 |
| `--no-new-code` | 关闭新代码检测。 |
| `--coverage <glob>` | 覆盖率报告（LCOV、Cobertura、OpenCover、JaCoCo、Clover 或 Go 覆盖率配置文件）。可重复。 |
| `--tests <glob>` | 测试报告（JUnit XML 或 TRX）。可重复。 |
| `--trust` | 信任被分析的项目：运行其配置中的 `tests.run` 命令，加载它提供的插件（以路径、命令指定或安装在项目中的），并读取其可执行的 linter 配置。也可用 `QUALIS_TRUST=1`。没有此选项时，Qualis 在终端中会先询问并记住答案；在其他情况下，它会跳过这些命令、拒绝这些插件，并关闭本应由 linter 决定的规则。请参阅[安全模型](security.html)。 |
| `--run-tests <command>` | 分析前在系统 shell 中运行的命令，通常用于生成测试和覆盖率报告。替换配置中的 `tests.run`。可重复。 |
| `--no-run-tests` | 不运行 `tests.run` 命令。 |
| `--external <glob>` | 要导入的其他 linter 或分析器的报告（SARIF 2.1.0 或 ESLint JSON）。可重复。 |
| `--include-sources` | 将文件内容嵌入报告（仅供无法访问项目文件夹的查看器使用）。 |
| `--no-dependencies` | 不检查依赖是否存在已知漏洞。 |
| `--offline` | 只用公告缓存检查依赖，不发出网络请求。 |
| `--force` | 即使自最近一次分析以来没有任何变化，也重新分析。 |
| `--history <n>` | `<output>/history` 中保留的分析数量，包括最新的一次（默认：`output.history`，20）；`0` 会关闭历史。 |
| `--issues` | 在摘要之前输出所有问题，每行一个。 |
| `--no-fail` | 即使门禁不通过也以 0 退出。 |
| `--strict` | 没有数据的质量门禁条件会使门禁不通过（对没有自己设置的每个条件应用 `qualityGate.onNoData: "fail"`）。请在 CI 中使用。 |
| `--strict-plugins` | 根据 schema 验证进程内插件的结果（进程插件始终会被验证）。 |
| `-q, --quiet` | 只输出错误。 |
| `-v, --verbose` | 输出插件的日志和警告。 |

示例：

```bash
qualis analyze                                   # the current folder
qualis analyze ~/projects/my-app --issues        # another folder, every issue printed
qualis analyze --format json,sarif               # also write .qualis/report.sarif
qualis analyze --coverage "**/coverage.opencover.xml" --tests "**/*.trx"
qualis analyze --run-tests "npm test" --tests reports/junit.xml   # run the tests first
qualis analyze --new-code origin/main            # new code since the merge base with origin/main
qualis analyze --no-fail --quiet                 # write the report, never fail the build
qualis analyze --as solution                     # a monorepo: one report per project
qualis analyze --projects "packages/*"           # only the packages, as a solution
```

## qualis rules

```bash
qualis rules [dir] [--json] [--config <file>]
```

列出已配置插件的规则及其类型、有效严重程度和是否启用。`--json` 输出完整的规则定义，包括参考资料。

## qualis init

```bash
qualis init [dir] [--as project|solution] [--projects <globs>]
```

写出一个 `qualis.config.json`，包含默认质量门禁和常见的报告位置。不会覆盖已有文件。当文件夹包含多个项目时，它会在终端中提出[项目/解决方案的问题](several-projects.html#the-question)并写入答案；`--as` 和 `--projects` 可在命令行中作答。

在 git 仓库中，它还会把 `.qualis/` 添加到该文件夹的 `.gitignore`，文件不存在时会创建。如果仓库的某个 `.gitignore` 已经忽略该文件夹，或者文件中已有您写的相关行，例如 `.qualis/history/` 或 `!.qualis/`，则不改动该文件。`qualis analyze` 在为保存关于[多个项目](several-projects.html)的回答而创建 `qualis.config.json` 时也会这样做。

## qualis validate

```bash
qualis validate                       # the report of the current folder
qualis validate path/to/project       # the report of another folder
qualis validate .qualis/report.json   # a report file
```

用已发布的 Schema 检查报告，并用报告所带的[指纹](report-format.html#fingerprint)检查其数据。适用于基于报告编写自己的工具，也适用于核实随[合规证据](compliance-evidence.html)文档一起交付的数据。报告无效或在分析后被更改时，以 `2` 退出。

`--fingerprint <sha256>` 还会把数据与您从其他来源获得的指纹进行比较，例如文档上印的指纹：更改报告的人可以重新计算其指纹，因此只有这种比较才能证明数据就是文档所依据的数据。

参数是可选的，可以是报告文件或文件夹（默认：当前文件夹）。对于文件夹，如果其中有 `report.json`，Qualis 就使用它，否则使用输出文件夹中的 `report.json`：先是该文件夹的 `qualis.config.json`（或用 `--config` 指定的文件）中的 `output.dir`，然后是 `.qualis`。找不到报告时，命令会说明查找过的位置，并以 `2` 退出。

在[解决方案](several-projects.html)的根目录（带有 `.qualis/solution.json` 且没有自己报告的文件夹，或配置为解决方案的文件夹）中，`validate` 会检查 `solution.json` 和每个项目的最新报告，如有缺失或无效则以 `2` 退出。

## qualis evidence

```bash
qualis evidence                       # from the report of the current folder
qualis evidence path/to/project       # from the report of another folder
```

根据最新的分析为客户或审计人员编写 HTML 和 PDF 文档，并附上其数据的指纹。请参阅[合规证据](compliance-evidence.html)。查找报告的方式与 `qualis validate` 相同；在[解决方案](several-projects.html)的根目录下，每个项目生成一份文档。

| 选项 | |
|---|---|
| `-c, --config <file>` | 指明报告位置的配置文件。 |
| `-o, --output <dir>` | 写入的文件夹（默认：报告旁边的 `evidence/<start of the fingerprint>/`）。不适用于解决方案。 |
| `-f, --format <list>` | `html`、`pdf` 或两者（默认：`html,pdf`）。 |
| `--template <file>` | 您自己的 HTML 模板。 |
| `--issues` | 添加所有问题的列表。 |
| `--estimate` | 添加[估算的重建成本](compliance-evidence.html#estimated-rebuilding-cost)。 |
| `--day-rate <usd>` | 估算所用的日费率，以美元计（默认：`500`）。隐含 `--estimate`。 |

文档写入成功时以 `0` 退出，与质量门禁的结果无关；有文档无法写入时以 `2` 退出：没有报告、报告在分析后被更改或由不带指纹的版本写入、没有用于生成 PDF 的浏览器。

## qualis result

```bash
qualis result                 # the latest analysis of the current folder
qualis result path/to/project
qualis result --json
```

输出最新分析的结果而不重新运行分析：质量门禁及其条件，以及与 `qualis analyze` 相同的摘要。它查找报告的方式与 `qualis validate` 相同。在[解决方案](several-projects.html)的根目录中，它根据每个项目的最新报告输出解决方案摘要（使用 `--json` 时每个项目一个条目）；某个项目的门禁不通过时以 `1` 退出，某个项目没有报告时以 `2` 退出。

| 选项 | 效果 |
|---|---|
| `-c, --config <file>` | 用于查找 `output.dir` 的配置文件。 |
| `--issues` | 输出所有问题。 |
| `--json` | 以 JSON 输出项目、分析、质量门禁、度量和环境变量。 |
| `--no-fail` | 即使质量门禁不通过也以 `0` 退出。 |

分析的质量门禁不通过时以 `1` 退出，因此 CI 步骤可以检查之前步骤写出的报告。

## qualis ui

```bash
qualis ui [dir...] [options]
```

针对这些文件夹（默认：当前文件夹）中的项目启动 [Qualis UI](ui-install.html#with-npm)；UI 只读取它们。它运行 `{{npm-scope}}/qualis-ui` 包中的 `qualis-ui start`，该包需单独安装：`npm install --global {{npm-scope}}/qualis-ui`。选项与 `qualis-ui start` 的相同。

## qualis trust

```bash
qualis trust list
qualis trust revoke [dir]
```

`list` 显示为您记住的信任询问的答案及其日期和文件夹；`revoke` 会忘记某个文件夹（默认：当前文件夹）的答案，使下一次分析重新询问。请参阅[安全模型](security.html#code-from-the-analysed-project-runs-only-when-you-trust-it)。

## qualis plugin check

```bash
qualis plugin check <module>
qualis plugin check --command <program> [args...]
```

供插件作者使用：加载插件（以路径或包名指定的模块，或带参数的程序），运行每条规则的示例，并根据契约检查每个结果（请参阅[契约检查](language-plugins.html#3-the-contract-check)）。插件遵守契约时以 `0` 退出，不遵守时以 `1` 退出，参数错误时以 `2` 退出。插件会被运行：请只检查您自己的代码。

## 退出代码

`0` 门禁通过（或使用 `--no-fail`），`1` 门禁不通过，`2` 发生错误。对于解决方案：任一项目的门禁不通过时为 `1`；某个项目无法分析，或文件夹包含多个项目而没有任何内容说明如何分析时为 `2`。
