# Qualis

Qualis is an open source static code analyzer. You run the `qualis` command in a repository: it checks **security**, **reliability** and **maintainability**, reads your **test results** and **coverage**, finds **duplicated code**, looks for **secrets and personal data** in the files git does not ignore and in the git history, lists the **environment variables** to set before a deploy, and tells you whether the code passes a **quality gate**. Every rule comes from an official source (CWE, OWASP, NIST, MDN, Microsoft Learn, …).

The results are printed in the terminal and saved as JSON in the `.qualis/` folder of the repository, so you can open them in **Qualis UI** or use them in your own tools and web pages.

**Documentation:** https://certifie.github.io/qualis/

| I want to… | Go to |
|---|---|
| Understand what Qualis is | [What Qualis is](#what-qualis-is) |
| Install the CLI | [1. Install the CLI](#1-install-the-cli) |
| Analyze my repository | [2. Use the CLI](#2-use-the-cli) |
| Add language plugins | [3. Plugins](#3-plugins) |
| Install Qualis UI | [4. Install Qualis UI](#4-install-qualis-ui) |
| See my results in Qualis UI | [5. Use Qualis UI with the CLI](#5-use-qualis-ui-with-the-cli) |
| Write a new plugin | [6. Write a plugin](#6-write-a-plugin) |
| Contribute with a fork and a pull request | [7. Contribute](#7-contribute) |

## What Qualis is

Qualis has three parts, and you only need the first one:

- **Qualis CLI** (the `qualis` command) analyzes a repository and writes the results.
- **Plugins** teach it languages. TypeScript, JavaScript, C# and Ruby are included; anyone can write more, in any language.
- **Qualis UI** (optional) is a web application that shows the results of your repositories: quality gate, issues, code, coverage and history.

A typical path:

```text
your repository ──► qualis analyze ──► results in the terminal
                                  └──► .qualis/report.json ──► Qualis UI, or your own site and tools
```

Coverage is imported from LCOV, Cobertura, OpenCover, JaCoCo, Clover and Go coverage profiles, test results from JUnit XML and TRX: see [Coverage and tests](https://certifie.github.io/qualis/coverage-and-tests.html).

## 1. Install the CLI

You need **Node.js 20.19** or later and **git**. The **.NET SDK 10** is optional: it enables the Microsoft analyzers for C#.

```bash
npm install --global @certifie/qualis
qualis --version
```

The packages are public on [npmjs](https://www.npmjs.com/package/@certifie/qualis), so no `.npmrc` or token is needed, and the command is `qualis`. To pin the version in a project, add it as a development dependency: `npm install --save-dev @certifie/qualis`. Without access to npmjs, download `qualis-<version>.tar.gz` (macOS, Linux) or `qualis-<version>.zip` (Windows) from the [latest release](https://github.com/CERTIFIE/qualis/releases/latest) and run `npm install --global ./qualis-<version>` on the extracted folder. See [Install the CLI](https://certifie.github.io/qualis/installation.html).

## 2. Use the CLI

In the root of your repository:

```bash
qualis init       # optional: creates qualis.config.json with the defaults
qualis analyze    # analyzes the repository
qualis result     # prints the result of the latest analysis again, from .qualis/report.json
qualis validate   # checks .qualis/report.json against the published schema
qualis evidence   # writes a compliance evidence document (HTML and PDF) from the latest analysis
```

`qualis analyze` prints a summary and the quality gate result, and writes the results into `.qualis/`:

| File | Content |
|---|---|
| `.qualis/report.json` | The latest analysis, in an open [JSON format](https://certifie.github.io/qualis/report-format.html) with a published schema. |
| `.qualis/history/<timestamp>.json` | The recent analyses (the newest 20). |
| `.qualis/report.sarif` | SARIF 2.1.0 for GitHub or Azure DevOps code scanning, with `--format json,sarif` or when `qualis.config.json` lists it (as `qualis init` does). |

Keep `.qualis/` in your `.gitignore` (`qualis init` adds it). The command exits with `0` when the quality gate passes, `1` when it fails and `2` on errors, so it can stop a CI build.

When nothing has changed since the latest analysis, `qualis analyze` says so and shows its result again instead of repeating it; `--force` analyzes anyway, and in CI every run is a new analysis. More: [Command line](https://certifie.github.io/qualis/cli.html)

`qualis result`, `qualis validate` and `qualis evidence` take an optional report file or folder (default: the current folder). In a folder they use `report.json`, or else the one in the output folder (`output.dir` of `qualis.config.json`, default `.qualis`).

**Monorepos and .NET solutions.** When the folder contains several projects (workspaces, several `.csproj`), `qualis analyze` asks once whether to analyse it as one project or as a solution with one report per project, and saves the answer in `qualis.config.json`. As a solution, each project gets its own `.qualis/` (coverage and test reports are looked up in each project's folder) and the root gets `.qualis/solution.json`. In CI, without a saved choice, it exits with `2`; `--as project|solution` and `--projects "packages/*"` decide on the command line. More: [Several projects in one folder](https://certifie.github.io/qualis/several-projects.html).

Useful options: `--issues` lists every issue, `--coverage coverage/lcov.info` and `--tests "reports/*.xml"` import coverage and test results, `--new-code origin/main` compares with a branch.

More: [Analyze a repository](https://certifie.github.io/qualis/usage.html) · [Command line](https://certifie.github.io/qualis/cli.html) · [Configuration](https://certifie.github.io/qualis/configuration.html) · [CI integration](https://certifie.github.io/qualis/ci.html)

To run the tests before the analysis, list their commands in `qualis.config.json`; they run in the system shell from the project root, so any tool works:

```json
{
  "tests": { "run": ["dotnet test --logger trx", "npm test"], "reports": ["**/*.trx", "reports/junit.xml"] }
}
```

A failing command (for example, failing tests) is reported as a warning and the analysis goes on; the failed tests are counted from the reports. `--no-run-tests` skips the commands. More: [Coverage and tests](https://certifie.github.io/qualis/coverage-and-tests.html#run-the-tests-before-the-analysis)

## 3. Plugins

The CLI comes with these plugins, installed and enabled by default:

| Plugin | Analyzes |
|---|---|
| `@qualis/plugin-typescript` | TypeScript and JavaScript |
| `@qualis/plugin-csharp` | C# and the markup of Razor pages (no .NET needed) |
| `@qualis/plugin-ruby` | Ruby, ERB templates and Ruby on Rails (no Ruby needed) |
| `@qualis/plugin-eslint` | ESLint and typescript-eslint recommended rules, and the rules of React about hooks |
| `@qualis/plugin-roslyn` | Microsoft .NET code analysis rules (needs the .NET SDK 10) |
| `@qualis/plugin-rubocop` | RuboCop cops on errors, security, Rails and performance (needs RuboCop) |

`@qualis/plugin-brakeman`, the security scanner for Ruby on Rails, is installed but not enabled: Brakeman is free for non-commercial use only. See [Add plugins](https://certifie.github.io/qualis/add-plugins.html#the-tools-for-ruby).

To add another plugin, install it in your repository and list it in `qualis.config.json`. The `plugins` list replaces the default one, so keep the bundled plugins you still want:

```bash
npm install --save-dev qualis-plugin-yaml   # example name of a plugin published on npm
```

```json
{
  "plugins": [
    "@qualis/plugin-typescript",
    "qualis-plugin-yaml",
    { "command": "python3", "args": ["tools/qualis_python.py"] }
  ]
}
```

The last entry is a plugin that runs as a separate program, here written in Python. Run `qualis rules` to check which rules are active. More: [Add plugins](https://certifie.github.io/qualis/add-plugins.html)

## 4. Install Qualis UI

Install it from npm and start it in a repository you analyzed:

```bash
npm install --global @certifie/qualis-ui
cd my-repo
qualis-ui start
```

It opens on http://127.0.0.1:3000 (or the next free port) on the projects of the current folder: the folder itself and the projects below it, a folder analysed as a solution as a solution. `qualis-ui start ~/a ~/b` shows several folders. The UI reads the `.qualis` folders and changes nothing. Installed in a project (`npm install --save-dev @certifie/qualis-ui`, then `npx qualis-ui start`), it shows that project. `qualis ui` does the same from the CLI once the package is installed. Options: `qualis-ui --help`.

Or run the container image, mounting the folder that contains your repositories under `/workspace`:

```bash
docker run -d --name qualis-ui -p 127.0.0.1:3000:3000 \
  -v ~/projects:/workspace:ro \
  ghcr.io/certifie/qualis-ui:latest
```

Open http://localhost:3000: every analysed project below `/workspace` is there. The UI only reads your folders. To run it from source instead, clone this repository and run `pnpm install && pnpm ui`. More: [Install Qualis UI](https://certifie.github.io/qualis/ui-install.html)

## 5. Use Qualis UI with the CLI

1. Run `qualis analyze` in your repository: it writes `.qualis/report.json`.
2. Start Qualis UI there with `qualis-ui start` (with Docker, mount the folder under `/workspace`).
3. Every new `qualis analyze` appears in the UI by itself, with the history of the previous ones.

A folder with several projects analysed as a solution (`qualis analyze --as solution`) appears as a **solution**. Analyses made elsewhere, for example in CI, are shown when their `.qualis` folder is in a folder the UI reads. More: [Use Qualis UI](https://certifie.github.io/qualis/web-ui.html)

## 6. Write a plugin

A plugin tells Qualis how to read a language, or adds rules to one. Qualis does the rest: duplications, coverage, tests, new code, ratings, quality gate and report.

What you need:

- **In JavaScript or TypeScript:** Node.js 20.19 and the `@qualis/plugin-api` package. Export a plugin with `definePlugin(...)` and its rules with `defineRule(...)`.
- **In any other language:** a program that reads and writes JSON-RPC 2.0 messages on stdin/stdout. See [Write a plugin](https://certifie.github.io/qualis/plugins.html) and the [language plugin guide](https://certifie.github.io/qualis/language-plugins.html).
- **Rules with sources:** every rule links an official reference and has a compliant and a noncompliant example, which the tests run.

Two tutorials build a complete, tested plugin from an empty folder: [in TypeScript](https://certifie.github.io/qualis/plugin-tutorial.html) and [in any language](https://certifie.github.io/qualis/process-plugin-tutorial.html) (the example is in Python). `qualis plugin check` checks a plugin against the contract. Publish it in your own repository (for example as `qualis-plugin-<language>`) or propose it here; see also [CONTRIBUTING.md → Writing a plugin](CONTRIBUTING.md#writing-a-plugin).

## 7. Contribute

Qualis is open to everyone: bug reports, documentation, rules and plugins are welcome.

1. Fork this repository and create a branch from `main`.
2. Set it up with Node.js 20.19+, pnpm 10 and git: `pnpm install`, then `pnpm test`.
3. Make your change, with tests and documentation.
4. Open a pull request against `main`.

[Contribute](https://certifie.github.io/qualis/contributing.html) has the short version; [CONTRIBUTING.md](CONTRIBUTING.md) explains the setup, the repository layout, the pull request checklist and how releases are made.

## More documentation

[Metrics](https://certifie.github.io/qualis/metrics.html) · [Ratings and technical debt](https://certifie.github.io/qualis/ratings.html) · [Quality gate](https://certifie.github.io/qualis/quality-gate.html) · [New code](https://certifie.github.io/qualis/new-code.html) · [Coverage and tests](https://certifie.github.io/qualis/coverage-and-tests.html) · [External issues (SARIF, ESLint)](https://certifie.github.io/qualis/external-issues.html) · [All rules](https://certifie.github.io/qualis/rules/index.html) · [Report format](https://certifie.github.io/qualis/report-format.html) · [Sources](https://certifie.github.io/qualis/sources.html)

## License

Qualis is licensed under the [Apache License 2.0](LICENSE). You may use, modify, fork and redistribute it, also in commercial and closed-source products, and plugins may use any license.

When you redistribute Qualis or a work based on it, such as a fork, keep the copyright notices and include the [LICENSE](LICENSE) and the [NOTICE](NOTICE) file, which credits Qualis and links to this project. A fork may use any name, as long as the credit to Qualis stays.

Qualis is an independent project and is not affiliated with any vendor of code analysis products. Bundled third-party components keep their own licenses, listed in [NOTICE](NOTICE).
