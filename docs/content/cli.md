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

The results always go to the project's `.qualis/` folder (or `--output`): `report.json` is the latest analysis and `history/` keeps a timestamped copy of each recent analysis, the latest included. This folder is what the [Qualis UI](web-ui.html) imports. Keep `.qualis/` in the project's `.gitignore`: `qualis init` adds it.

When nothing has changed since the latest analysis, `analyze` does not repeat it: it says so, prints that result again and exits with its code, without running the tests. A latest analysis that failed the quality gate fails it again. Nothing has changed when these are the same: the files of the repository (of the folder, outside git), the commit and the new code reference, the configuration and the options, the coverage, test and linter reports, the installed packages, Qualis and its plugins. A new analysis is made anyway when:

- `--force` asks for it, for example because the tests depend on something outside the repository;
- it runs in CI;
- the latest one had errors, such as a test command that failed or an advisory database that did not answer;
- the dependencies were checked more than [`dependencies.cacheHours`](dependencies.html) hours ago;
- the report was changed, or comes from another machine: Qualis remembers its own analyses in `~/.config/qualis/analyses/`, outside the repository.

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
| `--trust` | Trust the analysed project: run the `tests.run` commands of its configuration, load the plugins it provides (by path, by command or installed in the project) and read its executable linter configuration. Also `QUALIS_TRUST=1`. Without it, on a terminal Qualis asks first and remembers the answer; elsewhere it skips those commands, refuses those plugins and turns off the rules the linter would decide. See [Security model](security.html). |
| `--run-tests <command>` | Command run in the system shell before the analysis, typically to produce the test and coverage reports. Replaces `tests.run` of the configuration. Repeatable. |
| `--no-run-tests` | Do not run the `tests.run` commands. |
| `--external <glob>` | Report of another linter or analyzer to import (SARIF 2.1.0 or ESLint JSON). Repeatable. |
| `--include-sources` | Embed file contents in the report (only needed for viewers without access to the project folder). |
| `--no-dependencies` | Do not check the dependencies for known vulnerabilities. |
| `--offline` | Check the dependencies with the advisory cache only, without network requests. |
| `--force` | Analyze again even when nothing has changed since the latest analysis. |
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

In a git repository it also adds `.qualis/` to the `.gitignore` of the folder, and creates the file when there is none. It leaves the file alone when a `.gitignore` of the repository ignores the folder already, or when the file has a line of yours about it, such as `.qualis/history/` or `!.qualis/`. `qualis analyze` does the same when it creates `qualis.config.json` to save the answer about [several projects](several-projects.html).

## qualis validate

```bash
qualis validate                       # the report of the current folder
qualis validate path/to/project       # the report of another folder
qualis validate .qualis/report.json   # a report file
```

Checks a report against the published schema, and its data against the [fingerprint](report-format.html#fingerprint) it carries. Useful when you write your own tooling on top of the report, and to verify the data delivered with a [compliance evidence](compliance-evidence.html) document. It exits with `2` when the report is invalid or was changed after the analysis.

`--fingerprint <sha256>` also compares the data with a fingerprint you have from elsewhere, such as the one printed on the document: whoever changes a report can compute its fingerprint again, so only that comparison proves that the data are the ones of the document.

The argument is optional and can be a report file or a folder (default: the current folder). In a folder, Qualis uses `report.json` if the folder contains one, otherwise `report.json` in the output folder: `output.dir` of the folder's `qualis.config.json` (or the file given with `--config`), then `.qualis`. When no report is found, the command says where it looked and exits with `2`.

On the root of a [solution](several-projects.html) (a folder with `.qualis/solution.json` and no report of its own, or configured as a solution), `validate` checks `solution.json` and every project's latest report, and exits with `2` when one is missing or invalid.

## qualis evidence

```bash
qualis evidence                       # from the report of the current folder
qualis evidence path/to/project       # from the report of another folder
```

Writes a document for a client or an auditor from the latest analysis, as HTML and PDF, with the fingerprint of its data. See [Compliance evidence](compliance-evidence.html). It finds the report like `qualis validate`; on the root of a [solution](several-projects.html) it writes one document per project.

| Option | |
|---|---|
| `-c, --config <file>` | Configuration file that says where the report is. |
| `-o, --output <dir>` | Folder to write to (default: `evidence/<start of the fingerprint>/` next to the report). Not on a solution. |
| `-f, --format <list>` | `html`, `pdf` or both (default: `html,pdf`). |
| `--template <file>` | Your own HTML template. |
| `--issues` | Add the list of every issue. |
| `--estimate` | Add the [estimated rebuilding cost](compliance-evidence.html#estimated-rebuilding-cost). |
| `--day-rate <usd>` | Daily rate of the estimate, in dollars (default: `500`). It implies `--estimate`. |

It exits with `0` when the documents are written, whatever the quality gate says, and with `2` when one could not be: no report, a report changed after the analysis or written by a version without fingerprints, no browser for the PDF.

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
| `--json` | Print the project, analysis, quality gate, measures and environment variables as JSON. |
| `--no-fail` | Exit with `0` even when the quality gate failed. |

It exits with `1` when the quality gate of the analysis failed, so a CI step can check a report written by an earlier step.

## qualis ui

```bash
qualis ui [dir...] [options]
```

Starts [Qualis UI](ui-install.html#with-npm) on the projects of these folders (default: the current folder); the UI only reads them. It runs `qualis-ui start` of the `{{npm-scope}}/qualis-ui` package, which is installed separately: `npm install --global {{npm-scope}}/qualis-ui`. The options are those of `qualis-ui start`.

## qualis trust

```bash
qualis trust list
qualis trust revoke [dir]
```

`list` shows the answers to the trust question remembered for you, with their date and folder; `revoke` forgets the answer for a folder (default: the current one), so that the next analysis asks again. See [Security model](security.html#code-from-the-analysed-project-runs-only-when-you-trust-it).

## qualis plugin check

```bash
qualis plugin check <module>
qualis plugin check --command <program> [args...]
```

For plugin authors: loads the plugin, a module by its path or package name or a program with its arguments, runs the examples of every rule and checks every result against the contract (see [The contract check](language-plugins.html#3-the-contract-check)). It exits with `0` when the plugin keeps the contract, `1` when it does not, `2` for wrong arguments. The plugin runs: check only your own code.

## Exit codes

`0` the gate passed (or `--no-fail`), `1` the gate failed, `2` an error occurred. For a solution: `1` when any project's gate failed, `2` when a project could not be analysed, or when the folder contains several projects and nothing says how to analyse it.
