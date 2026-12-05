---
title: Server mode
description: Run Qualis UI as a shared server with sign-in (OpenID Connect, GitHub or passwords), project roles, CI uploads and an audit log.
---
Qualis UI has two modes, in the same application:

- **Local mode**, the default: no configuration, no login. The UI listens on `127.0.0.1` and trusts whoever can reach it, as described in [Install Qualis UI](ui-install.html).
- **Server mode**: people sign in, each one sees only the projects they have a role on, the CI sends its analyses with a token, and every sign-in and change is written to an audit log. It starts as soon as `QUALIS_AUTH` names a way to sign in.

A server that is missing a setting answers every request with `503` and the list of what is missing: it never serves without login by mistake.

## Quick start

```bash
docker run -d --name qualis -p 3000:3000 -v qualis-data:/data \
  -e QUALIS_AUTH=oidc \
  -e QUALIS_PUBLIC_URL=https://qualis.example.com \
  -e QUALIS_AUTH_SECRET="$(openssl rand -base64 32)" \
  -e QUALIS_OIDC_ISSUER=https://login.microsoftonline.com/<tenant-id>/v2.0 \
  -e QUALIS_OIDC_CLIENT_ID=<application-id> \
  -e QUALIS_OIDC_CLIENT_SECRET=<secret> \
  -e QUALIS_OIDC_NAME="Microsoft" \
  -e QUALIS_ADMINS=you@example.com \
  -e QUALIS_ALLOWED_EMAIL_DOMAINS=example.com \
  {{ui-image}}:latest
```

Put it behind a reverse proxy that terminates HTTPS (`QUALIS_PUBLIC_URL` must be `https`, except for `localhost`). Keep `QUALIS_AUTH_SECRET` the same across restarts: changing it signs everyone out. With npm, set the same variables and run `qualis-ui start --host 0.0.0.0 --data /var/lib/qualis`.

Server mode needs **Node.js 22.13** or later (the Docker image has it): accounts, roles, tokens and the audit log are kept in a SQLite file with Node.js's built-in driver, `qualis-auth.sqlite` in the data folder.

To try it first, a checkout of the repository runs it in containers with a test identity provider: `pnpm docker:up backend`, then open http://localhost:3001 (see `.docker/README.md`).

## Ways to sign in

`QUALIS_AUTH` lists them, comma-separated: `oidc`, `github`, `password`.

### OpenID Connect (`oidc`)

Any OpenID Connect provider: Microsoft Entra ID, Google Workspace, Okta, Keycloak, Auth0, Authentik, Zitadel. Register Qualis as a web application with the redirect URI

```
<QUALIS_PUBLIC_URL>/api/auth/callback/oidc
```

and set the issuer, the client id and the secret. Qualis reads the rest from `<issuer>/.well-known/openid-configuration` and uses PKCE. People are matched by e-mail address, so use an issuer that only your organisation's accounts can use: for Entra ID your tenant, never `common` or `organizations` (Qualis refuses them).

| Provider | `QUALIS_OIDC_ISSUER` |
|---|---|
| Microsoft Entra ID | `https://login.microsoftonline.com/<tenant-id>/v2.0` |
| Google Workspace | `https://accounts.google.com` (set `QUALIS_ALLOWED_EMAIL_DOMAINS`: any Google account can sign in otherwise) |
| Okta | `https://<org>.okta.com` (or the issuer of an authorization server) |
| Keycloak | `https://<host>/realms/<realm>` |
| Auth0 | `https://<tenant>.auth0.com` |

### GitHub (`github`)

Create an OAuth app (GitHub → Settings → Developer settings) with the callback URL `<QUALIS_PUBLIC_URL>/api/auth/callback/github`, and set `QUALIS_GITHUB_CLIENT_ID` and `QUALIS_GITHUB_CLIENT_SECRET`. Any GitHub user can then sign in: restrict them with `QUALIS_ALLOWED_EMAIL_DOMAINS`, and give roles only to the people who need them.

### E-mail and password (`password`)

For a server without an identity provider. Nobody can create an account by themselves: administrators add people, with a password, under **Access**. The first administrator's account is created at start-up from `QUALIS_ADMIN_PASSWORD` (at least 12 characters), for the first address of `QUALIS_ADMINS`; remove the variable once you have signed in. Passwords are hashed (scrypt), and sign-in attempts are rate-limited.

## Who sees what

| Role | Can |
|---|---|
| viewer | see a project: its analyses, issues, code, rules and dependencies |
| maintainer | also add analyses to it (Read analysis, or `qualis upload` with a token) |
| administrator | everything: every project, solutions, removing projects, people, roles, CI tokens and the audit log |

- Administrators are the addresses in `QUALIS_ADMINS`, and the people an administrator marks as such under **Access**.
- A role is on one project key, or on `*` (every project, including those added later). `QUALIS_DEFAULT_ROLE=viewer` gives everyone who signs in the viewer role on every project, which suits a small team.
- Someone without a role on a project gets "not found", as if it did not exist, on its pages and in the API. Solutions show only the projects one may see.
- To set roles before someone's first sign-in, add them under **Access** without a password: when they sign in with the identity provider, the account is linked by e-mail.

### Folders of the server

In local mode, **Import project** browses the computer's folders. On a server those are the server's folders, so the folder browser, Import project and Import as solution are **off** in server mode. With `QUALIS_LOCAL_FOLDERS=admin`, administrators can use them, for folders mounted in the container under `QUALIS_BROWSE_ROOT` (`/workspace` in Docker). Analyses normally arrive from the CI.

## Analyses from the CI

An administrator creates a token under **Access → CI tokens**, for one project key (or `*`), with an expiry. The token is shown once; Qualis keeps only its SHA-256. Store it as a secret of the pipeline, then after `qualis analyze`:

```bash
qualis upload --url https://qualis.example.com   # the token is read from QUALIS_TOKEN
```

`qualis upload` finds the report like `qualis validate` (on a solution root, it sends every project's report). When the report has no branch (a detached HEAD, as in most CI checkouts) it adds the branch of the CI run, from `GITHUB_HEAD_REF`/`GITHUB_REF_NAME`, `CI_COMMIT_REF_NAME`, `BUILD_SOURCEBRANCHNAME` or `BRANCH_NAME` (or `--branch`). `--dry-run` checks the report and the token without saving. It exits with `2` when an upload is refused.

GitHub Actions:

```yaml
      - run: npx qualis analyze --no-fail
      - run: npx qualis upload --url https://qualis.example.com
        env:
          QUALIS_TOKEN: ${{ secrets.QUALIS_TOKEN }}
```

The server keeps every analysis. A project with analyses of several branches gets a **Branch** select, and its history charts follow the branch of the analysis shown, so `main` is not mixed with feature branches.

Without the CLI, the same upload is one request:

```bash
curl -fsS -X POST -H "Authorization: Bearer $QUALIS_TOKEN" -H "Content-Type: application/json" \
  --data-binary @.qualis/report.json https://qualis.example.com/api/uploads
```

## Audit log

Administrators see it under **Access**: sign-ins (with address and browser), failed and refused sign-ins, sign-outs, uploads (by person or token, with branch), refused uploads, imports, removed projects, changes to solutions, people, roles and tokens. Entries older than `QUALIS_AUDIT_DAYS` (default 365) are removed at start-up. `GET /api/admin/audit?limit=5000` returns it as JSON for an administrator's session.

## Settings

| Variable | Default | Meaning |
|---|---|---|
| `QUALIS_AUTH` | none (local mode) | `oidc`, `github` and/or `password`, comma-separated. |
| `QUALIS_PUBLIC_URL` | required | The address people open, e.g. `https://qualis.example.com`: sign-in callbacks and cookies. Its host name is allowed in addition to `QUALIS_ALLOWED_HOSTS`. |
| `QUALIS_AUTH_SECRET` | required | At least 32 random characters; signs the session cookies. |
| `QUALIS_ADMINS` | required | E-mail addresses of the administrators, comma-separated. |
| `QUALIS_ALLOWED_EMAIL_DOMAINS` | anyone | Only these e-mail domains can sign in (administrators always can). |
| `QUALIS_DEFAULT_ROLE` | `none` | `viewer` or `maintainer` on every project for everyone who signs in. |
| `QUALIS_LOCAL_FOLDERS` | `off` | `admin`: administrators can import folders of the server. |
| `QUALIS_OIDC_ISSUER`, `QUALIS_OIDC_CLIENT_ID`, `QUALIS_OIDC_CLIENT_SECRET` | | With `oidc`. |
| `QUALIS_OIDC_NAME` | `Single sign-on` | Label of the sign-in button. |
| `QUALIS_OIDC_SCOPES` | `openid email profile` | Scopes asked for. |
| `QUALIS_GITHUB_CLIENT_ID`, `QUALIS_GITHUB_CLIENT_SECRET` | | With `github`. |
| `QUALIS_ADMIN_PASSWORD` | none | With `password`: creates the first administrator's password account when it is missing. |
| `QUALIS_AUTH_DB` | `<QUALIS_DATA_DIR>/qualis-auth.sqlite` | The database of accounts, roles, tokens and the audit log. Back it up with the data folder. |
| `QUALIS_AUDIT_DAYS` | `365` | Days the audit log is kept. |

The protections of local mode stay on: unknown host names are refused, requests that change data must come from the UI's own origin, and pages cannot be framed. Session cookies are `HttpOnly`, `SameSite=Lax`, and `Secure` over HTTPS.

## What is not there yet

- Storage is the data folder on disk (a Docker volume). Object storage (S3, R2, OVH, Vercel Blob) for serverless hosts such as Vercel, which have no persistent disk, is planned.
- One server process: the SQLite database and the project scan are not shared between replicas.
- Single sign-out at the identity provider, SCIM provisioning and SAML are not supported.
