---
title: Server mode
description: Share Qualis UI with sign-in (a link sent by e-mail, OpenID Connect or GitHub), project roles, CI uploads and an audit log.
---
Qualis UI is the same application on your computer and on a server. What decides the login is whether anybody has access:

- **Nobody added** (the default): no login. The UI listens on `127.0.0.1` and trusts whoever can reach it, as described in [Install Qualis UI](ui-install.html).
- **At least one person added**: everyone signs in, each one sees only the projects they have a role on, the CI sends its analyses with a token, and every sign-in and change is written to an audit log.

## Quick start

On a computer or a virtual machine (OVH, AWS EC2, …), with npm:

```bash
qualis-ui add you@example.com          # the first person added is an administrator
qualis-ui start -a 0.0.0.0 -p 3030 --url https://qualis.example.com
```

`qualis-ui add` takes only the e-mail address: that person signs in with a link sent to it. `qualis-ui users` lists the people and `qualis-ui remove <email>` takes access away; the commands work while the UI runs. `start` refuses to listen on the network while nobody has access, unless you pass `--insecure`.

With Docker, where there is no terminal to run `qualis-ui add`, the addresses in `QUALIS_ADMINS` get access at start-up:

```bash
docker run -d --name qualis -p 3000:3000 -v qualis-data:/data \
  -e QUALIS_PUBLIC_URL=https://qualis.example.com \
  -e QUALIS_ADMINS=you@example.com \
  -e QUALIS_SMTP_URL=smtp://user:password@smtp.example.com:587 \
  -e QUALIS_MAIL_FROM="Qualis <qualis@example.com>" \
  {{ui-image}}:latest
```

Put it behind a reverse proxy that terminates HTTPS and give its address with `--url` or `QUALIS_PUBLIC_URL`: the sign-in links point to it. Plain `http` on another address than `localhost` works only with `QUALIS_ALLOW_HTTP=1` (`qualis-ui start` sets it, with a warning), because links and session cookies would cross the network unencrypted. The secret that signs the session cookies is made once and kept in `server.json` in the data folder; `QUALIS_AUTH_SECRET` replaces it (changing it signs everyone out).

Sign-in needs **Node.js 22.13** or later (the Docker image has it): accounts, roles, tokens and the audit log are kept in a SQLite file with Node.js's built-in driver, `qualis-auth.sqlite` in the data folder. A server that is missing a setting answers every request with `503` and the list of what is missing: it never serves without login by mistake.

To try it first, a checkout of the repository runs it in containers with a test identity provider: `pnpm docker:up backend`, then open http://localhost:3001 (see `.docker/README.md`).

## Ways to sign in

### A link by e-mail

The default, and always on unless `QUALIS_AUTH` leaves it out. Someone with access enters their address on the sign-in page and receives a link that works once, for 15 minutes. Nobody can create an account by themselves: an address without access gets the same answer and no e-mail. Requests for links are rate-limited.

The e-mail goes through SMTP (`QUALIS_SMTP_URL`, any provider: your organisation's server, Amazon SES, Mailgun, …) or the [Resend](https://resend.com) API (`QUALIS_RESEND_API_KEY`), from `QUALIS_MAIL_FROM`. With neither, the server writes the link to its output (the terminal of `qualis-ui start`, or `docker logs`), for you to pass on: fine for a few people.

### OpenID Connect

Any OpenID Connect provider: Microsoft Entra ID, Google Workspace, Okta, Keycloak, Auth0, Authentik, Zitadel. Register Qualis as a web application with the redirect URI

```
<QUALIS_PUBLIC_URL>/api/auth/callback/oidc
```

and set `QUALIS_OIDC_ISSUER`, `QUALIS_OIDC_CLIENT_ID` and `QUALIS_OIDC_CLIENT_SECRET`: the sign-in page gets a button. Qualis reads the rest from `<issuer>/.well-known/openid-configuration` and uses PKCE. People are matched by e-mail address, so use an issuer that only your organisation's accounts can use: for Entra ID your tenant, never `common` or `organizations` (Qualis refuses them).

| Provider | `QUALIS_OIDC_ISSUER` |
|---|---|
| Microsoft Entra ID | `https://login.microsoftonline.com/<tenant-id>/v2.0` |
| Google Workspace | `https://accounts.google.com` (set `QUALIS_ALLOWED_EMAIL_DOMAINS`: any Google account can sign in otherwise) |
| Okta | `https://<org>.okta.com` (or the issuer of an authorization server) |
| Keycloak | `https://<host>/realms/<realm>` |
| Auth0 | `https://<tenant>.auth0.com` |

With single sign-on, people of the allowed domains get an account at their first sign-in, without being added; they see nothing until they have a role (or set `QUALIS_DEFAULT_ROLE`).

### GitHub

Create an OAuth app (GitHub → Settings → Developer settings) with the callback URL `<QUALIS_PUBLIC_URL>/api/auth/callback/github`, and set `QUALIS_GITHUB_CLIENT_ID` and `QUALIS_GITHUB_CLIENT_SECRET`. Any GitHub user can then sign in: restrict them with `QUALIS_ALLOWED_EMAIL_DOMAINS`, and give roles only to the people who need them.

## Who sees what

| Role | Can |
|---|---|
| viewer | see a project: its analyses, issues, code, rules and dependencies |
| maintainer | also add analyses to it (Read analysis, or `qualis upload` with a token) |
| administrator | everything: every project, solutions, removing projects, people, roles, CI tokens and the audit log |

- Administrators are the addresses in `QUALIS_ADMINS`, and the people an administrator marks as such under **Access**.
- A role is on one project key, or on `*` (every project, including those added later). `QUALIS_DEFAULT_ROLE=viewer` gives everyone who signs in the viewer role on every project, which suits a small team.
- Someone without a role on a project gets "not found", as if it did not exist, on its pages and in the API. Solutions show only the projects one may see.
- People can be added under **Access** too, or with `qualis-ui add <email> --role viewer|maintainer [--project <key>]` (or `--admin`). Someone added who then signs in with the identity provider keeps the same account: it is linked by e-mail.

### Folders of the server

In local mode, **Import project** browses the computer's folders. On a server those are the server's folders, so once sign-in is on only administrators can use the folder browser, Import project and Import as solution, and only with `QUALIS_LOCAL_FOLDERS=admin` (the default of `qualis-ui start`; off in the Docker image, where the folders are those mounted under `/workspace`). Analyses normally arrive from the CI.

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
| `QUALIS_AUTH` | sign-in when someone has access | `off`: never sign in. Or the ways to sign in, comma-separated (`magic-link`, `oidc`, `github`): sign-in always on, even before anybody is added. |
| `QUALIS_PUBLIC_URL` | `http://localhost:<port>` | The address people open, e.g. `https://qualis.example.com`: sign-in links, callbacks and cookies. Its host name is allowed in addition to `QUALIS_ALLOWED_HOSTS`. `qualis-ui start --url` sets it. |
| `QUALIS_AUTH_SECRET` | made once, in `server.json` | At least 32 random characters; signs the session cookies. |
| `QUALIS_ADMINS` | none | E-mail addresses of administrators, comma-separated: they get access at start-up and stay administrators. |
| `QUALIS_ALLOWED_EMAIL_DOMAINS` | anyone | Only these e-mail domains can be added or sign in (administrators always can). |
| `QUALIS_DEFAULT_ROLE` | `none` | `viewer` or `maintainer` on every project for everyone who signs in. |
| `QUALIS_LOCAL_FOLDERS` | `off` (`admin` with `qualis-ui start`) | `admin`: administrators can import folders of the server. |
| `QUALIS_SMTP_URL` | none | SMTP server for the sign-in e-mails, e.g. `smtp://user:password@smtp.example.com:587` (`smtps://` for port 465). |
| `QUALIS_RESEND_API_KEY` | none | Sends them with Resend instead. |
| `QUALIS_MAIL_FROM` | `Qualis <qualis@<host of QUALIS_PUBLIC_URL>>` | Sender of the sign-in e-mails. |
| `QUALIS_ALLOW_HTTP` | off | `1`: allow a plain `http` public address other than `localhost`. |
| `QUALIS_OIDC_ISSUER`, `QUALIS_OIDC_CLIENT_ID`, `QUALIS_OIDC_CLIENT_SECRET` | | Single sign-on with OpenID Connect. |
| `QUALIS_OIDC_NAME` | `Single sign-on` | Label of the sign-in button. |
| `QUALIS_OIDC_SCOPES` | `openid email profile` | Scopes asked for. |
| `QUALIS_GITHUB_CLIENT_ID`, `QUALIS_GITHUB_CLIENT_SECRET` | | Sign-in with GitHub. |
| `QUALIS_AUTH_DB` | `<QUALIS_DATA_DIR>/qualis-auth.sqlite` | The database of accounts, roles, tokens and the audit log. Back it up with the data folder. |
| `QUALIS_AUDIT_DAYS` | `365` | Days the audit log is kept. |

The protections of the UI without sign-in stay on: unknown host names are refused, requests that change data must come from the UI's own origin, and pages cannot be framed. Session cookies are `HttpOnly`, `SameSite=Lax`, and `Secure` over HTTPS.

## What is not there yet

- Storage is the data folder on disk (a Docker volume). Object storage (S3, R2, OVH, Vercel Blob) for serverless hosts such as Vercel, which have no persistent disk, is planned.
- One server process: the SQLite database and the project scan are not shared between replicas.
- Single sign-out at the identity provider, SCIM provisioning and SAML are not supported.
