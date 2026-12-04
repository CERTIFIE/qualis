---
title: Security model
description: What Qualis runs and reads when it analyses a repository, and how to analyse code you do not trust.
---
Qualis reads a repository to measure it. Reading must not hand the repository control of the machine, because the typical repository is not yours to trust: a pull request from a fork, a project downloaded to evaluate it, a dependency you audit. This page says what Qualis does by default and what you allow with `--trust`.

## Code from the analysed project runs only when you trust it

Three things in a repository are code that Qualis could run:

| What | Example in `qualis.config.json` | Without trust | With trust |
|---|---|---|---|
| The [`tests.run`](coverage-and-tests.html#run-the-tests-before-the-analysis) commands | `"tests": { "run": "npm test" }` | Not run. A warning in the report's `diagnostics` lists them. | Run in the system shell, from the project root. |
| Plugins named by a path or a command | `{ "module": "./tools/plugin.js" }`, `{ "command": "python3", "args": ["tools/plugin.py"] }` | The analysis stops with an error that names the plugin (exit code 2). | Loaded or started. |
| Plugin packages installed in the project | `node_modules/@qualis/plugin-typescript` committed to the repository, or a plugin listed only in the project's dependencies | Ignored: package names resolve only from the installation of Qualis. A package found only in the project stops the analysis with an error. | The project's `node_modules` is searched first, as Node.js would. |

The bundled plugins and any plugin installed next to the CLI need no trust.

You trust a project in one of three ways:

- `qualis analyze --trust` (also `qualis rules --trust`);
- the environment variable `QUALIS_TRUST=1`, for example in a pipeline that only builds your own branches;
- on a terminal, Qualis asks before it runs anything the configuration names, and lists it. The answer holds for one run. In a pipeline (`CI` set) or when the input is not a terminal nobody can answer, so the project is not trusted.

Commands you pass yourself with `--run-tests <command>` always run: they come from you, not from the repository. `--no-run-tests` still skips every command.

## You are told every time

Qualis never protects you in silence: each time it refuses something from the repository, it says so.

- Every case above, and every link skipped below, is a **security warning** in the report's `diagnostics` (`"source": "security"`, with the file when there is one).
- The CLI prints these warnings on stderr after the analysis, even with `--quiet`, and the summary counts them. On GitHub Actions each one is also a `::warning` annotation, shown on the run and on the pull request.
- A plugin that is refused stops the analysis with an error that names it (exit code 2), also as an `::error` annotation on GitHub Actions.
- A copy of a bundled plugin found in the project (for example a `node_modules/@qualis/plugin-typescript` committed to the repository) is not loaded and is reported: a plugin copy in a repository can run any code, so check where it comes from.
- Qualis UI shows the security warnings at the top of the project's overview.

## Files outside the project are never read

The analysis reads only regular files inside the analysed folder. A symbolic link is followed only when its target is inside the folder too; a link that leaves it (to `~/.ssh/id_rsa`, to `/proc/self/environ` with the pipeline's secrets) is skipped with a security warning, so its content cannot reach the report, even with `--include-sources`. Coverage, test and linter reports matched by the configuration follow the same rule, and the file paths written in those reports must be inside the project too.

## Analysing pull requests in CI

- Run the analysis in a job that has no secrets and a read-only token, with `on: pull_request` on GitHub. Never check out the pull request's code in a `pull_request_target` workflow or any job that holds secrets: the build and tests of the pull request run its code whatever Qualis does.
- Run your tests in a step of their own, with the commands of your workflow, and give Qualis the reports (`--tests`, `--coverage`). Do not rely on `tests.run` from the pull request's configuration: a fork can change it. Do not set `--trust` or `QUALIS_TRUST` on pull requests from forks.
- Install the CLI from the pipeline (a pinned version) rather than from the pull request's own lockfile when the pull request may come from a fork: `npm ci` on a fork's lockfile already runs code chosen by the fork.
- `--include-sources` copies the analysed files into the report. Publish such reports only where the source code may be read.

## The web UI

Qualis UI has no login: it trusts whoever can reach it, and it can list the folders under its browse root. So:

- It listens on `127.0.0.1` by default (`qualis-ui start`, `pnpm ui`). Listening on another address (`--host 0.0.0.0`, `QUALIS_HOST`) gives everyone on the network the same access.
- It answers only requests for `localhost`, a loopback or IP address, or a name listed in `QUALIS_ALLOWED_HOSTS`. This stops DNS rebinding, where a web page re-points its own name to your computer to read the UI.
- Requests that change data (import a project, upload an analysis) must come from the UI's own origin, so another web page cannot send them (cross-site request forgery).
- Its pages cannot be framed by another site.

Behind a reverse proxy or under a host name of its own (the Docker image on a server), set `QUALIS_ALLOWED_HOSTS` to that name, and protect the UI with the proxy's authentication if it is reachable by more than you.

## Limits

The security rules are syntactic: they find dangerous calls and patterns, without following data from where it enters the program to where it is used. A security rating of A means that none of these patterns was found, not that the code is secure. Use a dedicated SAST tool as well when security matters.

## Reporting a vulnerability

See [SECURITY.md](https://github.com/CERTIFIE/qualis/blob/main/SECURITY.md).
