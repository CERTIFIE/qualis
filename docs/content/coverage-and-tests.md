---
title: Coverage and tests
description: Import code coverage (LCOV, Cobertura, OpenCover, JaCoCo, Clover, Go) and test results (JUnit XML, TRX).
---
Qualis reads the reports your test runner produces. Configure them with `coverage.reports` and `tests.reports` (glob patterns) or with `--coverage` and `--tests`. Qualis can also run the tests itself before the analysis, with the commands listed in [`tests.run`](#run-the-tests-before-the-analysis).

## Run the tests before the analysis

`tests.run` holds one command line, or a list of them, that `qualis analyze` runs before it reads any report. The commands are tool-agnostic: Qualis passes each one to the system shell (`/bin/sh` on Linux and macOS, `cmd.exe` on Windows), exactly as you would type it in a terminal, so any test runner works and the shell's syntax (`&&`, pipes, redirections, variables) is available.

```json title="qualis.config.json"
{
  "tests": {
    "run": [
      "dotnet test --logger trx --collect \"XPlat Code Coverage\"",
      "npm test -- --coverage"
    ],
    "reports": ["**/*.trx", "reports/junit.xml"]
  },
  "coverage": { "reports": ["**/coverage.cobertura.xml", "coverage/lcov.info"] }
}
```

- The commands run in the project root (the folder being analyzed), one after the other, in the order listed. To stop at the first failure, write them as one command joined with `&&`.
- Their output is shown on the terminal as it is written (on stderr, so stdout keeps only the summary), each preceded by `$ <command>`. `--quiet` hides it.
- A command that fails, usually because some tests failed, does **not** stop the analysis: Qualis records a warning in the report's `diagnostics`, with the exit code and the last lines of output, runs the next commands and then reads the reports they wrote. Failed tests are counted from the reports and fail the default quality gate (`testFailures`), so the build still breaks for the right reason, and the report shows which tests failed. A program that cannot be found fails in the same way (exit code 127 with `/bin/sh`).
- Running the tests first also refreshes what the analysis reads besides test and coverage reports: for example `dotnet test` builds the projects and rewrites their [build error logs](external-issues.html#net-build-error-logs).
- After the commands, Qualis warns about each test or coverage report matched by the configuration that is older than the run: the commands did not rewrite it, so it may belong to an earlier run.

The commands come from the repository, so they run only when the project is trusted: `qualis analyze --trust`, `QUALIS_TRUST=1`, or a yes when Qualis asks on a terminal. Otherwise they are skipped with a warning (see [Security model](security.html)).

`qualis analyze --no-run-tests` skips the commands, for example in a pipeline whose earlier step already ran the tests; `--run-tests <command>` (repeatable) replaces the list for one run.

## When there is no data

Qualis does not run the tests unless `tests.run` says so and the project is trusted: without a report, the tests and coverage measures are empty. The report then says why in `analysis.missingData.tests` and `analysis.missingData.coverage`, and the summary of `qualis analyze` and the Tests and Coverage cards of the UI show it:

| Reason | Meaning |
|---|---|
| `not-configured` | No report pattern is set (`tests.reports`, `coverage.reports`). |
| `no-match` | No file matches the patterns: usually the tests were not run, or were run without a report. |
| `not-trusted` | `tests.run` was skipped because the project is not trusted. |
| `command-failed` | `tests.run` ran but wrote no report the patterns match. |
| `unmatched-files` | The coverage reports name none of the analyzed files. |
| `no-test-code` | The project has no test code (`tests.sources`) and no report. |

Each entry has a `message` and a `fix`. When the project uses Vitest, Jest, Mocha, Node's test runner or a .NET test project, `runner` holds the command that runs the tests and writes a report Qualis reads, for example `npx vitest run --reporter=default --reporter=junit --outputFile.junit=junit.xml` (add `--coverage --coverage.reporter=lcov` for coverage) or `dotnet test --logger trx --results-directory TestResults`. Qualis only reads `package.json` and the project files to find it: nothing is run.

In a solution each project is analyzed in its own folder, so each one needs its own reports: run the tests of each project (or put `tests.run` in the project's own `qualis.config.json`), and keep patterns such as `**/junit.xml` that match inside the project folder.

## Coverage

| Format | Produced by |
|---|---|
| LCOV (`lcov.info`) | Vitest, Jest, c8, nyc, Istanbul, SimpleCov (simplecov-lcov), many others |
| Cobertura XML | coverlet / `dotnet test --collect "XPlat Code Coverage"`, Python coverage.py, many others |
| OpenCover XML | coverlet with `Format=opencover`, OpenCover, AltCover |
| JaCoCo XML (`jacoco.xml`) | JaCoCo with Maven (`jacoco:report`) or Gradle (`jacocoTestReport`, XML enabled), Kotlin and other JVM languages |
| Clover XML (`clover.xml`) | PHPUnit (`--coverage-clover`), OpenClover, Istanbul / Jest (`clover` reporter) |
| Go coverage profile | `go test -coverprofile=coverage.out ./...` |

The format is detected from the content. Paths in the report are matched with the analyzed files relative to the project root, to the report folder or to the `<source>` roots of a Cobertura file; reports produced in another folder or container are matched by a unique path suffix. Files of the report that do not match are counted in a warning.

- **JaCoCo** names files by package and source file (`com/example/Cart.java`), without the source folder: Qualis matches them with the unique analyzed file whose path ends that way (for example `src/main/java/com/example/Cart.java`).
- **Go** profiles name files by import path (`example.com/shop/internal/cart/cart.go`): Qualis reads the `module` line of the `go.mod` files above the analyzed `.go` files and maps the path into that module's folder, so repositories with several modules work too. Without a matching `go.mod` the path is matched by suffix. Files outside a module (`_/abs/path/file.go`) are read as absolute paths.
- **Clover** files are matched by their `path` attribute (absolute in most reports).

Coverage counts only for analyzed files, so Java, Kotlin, PHP or Go coverage needs a [plugin](plugins.html) for that language.

| Measure | Definition |
|---|---|
| Lines to cover | Lines the report lists as executable (LCOV `DA` records, Cobertura lines, OpenCover sequence points, JaCoCo lines with instructions, Clover `stmt` lines, lines of Go blocks with statements). A line that only has branch records counts its conditions, not itself: Vitest's V8 coverage writes such records on JSX lines. |
| Line coverage | Covered lines ÷ lines to cover × 100. |
| Branch coverage | Covered conditions ÷ conditions to cover × 100 (from LCOV `BRDA` records, Cobertura `condition-coverage`, OpenCover branch points, JaCoCo `mb`/`cb` counters or Clover `cond` lines). Go profiles have no branch data. |
| Coverage | (covered lines + covered conditions) ÷ (lines to cover + conditions to cover) × 100. |

### Files missing from the reports

Test runners usually report only the files the tests loaded: a page or module that no test imports does not appear at all, and ignoring it would overstate the coverage. By default (`coverage.missingFiles: "uncovered"`) Qualis therefore counts every analyzed source file that no report mentions as **not covered**. Its lines to cover are the lines a coverage tool would instrument when the language plugin provides them (`executableLines`), otherwise its lines of code. This applies only to the languages that appear in at least one report: a project with TypeScript coverage and no .NET coverage is not penalised for its C# files. In the report these files have `coverage.notInReports: true`.

> [!NOTE]
> The lines to cover of a missing file are an estimate. The C# plugin counts statements, the braces of method bodies, expression bodies and initializers, like coverlet; on a real project the result was within 6% of the lines coverlet instrumented, and interfaces count no lines. The TypeScript plugin counts the first line of each statement, as Istanbul and Vitest do; Node.js and c8 report every line, so next to their reports a missing file weighs less than a listed one. The Ruby plugin marks the lines that Ruby's own `Coverage` module would. Configure your test runner to report all source files (for example Vitest's `coverage.include`, c8's `--all`) for exact values, or set `coverage.missingFiles` to `"ignore"` to leave such files out.

Test code ([`tests.sources`](configuration.html#test-code)) is never expected to be covered: it is left out of the reports and of the missing files. Other files are excluded with `coverage.exclude`; the default list holds `**/*.d.ts`, `**/*.config.{js,cjs,mjs,ts,cts,mts}`, `**/*.{gemspec,rake,ru}`, `**/config/{application,boot,environment,importmap,puma,routes}.rb`, `**/config/{environments,initializers}/**/*.rb` and `**/db/{migrate/**/*,seeds}.rb`. Setting `coverage.exclude` replaces this list.

OpenCover reports count *sequence points* (statements) rather than lines: Qualis marks every line a sequence point spans with its visit count, and counts each branch point as one condition of its line. Generated files (for example the `obj/` output of source generators) are not part of the analysis, so they are left out of the totals; this is why the coverage can differ slightly from the summary written in the OpenCover file.

JaCoCo measures bytecode instructions: a line is covered when at least one of its instructions ran (`ci` > 0), and each of its branches (`mb` + `cb`) is a condition.

A Go profile is a list of blocks with a statement count and an execution count: every line a block spans gets its count, so a line is covered when any block on it ran. Blocks without statements are skipped. Profiles merged from several runs may repeat blocks; their counts add up.

Clover reports differ by tool. OpenClover writes one `cond` line per branch with how often it was true and false: Qualis counts two conditions, each covered when its count is above zero. Istanbul (Jest's default `clover.xml`) writes on a `cond` line the covered (`truecount`) and uncovered (`falsecount`) branches of the line, and Qualis counts them as such; the two are told apart because Istanbul also writes the line's `count`. `method` lines mark declarations and are not lines to cover, as in LCOV. Jest writes both `clover.xml` and `lcov.info` by default: import one of them.

The report keeps, for every file, the covered, uncovered and partially covered lines, so viewers can colour the source.

## Tests

| Format | Produced by |
|---|---|
| JUnit XML | Vitest, Jest (jest-junit), Node.js (`--test-reporter=junit`), pytest, Maven Surefire, many others |
| TRX | `dotnet test --logger trx` |

Node's test runner writes top-level tests straight under `<testsuites>`, without a `<testsuite>`: Qualis groups them in one suite per test file (its `file` attribute, relative to the project).

The report contains the suites and every test case with its status (`passed`, `failed`, `error`, `skipped`), duration and failure message, plus the totals and the success density: passed tests ÷ executed tests × 100.
