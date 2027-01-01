---
title: Security model
description: What Qualis runs and reads when it analyses a repository, and how to analyse code you do not trust.
---
Qualis reads a repository to measure it. Reading must not hand the repository control of the machine, because the typical repository is not yours to trust: a pull request from a fork, a project downloaded to evaluate it, a dependency you audit. This page says what Qualis does by default and what you allow with `--trust`.

## Code from the analysed project runs only when you trust it

Five things in a repository are code that Qualis could run:

| What | Example in `qualis.config.json` | Without trust | With trust |
|---|---|---|---|
| The [`tests.run`](coverage-and-tests.html#run-the-tests-before-the-analysis) commands | `"tests": { "run": "npm test" }` | Not run. A warning in the report's `diagnostics` lists them. | Run in the system shell, from the project root. |
| Plugins named by a path or a command | `{ "module": "./tools/plugin.js" }`, `{ "command": "python3", "args": ["tools/plugin.py"] }` | The analysis stops with an error that names the plugin (exit code 2). | Loaded or started. |
| Plugin packages installed in the project | `node_modules/@qualis/plugin-typescript` committed to the repository, or a plugin listed only in the project's dependencies | Ignored: package names resolve only from the installation of Qualis. A package found only in the project stops the analysis with an error. | The project's `node_modules` is searched first, as Node.js would. |
| An executable linter configuration | `eslint.config.js`, `oxlint.config.ts` | Not read: the Qualis rules it overlaps do not run, and a warning says so (see [The project's linter decides](configuration.html#the-projects-linter-decides)). | The linter installed in the project computes its rules. |
| The build of a .NET project, for the Roslyn rules | `Directory.Build.props`/`.targets`, targets and property functions of the `.csproj`, `nuget.config` feeds and the build files of their packages, source generators | The Roslyn rule pack does not start: it would run `dotnet restore` and load the projects with MSBuild, which runs all of these. The syntactic C# rules run instead, and a warning says so. | `dotnet restore` and MSBuild load the projects, and the Roslyn rules run. |

The bundled plugins and any plugin installed next to the CLI need no trust to load, but a bundled plugin that would build the project (Roslyn) builds it only when the project is trusted. A plugin learns whether the project is trusted when it is created (`PluginFactoryContext.trustProject` in `@qualis/plugin-api`), and must not run the project's code otherwise.

RuboCop and Brakeman, which the packs for Ruby run, only read the code of the project, and need no trust: they run out of it, without its `.rubocop.yml` and `config/brakeman.yml`, which can name code to load.

You trust a project in one of three ways:

- `qualis analyze --trust` (also `qualis rules --trust`);
- the environment variable `QUALIS_TRUST=1`, for example in a pipeline that only builds your own branches;
- on a terminal, Qualis asks before it runs anything the configuration names, builds the project or reads an executable linter configuration, and lists it exactly, in quotes and with control characters shown as escapes (`\x1b`), so that the text cannot hide part of itself. In a pipeline (`CI` set) or when the input is not a terminal nobody can answer, so the project is not trusted. The same holds when the input ends before the answer (Ctrl+D): the project is not trusted, and nothing is remembered.

The answer given on a terminal is remembered for that folder, by its real path, in your own `qualis.config.json`: `~/.config/qualis/` (`$XDG_CONFIG_HOME/qualis/` when it is set to an absolute path, `%APPDATA%\qualis\` on Windows), which only you can read. It holds while what would run stays the same: when a `tests.run` command, a plugin or its code, a build or the content of an executable linter configuration changes, Qualis asks again. `qualis trust list` shows the remembered answers and `qualis trust revoke [dir]` forgets one. `--trust` and `QUALIS_TRUST=1` trust one run and remember nothing.

The code of a plugin is its folder, or its package when a `package.json` is above it, the files and folders of the project its code names by a relative path (`"../shared/x.js"`) and the packages it imports, with theirs. The project's own copy of a bundled plugin counts too, because a trusted project loads it first. Keep a plugin in a folder of its own: in the root of the project every file counts, so every change asks again. When the code cannot be read whole, Qualis asks every time and says that the answer is not remembered: a command that names no file (`python3 -m plugin`), a link or an import that leaves the analysed folder, or more than 10,000 files or 128 MB.

Two things the remembered answer does not follow, so review them when you update a repository you trusted:

- **The scripts behind a `tests.run` command** and the files an executable linter configuration imports: for `npm test`, the text of the command counts, not the `test` script of `package.json` nor the tests it runs.
- **Code a plugin finds by a name it computes** outside its folder: a path put together at run time, a package not named in an `import` or `require`.

Trust is never read from the analysed repository: a `trust` key in a project's `qualis.config.json` makes the configuration invalid, and the analysis stops.

Commands you pass yourself with `--run-tests <command>` always run: they come from you, not from the repository. `--no-run-tests` still skips every command.

## You are told every time

Qualis never protects you in silence: each time it refuses something from the repository, it says so.

- Every case above, and every link skipped below, is a **security warning** in the report's `diagnostics` (`"source": "security"`, with the file when there is one).
- The CLI prints these warnings on stderr after the analysis, even with `--quiet`, and the summary counts them. On GitHub Actions each one is also a `::warning` annotation, shown on the run and on the pull request.
- A plugin that is refused stops the analysis with an error that names it (exit code 2), also as an `::error` annotation on GitHub Actions.
- A copy of a bundled plugin found in the project (for example a `node_modules/@qualis/plugin-typescript` committed to the repository) is not loaded and is reported: a plugin copy in a repository can run any code, so check where it comes from.
- Qualis UI shows the security warnings at the top of the project's overview.

## The repository's git configuration runs nothing

Qualis runs `git` to list the files, find the new code and describe the revision. A folder's `.git/config` is part of what you analyse, not of your machine: a downloaded archive or a shared work tree can set `core.fsmonitor`, filter drivers (`filter.<name>.clean`, `process`), diff drivers (`textconv`, `diff.external`), hooks or the transport of a partial clone, which git would run. Every git call of Qualis, in the analysis and in the web UI, overrides them, reads a submodule by its commit only, fetches nothing and does not take a folder of the project laid out as a git folder for a repository, so none of them runs; when a driver cannot be turned off (its name contains `=`), git is not used for that folder. Also, `git` is looked up in `PATH` only, never in the analysed folder (on Windows a `git.exe` committed to the project would otherwise run).

## Files outside the project are never read or written

The analysis reads only regular files inside the analysed folder. A symbolic link is followed only when its target is inside the folder too; a link that leaves it (to `~/.ssh/id_rsa`, to `/proc/self/environ` with the pipeline's secrets) is skipped with a security warning, so its content cannot reach the report, even with `--include-sources`. Coverage, test and linter reports matched by the configuration follow the same rule, and the file paths written in those reports must be inside the project too.

Writing follows the same rule for a project that is not trusted. The output folder of its configuration (`output.dir`), a `.qualis` or `.qualis/history` folder committed as a link, and `dependencies.cacheDir` must lead inside the project:

- an output folder that leads outside stops the analysis before anything is written (exit code 2): choose the folder yourself with `--output <dir>`, or pass `--trust`;
- a cache folder that leads outside is replaced by the default cache folder, with a security warning.

## What the dependency check sends

The [dependency check](dependencies.html) sends the names and versions of the packages to OSV.dev, the GitHub Advisory Database and NVD. Packages that come from a private registry are never sent: those whose lockfile `resolved` URL is not the public npm registry, and those whose scope (or whole folder) `.npmrc` or `.yarnrc.yml` points to another registry. A note lists them. Set `dependencies.privatePackages` to `"check"` to send them anyway, list other names in `dependencies.exclude`, or turn the check off with `--no-dependencies`.

- The GitHub token (`GITHUB_TOKEN`, `GH_TOKEN`, `QUALIS_GITHUB_TOKEN`) is sent only to the GitHub API: a pagination link that points to another host is not followed. A token that GitHub rejects is dropped for the run, with a warning, and the anonymous API is used.
- The text of the advisories is shown as plain text (terminal escapes are removed), and only `https://` links are kept.

## Analysing pull requests in CI

- Run the analysis in a job that has no secrets and a read-only token, with `on: pull_request` on GitHub. Never check out the pull request's code in a `pull_request_target` workflow or any job that holds secrets: the build and tests of the pull request run its code whatever Qualis does.
- Run your tests in a step of their own, with the commands of your workflow, and give Qualis the reports (`--tests`, `--coverage`). Do not rely on `tests.run` from the pull request's configuration: a fork can change it. Do not set `--trust` or `QUALIS_TRUST` on pull requests from forks.
- Install the CLI from the pipeline (a pinned version) rather than from the pull request's own lockfile when the pull request may come from a fork: `npm ci` on a fork's lockfile already runs code chosen by the fork.
- `--include-sources` copies the analysed files into the report. Publish such reports only where the source code may be read.

## The web UI

Qualis UI has no login: it shows the projects of its folders, and their code, to whoever can reach it. It writes nothing. So:

- It listens on `127.0.0.1` by default (`qualis-ui start`, `pnpm ui`). Listening on another address (`--host 0.0.0.0`, `QUALIS_HOST`) gives everyone on the network the same access.
- It answers only requests for `localhost`, a loopback or IP address, or a name listed in `QUALIS_ALLOWED_HOSTS`. This stops DNS rebinding, where a web page re-points its own name to your computer to read the UI.
- Requests other than reading must come from the UI's own origin, so another web page cannot send them (cross-site request forgery).
- It runs only its own scripts (a Content-Security-Policy with a nonce per request). The documents of the [compliance evidence](compliance-evidence.html) come from the project, so they are shown in a frame that runs no script and loads nothing.
- Its pages cannot be framed by another site.
- `pnpm ui` in a checkout rebuilds the UI when its sources are newer than the build, so that an old build without these protections is not served.

Behind a reverse proxy or under a host name of its own (the Docker image on a server), set `QUALIS_ALLOWED_HOSTS` to that name, and protect the UI with the proxy's authentication if it is reachable by more than you.

## Limits

The security rules are syntactic: they find dangerous calls and patterns, without following data from where it enters the program to where it is used. A security rating of A means that none of these patterns was found, not that the code is secure. Use a dedicated SAST tool as well when security matters.

## Reporting a vulnerability

See [SECURITY.md](https://github.com/CERTIFIE/qualis/blob/main/SECURITY.md).
