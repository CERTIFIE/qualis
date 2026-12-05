# Docker: run and test Qualis UI

Compose files to try the app in containers. You need Docker with the compose plugin (Docker Desktop is enough), and
`pnpm install` once in the repository: the first `docker:up` builds the documentation pages the image shows.

| Command | What it does |
|---|---|
| `pnpm docker:up` | Builds the UI image and starts both setups below |
| `pnpm docker:up frontend` | Only local mode |
| `pnpm docker:up backend` | Only server mode with its test identity provider |
| `pnpm docker:down` | Stops and removes the containers (data stays in the volumes; `pnpm docker:down --volumes` removes it too) |
| `pnpm docker:test` | Builds the repository and runs the whole test suite in a clean Node.js 22 container |

## Frontend: local mode (`compose.frontend.yml`)

http://localhost:3000, no login, as on a developer's computer. **Import project** browses this repository, mounted
read-only under `/workspace` (`QUALIS_WORKSPACE=/path` mounts another folder): run `qualis analyze` in a folder,
then import it. **Read analysis** uploads any `report.json`.

## Backend: server mode (`compose.backend.yml`)

http://localhost:3001, with sign-in, project roles, CI tokens and the audit log.

- **Administrator**: `admin@example.com` (`QUALIS_ADMINS`). Ask for a sign-in link on the login page: this server
  sends no e-mail, so the link goes to its log; `pnpm docker:link` prints the last one. **Access** (menu at the top
  right) manages people, roles and CI tokens and shows the audit log.
- **Test SSO**: an OpenID Connect provider on http://localhost:3200. Any user name and any password sign in, as
  `<name>@example.com`. A new person sees nothing until the administrator gives them a role.
- **CI upload**: create a token under Access, then from the repository:

  ```bash
  pnpm qualis analyze --no-fail
  QUALIS_TOKEN=qls_… pnpm qualis upload --url http://localhost:3001
  ```

- Administrators can also import folders of this repository (`QUALIS_LOCAL_FOLDERS=admin`).

These settings are for testing only: the secret and the identity provider are public. For a real
server see the [Server mode](../docs/content/server-mode.md) documentation.

Ports: `QUALIS_UI_PORT` (3000) and `QUALIS_SERVER_PORT` (3001); the identity provider always uses 3200.
