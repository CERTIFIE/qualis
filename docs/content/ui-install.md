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

It serves http://127.0.0.1:3000, or the next free port, and imports the folder as it was last analysed: as a project if it contains `.qualis/report.json`, as a [solution](web-ui.html) if it was analysed as one (`.qualis/solution.json` newer than its own report) or its subfolders have analyses. Stop it with Ctrl+C. With the CLI installed, `qualis ui` runs the same command.

What the UI remembers depends on where it is installed:

- **In a project** (`npm install --save-dev {{npm-scope}}/qualis-ui`, then `npx qualis-ui start`, from any folder of the project): it imports that project and keeps nothing after Ctrl+C, so every start shows the project as its `.qualis` is now.
- **Globally** (`npm install --global`, or `npx {{npm-scope}}/qualis-ui start` without installing it): it imports the current folder and remembers every imported project in `~/.qualis-ui`. A folder imported earlier as one project and analysed since as a solution becomes the solution, and its old project is removed from the UI (unless it has uploaded analyses).

| Option | Meaning |
|---|---|
| `[dir]` | Folder to import (default: the project it is installed in, otherwise the current folder). |
| `-p, --port <n>` | Port (default: 3000, or the next free one). |
| `--host <address>` | Address to listen on (default `127.0.0.1`: only this computer). `0.0.0.0` makes it reachable from other computers, which then see the folders you import. |
| `--data <dir>` | Where the list of projects and uploaded analyses are kept (default `~/.qualis-ui` when installed globally, nothing kept when installed in a project). |
| `--browse-root <dir>` | Folder Import project can browse (default: your home folder, or the parent of `dir` when it is outside it). |
| `--no-import` | Start without importing a folder. |
| `--open` | Open the browser. |

To update it, run the same `npm install` again.

## With Docker

Every release publishes Qualis UI as a container image, `{{ui-image}}` (tag `latest` for official releases, `beta` for beta builds, or the exact version `{{version}}`). Mount the folder that contains your repositories under `/workspace`, and keep the UI's own data in a volume:

```bash
docker run -d --name qualis-ui -p 3000:3000 \
  -v ~/projects:/workspace:ro \
  -v qualis-data:/data \
  {{ui-image}}:latest
```

Open http://localhost:3000. Read-only access to `/workspace` is enough: the UI never writes into your repositories. The container runs as a non-root user and answers health checks on `/api/health`.

To update it, pull the new image and start the container again: projects and settings stay in the `qualis-data` volume.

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

It serves http://127.0.0.1:3000 (only this computer; `QUALIS_HOST=0.0.0.0` serves the network), keeps its data in `.qualis-ui/` of the checkout and lets Import project browse your home folder. `pnpm ui:dev` runs the Next.js development server instead.

To build the image yourself, from the repository root (the image copies the documentation pages, so build them first):

```bash
pnpm docs:build
docker build -f apps/ui/Dockerfile -t qualis-ui .
```

## Settings

| Variable | Default | Meaning |
|---|---|---|
| `QUALIS_DATA_DIR` | `~/.qualis-ui` with `qualis-ui start` (or `--data`), `/data` in Docker, `.qualis-ui/` with `pnpm ui` | Registered projects and solutions (`projects.json`) and uploaded analyses (`uploads/<project>/`). |
| `QUALIS_BROWSE_ROOT` | your home folder with `qualis-ui start` (or `--browse-root`) and `pnpm ui`, `/workspace` in Docker | The only part of the disk the folder browser can see; symbolic links and `..` cannot leave it. |
| `QUALIS_MAX_UPLOAD_MB` | `50` | Largest report.json Read analysis accepts. |
| `QUALIS_SCAN_INTERVAL_MS` | `2000` | Minimum time between two reads of the project folders. |
| `QUALIS_DOCS_DIR` | `/app/docs` in Docker, `docs/site/app` of the repository with `pnpm ui` | The documentation pages shown under **Docs**. |
| `PORT` | `3000` | HTTP port (`--port` with `qualis-ui start`). |
| `QUALIS_HOST` | `127.0.0.1` with `pnpm ui` | Address `pnpm ui` listens on (`--host` with `qualis-ui start`). |
| `QUALIS_ALLOWED_HOSTS` | none | Host names the UI answers besides `localhost` and IP addresses, comma-separated (`*`: any). Set it when the UI is reached under a name of its own, e.g. behind a reverse proxy. See [Security model](security.html#the-web-ui). |

To share one UI with a team, with sign-in and project roles, see [Server mode](server-mode.html).

Next: [Use Qualis UI](web-ui.html).
