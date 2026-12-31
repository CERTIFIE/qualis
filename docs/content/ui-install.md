---
title: Install Qualis UI
description: Run Qualis UI from npm, from its container image or from a checkout of the repository, and the settings it reads.
---
Qualis UI is a web application that shows the results of the `qualis` command. It is optional: the CLI works without it. Once it runs, [connect your repositories](web-ui.html).

## With npm

You need **Node.js 20.19** or later. Install the `qualis-ui` command and start it in a repository you analyzed with `qualis analyze`:

```bash
npm install --global {{npm-scope}}/qualis-ui{{npm-tag}}
cd ~/projects/my-app
qualis-ui start
```

It serves http://127.0.0.1:3000, or the next free port, on the projects of the folder: the folder itself if it contains `.qualis/`, the projects below it, and a [solution](web-ui.html#solutions) for a folder analysed as one (`.qualis/solution.json` newer than its own report). It reads the `.qualis` folders at every visit and writes nothing. Stop it with Ctrl+C. With the CLI installed, `qualis ui` runs the same command.

Installed in a project (`npm install --save-dev {{npm-scope}}/qualis-ui`, then `npx qualis-ui start` from any folder of the project), it shows that project; installed globally (`npm install --global`, or `npx {{npm-scope}}/qualis-ui start` without installing it), the current folder.

| Option | Meaning |
|---|---|
| `[dir...]` | Folders whose projects are shown (default: the project it is installed in, otherwise the current folder). |
| `-p, --port <n>` | Port (default: 3000, or the next free one). |
| `--host <address>` | Address to listen on (default `127.0.0.1`: only this computer). `0.0.0.0` makes it reachable from other computers, which then see these projects and their code. |
| `--browse-root <dir>` | Also show every project below this folder. |
| `--open` | Open the browser. |

To update it, run the same `npm install` again.

## With Docker

Every release publishes Qualis UI as a container image, `{{ui-image}}` (tag `latest` for official releases, `beta` for beta builds, or the exact version `{{version}}`). Mount the folder that contains your repositories under `/workspace`: every analysed project below it is shown.

```bash
docker run -d --name qualis-ui -p 127.0.0.1:3000:3000 \
  -v ~/projects:/workspace:ro \
  {{ui-image}}:latest
```

Open http://localhost:3000. Read-only access to `/workspace` is enough: the UI writes nothing. The container runs as a non-root user and answers health checks on `/api/health`.

The UI has no login: whoever reaches it sees the code and the reports of the mounted folders. `-p 127.0.0.1:3000:3000` publishes it only on this computer. Inside the container it listens on every interface, as Docker needs; publish it on the network (`-p 3000:3000`) only on a network you trust, and add the host names people type to `QUALIS_ALLOWED_HOSTS`.

To update it, pull the new image and start the container again: the UI keeps no state of its own.

```bash
docker pull {{ui-image}}:latest
docker rm -f qualis-ui
# then the same docker run as above
```

## From the source code

From a [checkout of the repository](contributing.html#build-from-source):

```bash
pnpm install
pnpm ui
```

It serves http://127.0.0.1:3000 (only this computer; `QUALIS_HOST=0.0.0.0` serves the network) on the projects of the checkout itself, or of the folders given (`pnpm ui ~/projects`). `pnpm ui:dev` runs the Next.js development server instead.

To build the image yourself, from the repository root (the image copies the documentation pages, so build them first):

```bash
pnpm docs:build
docker build -f packages/ui/Dockerfile -t qualis-ui .
```

## Settings

| Variable | Default | Meaning |
|---|---|---|
| `QUALIS_FOLDERS` | the folders of `qualis-ui start` and `pnpm ui` | Folders whose projects are shown, separated like `PATH`. |
| `QUALIS_BROWSE_ROOT` | none (`--browse-root` with `qualis-ui start`), `/workspace` in Docker | A folder whose projects are all shown; symbolic links cannot leave it. |
| `QUALIS_SCAN_INTERVAL_MS` | `2000` | Minimum time between two reads of the project folders. |
| `QUALIS_DOCS_DIR` | `/app/docs` in Docker, `docs/site/data` of the repository with `pnpm ui` | The documentation pages shown under **Docs**. |
| `PORT` | `3000` | HTTP port (`--port` with `qualis-ui start`). |
| `QUALIS_HOST` | `127.0.0.1` with `pnpm ui` | Address `pnpm ui` listens on (`--host` with `qualis-ui start`). |
| `QUALIS_ALLOWED_HOSTS` | none | Host names the UI answers besides `localhost` and IP addresses, comma-separated (`*`: any). Set it when the UI is reached under a name of its own, e.g. behind a reverse proxy. See [Security model](security.html#the-web-ui). |

Next: [Use Qualis UI](web-ui.html).
