---
title: 安全模型
description: Qualis 分析仓库时会运行和读取什么，以及如何分析您不信任的代码。
source: ff328e2a5ffec498
---
Qualis 读取仓库是为了度量它。读取不应让仓库控制计算机，因为通常您并没有理由信任该仓库：来自 fork 的拉取请求、为评估而下载的项目、您要审计的依赖。本页说明 Qualis 默认做什么，以及使用 `--trust` 时您允许了什么。

## 只有在您信任时才会运行被分析项目的代码

仓库中有五类内容是 Qualis 可能运行的代码：

| 内容 | `qualis.config.json` 中的示例 | 不信任时 | 信任时 |
|---|---|---|---|
| [`tests.run`](coverage-and-tests.html#run-the-tests-before-the-analysis) 命令 | `"tests": { "run": "npm test" }` | 不运行。报告 `diagnostics` 中的一条警告会列出它们。 | 从项目根目录在系统 shell 中运行。 |
| 以路径或命令指定的插件 | `{ "module": "./tools/plugin.js" }`, `{ "command": "python3", "args": ["tools/plugin.py"] }` | 分析停止，并给出指明该插件的错误（退出代码 2）。 | 加载或启动。 |
| 安装在项目中的插件包 | 提交到仓库的 `node_modules/@qualis/plugin-typescript`，或只列在项目依赖中的插件 | 忽略：包名只从 Qualis 的安装位置解析。只在项目中找到的包会使分析因错误而停止。 | 首先搜索项目的 `node_modules`，与 Node.js 的做法相同。 |
| 可执行的 linter 配置 | `eslint.config.js`, `oxlint.config.ts` | 不读取：与其重叠的 Qualis 规则不会运行，并有警告说明（请参阅[由项目的 linter 决定](configuration.html#the-projects-linter-decides)）。 | 由项目中安装的 linter 计算其规则。 |
| 为 Roslyn 规则构建 .NET 项目 | `Directory.Build.props`/`.targets`、`.csproj` 的目标和属性函数、`nuget.config` 的源及其包中的构建文件、源生成器 | Roslyn 规则包不会启动：它会运行 `dotnet restore` 并用 MSBuild 加载项目，而 MSBuild 会运行上述所有内容。取而代之运行的是 C# 语法规则，并有警告说明。 | `dotnet restore` 和 MSBuild 加载项目，Roslyn 规则运行。 |

自带的插件以及安装在 CLI 旁边的任何插件无需信任即可加载，但需要构建项目的自带插件（Roslyn）只有在项目受信任时才会构建。插件在创建时会得知项目是否受信任（`@qualis/plugin-api` 中的 `PluginFactoryContext.trustProject`），如果不受信任，则不得运行项目的代码。

Ruby 规则包运行的 RuboCop 和 Brakeman 只读取项目的代码，不需要信任：它们在项目之外运行，不使用项目中可以指定要加载代码的 `.rubocop.yml` 和 `config/brakeman.yml`。

您可以通过以下三种方式之一信任项目：

- `qualis analyze --trust`（也可用 `qualis rules --trust`）；
- 环境变量 `QUALIS_TRUST=1`，例如在只构建您自己分支的流水线中；
- 在终端中，Qualis 会在运行配置中指定的任何内容、构建项目或读取可执行的 linter 配置之前询问，并准确列出这些内容：放在引号中，控制字符以转义形式显示（`\x1b`），使文本无法隐藏自身的一部分。在流水线中（设置了 `CI`）或输入不是终端时，没有人能回答，因此项目不受信任。输入在回答之前结束（Ctrl+D）时也是如此：项目不受信任，也不会记住任何内容。

在终端中给出的答案会按该文件夹的真实路径记住，保存在您自己的 `qualis.config.json` 中：`~/.config/qualis/`（设为绝对路径时使用 `$XDG_CONFIG_HOME/qualis/`，Windows 上为 `%APPDATA%\qualis\`），只有您能读取。只要将要运行的内容保持不变，答案就有效：当 `tests.run` 命令、插件或其代码、构建或可执行 linter 配置的内容发生变化时，Qualis 会再次询问。`qualis trust list` 显示已记住的答案，`qualis trust revoke [dir]` 忘记其中一个。`--trust` 和 `QUALIS_TRUST=1` 只信任一次运行，不会记住任何内容。

插件的代码是指它的文件夹（如果上级有 `package.json`，则为它的包）、其代码以相对路径提到的项目文件和文件夹（`"../shared/x.js"`），以及它导入的包及这些包的依赖。项目自带的内置插件副本也计算在内，因为受信任的项目会优先加载它。请将插件放在单独的文件夹中：在项目根目录中每个文件都计算在内，因此每次更改都会再次询问。当代码无法完整读取时，Qualis 每次都会询问，并说明答案不会被记住：没有指明文件的命令（`python3 -m plugin`）、离开被分析文件夹的链接或导入，或者超过 10,000 个文件或 128 MB。

有两点是已记住的答案不会跟踪的，因此在更新您曾信任的仓库时请检查它们：

- **`tests.run` 命令背后的脚本**，以及可执行 linter 配置所导入的文件：对于 `npm test`，计入的是命令文本，而不是 `package.json` 中的 `test` 脚本或它所运行的测试。
- **插件通过计算得出的名称找到的代码**，且位于其文件夹之外：运行时拼接的路径，未在 `import` 或 `require` 中写明的包。

信任绝不会从被分析的仓库读取：项目 `qualis.config.json` 中的 `trust` 键会使配置无效，分析随即停止。

您自己用 `--run-tests <command>` 传入的命令始终会运行：它们来自您，而不是来自仓库。`--no-run-tests` 仍会跳过所有命令。

## 每次都会告知您

Qualis 绝不会悄悄地保护您：每次拒绝仓库中的某些内容时，它都会说明。

- 上述每种情况以及下文所述的每个被跳过的链接，都是报告 `diagnostics` 中的一条**安全警告**（`"source": "security"`，如有相关文件则一并给出）。
- CLI 会在分析后将这些警告输出到 stderr，即使使用 `--quiet` 也是如此，摘要也会统计其数量。在 GitHub Actions 上，每条警告还是一个 `::warning` 注解，显示在运行记录和拉取请求中。
- 被拒绝的插件会使分析停止，并给出指明该插件的错误（退出代码 2），在 GitHub Actions 上还会作为 `::error` 注解。
- 在项目中找到的内置插件副本（例如提交到仓库的 `node_modules/@qualis/plugin-typescript`）不会加载，并会被报告：仓库中的插件副本可以运行任何代码，因此请检查其来源。
- Qualis UI 在项目概览的顶部显示安全警告。

## 仓库的 git 配置不会运行任何内容

Qualis 运行 `git` 来列出文件、查找新代码并描述修订版本。文件夹的 `.git/config` 属于您所分析的内容，而不属于您的计算机：下载的压缩包或共享的工作树可以设置 `core.fsmonitor`、过滤驱动（`filter.<name>.clean`、`process`）、diff 驱动（`textconv`、`diff.external`）、钩子或部分克隆的传输方式，而 git 会运行它们。Qualis 的每次 git 调用，无论在分析中还是在 Web UI 中，都会覆盖这些设置，只按提交读取子模块，不获取任何内容，也不会把项目中布局像 git 文件夹的文件夹当作仓库，因此它们都不会运行；如果某个驱动无法关闭（其名称包含 `=`），则不对该文件夹使用 git。此外，`git` 只在 `PATH` 中查找，绝不在被分析的文件夹中查找（否则在 Windows 上会运行提交到项目中的 `git.exe`）。

## 绝不读取或写入项目之外的文件

分析只读取被分析文件夹内的普通文件。只有当符号链接的目标也在该文件夹内时才会跟随；离开该文件夹的链接（指向 `~/.ssh/id_rsa`，或指向包含流水线机密的 `/proc/self/environ`）会被跳过并给出安全警告，因此其内容无法进入报告，即使使用 `--include-sources` 也不行。配置所匹配的覆盖率、测试和 linter 报告遵循相同的规则，这些报告中写明的文件路径也必须位于项目内。

对于不受信任的项目，写入也遵循相同的规则。其配置中的输出文件夹（`output.dir`）、以链接形式提交的 `.qualis` 或 `.qualis/history` 文件夹，以及 `dependencies.cacheDir`，都必须指向项目内部：

- 指向外部的输出文件夹会在写入任何内容之前停止分析（退出代码 2）：请用 `--output <dir>` 自行选择文件夹，或传入 `--trust`；
- 指向外部的缓存文件夹会替换为默认缓存文件夹，并给出安全警告。

## 依赖检查会发送什么

[依赖检查](dependencies.html)会将包的名称和版本发送给 OSV.dev、GitHub Advisory Database 和 NVD。来自私有注册表的包绝不会发送：即锁定文件中 `resolved` URL 不是公共 npm 注册表的包，以及 scope（或整个文件夹）被 `.npmrc` 或 `.yarnrc.yml` 指向其他注册表的包。一条说明会列出它们。将 `dependencies.privatePackages` 设为 `"check"` 则仍会发送，在 `dependencies.exclude` 中列出其他名称，或用 `--no-dependencies` 关闭检查。

- GitHub 令牌（`GITHUB_TOKEN`、`GH_TOKEN`、`QUALIS_GITHUB_TOKEN`）只会发送给 GitHub API：不会跟随指向其他主机的分页链接。被 GitHub 拒绝的令牌在本次运行中会被弃用并给出警告，改用匿名 API。
- 公告的文本以纯文本显示（会移除终端转义序列），并且只保留 `https://` 链接。

## 在 CI 中分析拉取请求

- 请在没有机密且只有只读令牌的作业中运行分析，在 GitHub 上使用 `on: pull_request`。绝不要在 `pull_request_target` 工作流或任何持有机密的作业中检出拉取请求的代码：无论 Qualis 做什么，拉取请求的构建和测试都会运行其代码。
- 请在单独的步骤中用您工作流的命令运行测试，并把报告交给 Qualis（`--tests`、`--coverage`）。不要依赖拉取请求配置中的 `tests.run`：fork 可以更改它。不要对来自 fork 的拉取请求设置 `--trust` 或 `QUALIS_TRUST`。
- 当拉取请求可能来自 fork 时，请从流水线安装 CLI（固定版本），而不是使用拉取请求自己的锁定文件：对 fork 的锁定文件执行 `npm ci` 就已经会运行由该 fork 选择的代码。
- `--include-sources` 会将被分析的文件复制到报告中。请只在允许阅读源代码的地方发布此类报告。

## Web UI

Qualis UI 没有登录功能：任何能访问它的人都能看到其文件夹中的项目及代码。它不写入任何内容。因此：

- 它默认监听 `127.0.0.1`（`qualis-ui start`、`pnpm ui`）。监听其他地址（`--host 0.0.0.0`、`QUALIS_HOST`）会让网络上的所有人获得同样的访问权限。
- 它只响应针对 `localhost`、回环或 IP 地址，或 `QUALIS_ALLOWED_HOSTS` 中所列名称的请求。这可以阻止 DNS 重绑定，即网页将自己的名称重新指向您的计算机以读取 UI。
- 读取以外的请求必须来自 UI 自己的源，因此其他网页无法发送它们（跨站请求伪造）。
- 它只运行自己的脚本（Content-Security-Policy，每个请求一个 nonce）。[合规证据](compliance-evidence.html)的文档来自项目，因此显示在一个不运行任何脚本、也不加载任何内容的框架中。
- 其他网站无法用框架嵌入它的页面。
- 在检出的仓库中，当 UI 的源代码比构建更新时，`pnpm ui` 会重新构建 UI，这样就不会提供没有这些保护的旧构建。

在反向代理之后或使用自己的主机名时（服务器上的 Docker 镜像），请将 `QUALIS_ALLOWED_HOSTS` 设为该名称；如果除您之外还有人能访问 UI，请用代理的身份验证来保护它。

## 局限

安全规则是语法层面的：它们查找危险的调用和模式，而不会追踪数据从进入程序到被使用的过程。安全评级 A 表示没有找到这些模式，而不表示代码是安全的。当安全很重要时，请同时使用专门的 SAST 工具。

## 报告漏洞

请参阅 [SECURITY.md](https://github.com/CERTIFIE/qualis/blob/main/SECURITY.md)。
