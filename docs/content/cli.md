---
title: Command line
description: Commands and options of the qualis CLI.
---
Run `qualis --help` for a summary of the commands and `qualis --version` for the installed version. [Analyze a repository](usage.html) shows the commands at work on a project.

## qualis analyze

```bash
qualis analyze [dir] [options]
```

Analyzes the project in `dir` (default: the current directory), writes the reports and evaluates the quality gate.

The results always go to the project's `.qualis/` folder (or `--output`): `report.json` is the latest analysis and `history/` keeps a timestamped copy of each recent analysis, the latest included. This folder is what the [Qualis UI](web-ui.html) imports. Add `.qualis/` to the project's `.gitignore`.

When `dir` contains several projects (workspaces, several `.csproj`) and the configuration does not say how to analyse it, `analyze` asks in a terminal and exits with 2 in CI: see [Several projects in one folder](several-projects.html). Analysed as a solution, each project gets its own `.qualis/` and the root gets `.qualis/solution.json`.

| Option | Meaning |
|---|---|
| `--as project\|solution` | One report for the whole folder, or one report per project. Overrides `layout`/`solution` of the configuration for this run. |
| `--projects <globs>` | The solution's projects, comma-separated folders or globs (`packages/*,!packages/docs`). Implies `--as solution`. |
| `-c, --config <file>` | Configuration file (default: `qualis.config.json` in `dir`). |
| `-o, --output <dir>` | Output directory (default: `output.dir`, `.qualis`). |
| `-f, --format <list>` | Comma-separated formats: `json`, `sarif`. |
| `--new-code <ref>` | Git reference new code is compared with. |
| `--no-new-code` | Disable new-code detection. |
| `--coverage <glob>` | Coverage report (LCOV, Cobertura, OpenCover, JaCoCo, Clover or Go coverage profile). Repeatable. |
| `--tests <glob>` | Test report (JUnit XML or TRX). Repeatable. |
| `--trust` | Trust the analysed project: run the `tests.run` commands of its configuration and load the plugins it provides (by path, by command or installed in the project). Also `QUALIS_TRUST=1`. Without it, on a terminal Qualis asks first; elsewhere it skips those commands and refuses those plugins. See [Security model](security.html). |
| `--run-tests <command>` | Command run in the system shell before the analysis, typically to produce the test and coverage reports. Replaces `tests.run` of the configuration. Repeatable. |
| `--no-run-tests` | Do not run the `tests.run` commands. |
| `--external <glob>` | Report of another linter or analyzer to import (SARIF 2.1.0 or ESLint JSON). Repeatable. |
| `--include-sources` | Embed file contents in the report (only needed for viewers without access to the project folder). |
| `--no-dependencies` | Do not check the dependencies for known vulnerabilities. |
| `--offline` | Check the dependencies with the advisory cache only, without network requests. |
| `--history <n>` | Analyses kept in `<output>/history`, the latest included (default: `output.history`, 20); `0` disables the history. |
| `--issues` | Print every issue, one per line, before the summary. |
| `--no-fail` | Exit with 0 even when the gate fails. |
| `--strict` | Quality gate conditions without data fail the gate (`qualityGate.onNoData: "fail"` for every condition without its own setting). Use it in CI. |
| `--strict-plugins` | Validate the results of in-process plugins against the schema (process plugins are always validated). |
| `-q, --quiet` | Print nothing but errors. |
| `-v, --verbose` | Print plugin logs and warnings. |

Examples:

```bash
qualis analyze                                   # the current folder
qualis analyze ~/projects/my-app --issues        # another folder, every issue printed
qualis analyze --format json,sarif               # also write .qualis/report.sarif
qualis analyze --coverage "**/coverage.opencover.xml" --tests "**/*.trx"
qualis analyze --run-tests "npm test" --tests reports/junit.xml   # run the tests first
qualis analyze --new-code origin/main            # new code since the merge base with origin/main
qualis analyze --no-fail --quiet                 # write the report, never fail the build
qualis analyze --as solution                     # a monorepo: one report per project
qualis analyze --projects "packages/*"           # only the packages, as a solution
```

## qualis rules

```bash
qualis rules [dir] [--json] [--config <file>]
```

Lists the rules of the configured plugins with their type, effective severity and whether they are enabled. `--json` prints the full rule definitions, references included.

## qualis init

```bash
qualis init [dir] [--as project|solution] [--projects <globs>]
```

Writes a `qualis.config.json` with the default quality gate and common report locations. It does not overwrite an existing file. When the folder contains several projects it asks the [project/solution question](several-projects.html#the-question) in a terminal and writes the answer; `--as` and `--projects` answer it on the command line.

## qualis validate

```bash
qualis validate                       # the report of the current folder
qualis validate path/to/project       # the report of another folder
qualis validate .qualis/report.json   # a report file
```

Checks a report against the published schema. Useful when you write your own tooling on top of the report.

The argument is optional and can be a report file or a folder (default: the current folder). In a folder, Qualis uses `report.json` if the folder contains one, otherwise `report.json` in the output folder: `output.dir` of the folder's `qualis.config.json` (or the file given with `--config`), then `.qualis`. When no report is found, the command says where it looked and exits with `2`.

On the root of a [solution](several-projects.html) (a folder with `.qualis/solution.json` and no report of its own, or configured as a solution), `validate` checks `solution.json` and every project's latest report, and exits with `2` when one is missing or invalid.

## qualis result

```bash
qualis result                 # the latest analysis of the current folder
qualis result path/to/project
qualis result --json
```

Prints the result of the latest analysis without running it again: the quality gate with its conditions and the same summary as `qualis analyze`. It finds the report like `qualis validate`. On the root of a [solution](several-projects.html) it prints the solution summary from every project's latest report (with `--json`, one entry per project); it exits with `1` when a project's gate failed and `2` when a project has no report.

| Option | Effect |
|---|---|
| `-c, --config <file>` | Configuration file used to find `output.dir`. |
| `--issues` | Print every issue. |
| `--json` | Print the project, analysis, quality gate and measures as JSON. |
| `--no-fail` | Exit with `0` even when the quality gate failed. |

It exits with `1` when the quality gate of the analysis failed, so a CI step can check a report written by an earlier step.

## qualis ui

```bash
qualis ui [dir] [options]
```

Starts [Qualis UI](ui-install.html#with-npm) and imports `dir` (default: the current folder). It runs `qualis-ui start` of the `{{npm-scope}}/qualis-ui` package, which is installed separately: `npm install --global {{npm-scope}}/qualis-ui`. The options are those of `qualis-ui start`.

## qualis upload

```bash
qualis upload [report.json | folder] --url <server> [options]
```

Sends the latest analysis to a Qualis UI in [server mode](server-mode.html#analyses-from-the-ci), with a CI token read from `QUALIS_TOKEN`. It finds the report like `qualis validate`; on a solution root it sends every project's report.

| Option | Meaning |
|---|---|
| `--url <url>` | Address of the server (default: `QUALIS_URL`). |
| `--branch <name>` | Branch of the analysis when the report has none (default: from the CI variables). |
| `--dry-run` | Check the report and the token without saving. |
| `-c, --config <file>` | Configuration file of the folder. |

It exits with `0` when every report was saved (or was already there), `2` otherwise.

## Exit codes

`0` the gate passed (or `--no-fail`), `1` the gate failed, `2` an error occurred. For a solution: `1` when any project's gate failed, `2` when a project could not be analysed, or when the folder contains several projects and nothing says how to analyse it.
