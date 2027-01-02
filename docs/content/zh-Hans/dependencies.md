---
title: 有漏洞的依赖
description: 根据 OSV.dev、GitHub Advisory Database 和 NIST NVD 检查锁定文件中的包版本。
source: ff7d0f92ee872f18
---
`qualis analyze` 读取项目锁定的包版本，并在三个公开的公告数据库中逐一检查。发现的每个漏洞都是一个类型为**漏洞**的问题，位于声明该版本的锁定文件（或项目文件）的相应行上，因此会计入安全评级、质量门禁、报告、SARIF 和 Web UI。UI 的**依赖**选项卡会列出它们以及受影响和已修复的版本。

## 读取的内容

| 生态系统 | 清单文件（最精确的优先） |
| --- | --- |
| npm | `package-lock.json`、`npm-shrinkwrap.json`、`pnpm-lock.yaml`（v5 到 v9）、`yarn.lock`（classic 和 Berry） |
| NuGet | `packages.lock.json`；运行 `dotnet restore` 之后的 `obj/project.assets.json`（包括传递的包）；否则为 `*.csproj`/`*.fsproj`/`*.vbproj` 中的 `PackageReference` 版本，配合 `Directory.Packages.props`；`packages.config` |
| RubyGems | `Gemfile.lock` (或 `gems.locked`) |

作为 npm、pnpm 或 yarn 工作区成员的项目通常没有自己的锁定文件：这时 Qualis 会在上级文件夹中查找，最远到工作区根目录（`package.json` 中有 `workspaces` 或存在 `pnpm-workspace.yaml` 的文件夹），绝不超出 git 工作树，并且只从中读取该项目使用的包：它自己的依赖、它所依赖的工作区包的依赖，以及这些依赖的传递依赖。问题会标在项目的 `package.json` 上，位于引入该包的直接依赖所在的行。

链接、工作区成员、`file:` 依赖和 git 依赖不是已发布的包，会被跳过。除此之外不会悄悄跳过任何内容：没有锁定文件的 `package.json`、没有 `Gemfile.lock` 的 `Gemfile`、NuGet 版本范围（`[3.0,4.0)`）或无法读取的清单文件，都会在诊断信息中给出警告。

## 来源

| 来源 | 用途 |
| --- | --- |
| [OSV.dev](https://osv.dev/) | 查找每个包版本的漏洞（汇集 GitHub、npm、NuGet 和其他数据库；也会标记恶意包）。 |
| [GitHub Advisory Database](https://github.com/advisories) | 查找每个包版本经过审核的 GitHub 安全公告，包括严重程度、CVSS 和首个修复版本。 |
| [NIST NVD](https://nvd.nist.gov/) | 确认另外两个来源发现的每个 CVE，并给出其 CVSS 分数和 CWE。NVD 按 CPE 而不是包名索引产品，因此按包查询会得到错误的匹配。 |

具有多个 id（CVE、GHSA、OSV）的同一漏洞会合并为一个条目，列出所有 id 以及报告它的来源。严重程度取各来源给出的最高值；修复版本取各来源所列首个修复版本中最高的一个。

问题的严重程度：critical → critical，high → major，medium → minor，low → info，未知 → major，恶意包 → blocker。在 `rules` 中为规则 `dependencies:vulnerable-dependency` 设置的严重程度适用于全部漏洞；`"off"` 会在报告中保留列表但不产生问题。

## 无法访问某个来源时

报告始终会说明检查了什么。每个来源在报告的 `dependencies.sources` 中都有一个状态（`ok`、`partial`、`failed`、`disabled`），除 `ok` 以外的状态都是诊断信息中的**警告**，CLI 也会在摘要旁输出，并显示在“依赖”选项卡上。来源不可用时，如有缓存的结果就使用它们，并在警告中注明其日期。

## 缓存、离线使用和 CI

结果会在用户的缓存文件夹（`$XDG_CACHE_HOME/qualis/advisories`、`~/.cache/qualis/advisories`、`%LOCALAPPDATA%\qualis\advisories`）中保留 24 小时。在 CI 中，请在各次运行之间保留该文件夹（例如使用 `actions/cache`），以减少请求。

- `--offline`（或 `"offline": true`）只使用缓存：不在缓存中的包会报告为未检查。
- `--no-dependencies`（或 `"enabled": false`）跳过检查。
- 在代理之后，Node.js 只有在设置 `NODE_USE_ENV_PROXY=1` 时才使用 `HTTPS_PROXY`（Node.js 22.21 或更高版本）。

可选的凭据，从环境中读取：

| 变量 | 效果 |
| --- | --- |
| `GITHUB_TOKEN`（或 `GH_TOKEN`、`QUALIS_GITHUB_TOKEN`） | GitHub 速率限制为每小时 5,000 次请求，而不是 60 次。任何令牌都可以，不需要权限范围。 |
| `NVD_API_KEY` | NVD 速率限制为 30 秒内 50 次请求，而不是 5 次（[申请密钥](https://nvd.nist.gov/developers/request-an-api-key)）。没有它时，CVE 较多的项目第一次检查需要一些时间。 |

## 测试数据、示例和文档

测试、fixture、示例、样例和文档文件夹（`**/test/**`、`**/tests/**`、`**/__tests__/**`、`**/fixtures/**`、`**/__fixtures__/**`、`**/testdata/**`、`**/example(s)/**`、`**/sample(s)/**`、`**/docs/**`）中的锁定文件描述的是测试或示例所安装的内容，而不是项目发布的内容：它们不会被检查，并会在一条说明中列出。将 `dependencies.skipPaths` 设为其他 glob，或设为 `[]` 以检查所有锁定文件。

如果没有任何锁定文件锁定某个带有依赖的 `package.json`，就会报告它：既没有自己的锁定文件，也没有上级锁定文件将其文件夹列为工作区成员。

## 什么都无法检查时

没有任何来源能检查的包版本会计入 `measures.overall.uncheckedDependencies`。这时安全评级只涵盖代码和已检查的包，摘要也会说明这一点。质量门禁中本应通过的整体条件 `securityRating` 或 `vulnerabilities` 的数据不完整，并遵循 `onNoData`：默认为警告，使用 `--strict` 时和在 CI 中则为不通过。请参阅[质量门禁](quality-gate.html#no-data)。

## 隐私

包的名称和版本会发送给 OSV.dev 和 GitHub，CVE 的 id 会发送给 NVD；不会发送任何源代码。

来自私有注册表的包绝不会发送：即锁定文件中 `resolved` URL 不是公共 npm 注册表的包（`registry.npmjs.org`、`registry.yarnpkg.com`），以及被 `.npmrc`（`@acme:registry=…`、`registry=…`）或 `.yarnrc.yml`（`npmScopes`、`npmRegistryServer`）指向其他注册表的包。来自 `rubygems.org` 以外来源的 gem 也是如此。一条说明会列出它们；它们不会被检查。将 `privatePackages` 设为 `"check"` 则仍会发送。请在 `exclude` 中列出其他私有名称。

GitHub 令牌只会发送给 `api.github.com`。被 GitHub 拒绝的令牌（HTTP 401）在本次运行中会被弃用并给出警告，改用匿名 API。

## 配置

```json title="qualis.config.json"
{
  "dependencies": {
    "sources": ["osv", "github", "nvd"],
    "cacheHours": 24,
    "timeoutSeconds": 120,
    "exclude": ["@acme/*"],
    "ignore": [
      { "id": "CVE-2021-23337", "package": "lodash", "reason": "template() is never called", "until": "2027-03-31" }
    ]
  }
}
```

已接受的漏洞（`ignore`）仍保留在报告中，标记为已接受，但不产生问题；在 `until` 之后会再次报告，并附带警告。不匹配任何内容的 `ignore` 条目会被指出，以便您将其移除。
