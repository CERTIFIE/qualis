---
title: 安装 Qualis UI
description: 从 npm、容器镜像或仓库检出运行 Qualis UI，以及它读取的设置。
source: 1a6f1aa980b71ece
---
Qualis UI 是展示 `qualis` 命令结果的 Web 应用。它是可选的：没有它 CLI 也能工作。运行后，请[连接您的仓库](web-ui.html)。

## 使用 npm

您需要 **Node.js 20.19** 或更高版本。安装 `qualis-ui` 命令，并在用 `qualis analyze` 分析过的仓库中启动它：

```bash
npm install --global {{npm-scope}}/qualis-ui{{npm-tag}}
cd ~/projects/my-app
qualis-ui start
```

它在 http://127.0.0.1:3000 （或下一个可用端口）上展示该文件夹的项目：如果文件夹包含 `.qualis/`，则展示文件夹本身，以及其下的项目；对于作为解决方案分析的文件夹（`.qualis/solution.json` 比其自身的报告更新），则展示一个[解决方案](web-ui.html#solutions)。它在每次访问时读取 `.qualis` 文件夹，不写入任何内容。按 Ctrl+C 停止。如果已安装 CLI，`qualis ui` 会运行同一命令。

安装在项目中时（`npm install --save-dev {{npm-scope}}/qualis-ui`，然后在项目的任意文件夹中运行 `npx qualis-ui start`），它展示该项目；全局安装时（`npm install --global`，或不安装而使用 `npx {{npm-scope}}/qualis-ui start`），展示当前文件夹。

| 选项 | 含义 |
|---|---|
| `[dir...]` | 要展示其项目的文件夹（默认：安装它的项目，否则为当前文件夹）。 |
| `-p, --port <n>` | 端口（默认：3000，或下一个可用端口）。 |
| `--host <address>` | 监听地址（默认 `127.0.0.1`：仅限本机）。`0.0.0.0` 使其可从其他计算机访问，那些计算机便能看到这些项目及其代码。 |
| `--browse-root <dir>` | 同时展示此文件夹下的所有项目。 |
| `--open` | 打开浏览器。 |

要更新它，再次运行同样的 `npm install`。

## 使用 Docker

每个版本都会将 Qualis UI 发布为容器镜像 `{{ui-image}}`（正式版本的标签为 `latest`，测试版为 `beta`，或使用确切版本 `{{version}}`）。将包含仓库的文件夹挂载到 `/workspace`：其下每个分析过的项目都会展示。

```bash
docker run -d --name qualis-ui -p 127.0.0.1:3000:3000 \
  -v ~/projects:/workspace:ro \
  {{ui-image}}:latest
```

打开 http://localhost:3000 。对 `/workspace` 的只读访问就足够了：UI 不写入任何内容。容器以非 root 用户运行，并在 `/api/health` 上响应健康检查。

UI 没有登录：任何能访问它的人都能看到所挂载文件夹的代码和报告。`-p 127.0.0.1:3000:3000` 仅在本机发布它。在容器内部，它按 Docker 的需要监听所有接口；只有在您信任的网络中才应将它发布到网络（`-p 3000:3000`），并将人们输入的主机名添加到 `QUALIS_ALLOWED_HOSTS`。

要更新它，请拉取新镜像并重新启动容器：UI 自身不保存任何状态。

```bash
docker pull {{ui-image}}:latest
docker rm -f qualis-ui
# then the same docker run as above
```

## 从源代码运行

从[仓库检出](contributing.html#build-from-source)运行：

```bash
pnpm install
pnpm ui
```

它在 http://127.0.0.1:3000 （仅限本机；`QUALIS_HOST=0.0.0.0` 对网络开放）上展示检出本身的项目，或所指定文件夹的项目（`pnpm ui ~/projects`）。`pnpm ui:dev` 则运行 Next.js 开发服务器。

要自行构建镜像，请在仓库根目录执行（镜像会复制文档页面，因此请先构建文档）：

```bash
pnpm docs:build
docker build -f packages/ui/Dockerfile -t qualis-ui .
```

## 设置

| 变量 | 默认值 | 含义 |
|---|---|---|
| `QUALIS_FOLDERS` | `qualis-ui start` 和 `pnpm ui` 的文件夹 | 要展示其项目的文件夹，分隔方式与 `PATH` 相同。 |
| `QUALIS_BROWSE_ROOT` | 无（`--browse-root` 配合 `qualis-ui start`），Docker 中为 `/workspace` | 展示其中所有项目的文件夹；符号链接不能指向其外部。 |
| `QUALIS_SCAN_INTERVAL_MS` | `2000` | 两次读取项目文件夹之间的最短时间。 |
| `QUALIS_DOCS_DIR` | Docker 中为 `/app/docs`，使用 `pnpm ui` 时为仓库的 `docs/site/data` | 在**文档**下展示的文档页面。 |
| `PORT` | `3000` | HTTP 端口（使用 `qualis-ui start` 时为 `--port`）。 |
| `QUALIS_HOST` | 使用 `pnpm ui` 时为 `127.0.0.1` | `pnpm ui` 监听的地址（使用 `qualis-ui start` 时为 `--host`）。 |
| `QUALIS_ALLOWED_HOSTS` | 无 | 除 `localhost` 和 IP 地址外 UI 会响应的主机名，以逗号分隔（`*`：任意）。当通过自己的名称访问 UI 时（例如位于反向代理之后），请设置它。请参阅[安全模型](security.html#the-web-ui)。 |

下一步：[使用 Qualis UI](web-ui.html)。
