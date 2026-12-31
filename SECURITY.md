# Security policy

## Reporting a vulnerability

Please do not open a public issue for a vulnerability. Report it privately with
GitHub's [private vulnerability reporting](https://github.com/CERTIFIE/qualis/security/advisories/new)
on this repository. Include the version, the steps or a minimal repository
that reproduces it, and the impact you see.

We acknowledge reports within a few working days, agree on a fix and a
disclosure date with you, and credit you in the advisory unless you prefer
otherwise.

## Supported versions

Fixes are released for the latest minor version published on npmjs.

## Qualis UI

Qualis UI is a read-only viewer: it shows the `.qualis` folders and the code of
the projects it is started on, writes nothing, and has no upload, import or
delete. It has no login either: whoever can reach it sees those reports and that
code.

- `qualis ui`, `qualis-ui start` and `pnpm ui` listen on `127.0.0.1` (this
  computer only). With Docker, publish the port as `-p 127.0.0.1:3000:3000` and
  mount the repositories read-only (`:ro`).
- Expose it on a network (`--host`, `QUALIS_HOST`, `-p 3000:3000`) only when
  everyone on that network may read those repositories, or behind a reverse proxy
  that asks for a login.
- It answers `localhost`, IP addresses and the names in `QUALIS_ALLOWED_HOSTS`:
  requests for other host names and cross-site requests are refused. Its
  Content-Security-Policy runs only its own scripts.

## Security model

What Qualis runs and reads when it analyses a repository, and how to analyse
code you do not trust (pull requests from forks), is described in
[docs/content/security.md](docs/content/security.md), published as
"Security model" in the documentation.
