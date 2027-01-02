---
title: Configuration
description: The qualis.config.json file: files, plugins, rules, reports, new code, quality gate and output.
---
Qualis reads `qualis.config.json` (or `.qualis.json`) from the project root. Every field is optional; `qualis init` writes a starting file. The file is validated against [config.schema.json](schemas/config.schema.json) and an invalid file stops the analysis with exit code 2.

```json title="qualis.config.json"
{
  "$schema": "{{site-url}}schemas/config.schema.json",
  "project": { "key": "shop", "name": "Shop" },
  "exclude": ["**/generated/**"],
  "coverage": { "reports": ["coverage/lcov.info"] },
  "tests": { "run": "npm test", "reports": ["reports/junit.xml"] },
  "newCode": { "reference": "auto" },
  "rules": {
    "typescript:strict-equality": "off",
    "typescript:cognitive-complexity": { "params": { "max": 20 } }
  },
  "output": { "dir": ".qualis", "formats": ["json", "sarif"] }
}
```

## What a project is made of

Qualis looks at the packages, the files and the code, tests left out, and gives the project the tags that apply. They are in the report, in the terminal and in the [web UI](web-ui.html); a solution has those of all its projects.

| Tag | When |
|---|---|
| `frontend` | Pages and styles: a framework for pages such as React or Blazor, views (`.cshtml`, `.erb`, `.tsx`…), style sheets. |
| `backend` | A server: Express, Fastify, NestJS, ASP.NET Core, Rails and the like, routes of Next.js, a `createServer()`. |
| `api` | A backend that programs of others can call, and not only its own pages. One of these is enough: it reads the API key of the caller, gives tokens to other applications, receives webhooks, or answers to the pages of every site. An OpenAPI description counts only together with versioned addresses (`/v1/…`), because many servers describe their functions for their own pages. |
| `database` | A driver or an ORM, migrations, a schema or `.sql` files. |

The security rules on APIs do not depend on the tags: they run on every server. Who the callers of an API are is not always written in the code: when a tag is missing or wrong, set them all by hand. The list replaces what Qualis finds, and `[]` means none:

```json
{ "project": { "tags": ["backend", "api", "database"] } }
```

## Several projects

In a folder that contains several projects (a monorepo with workspaces, a .NET solution with several `.csproj`), the root's file says how to analyse it. See [Several projects in one folder](several-projects.html).

| Field | Meaning |
|---|---|
| `layout` | `"project"`: one report for the whole folder. `"solution"`: one report per detected project. |
| `solution.name` | Solution name (default: the `.sln`, the root `package.json` name, or the folder name). |
| `solution.projects` | Member folders or globs relative to the root (`packages/*`, `!packages/docs`); default: the detected projects. A `solution` section implies `"layout": "solution"`. |
| `extends` | `false` in a member's file: ignore the root's settings. Otherwise a member uses the root's configuration overridden by its own. |

## Files

| Field | Default | Meaning |
|---|---|---|
| `include` | `["**/*"]` | Glob patterns of files to analyze, relative to the project root. |
| `exclude` | `[]` | Additional patterns to skip. |
| `respectGitignore` | `true` | Inside a git work tree, only files tracked or not ignored by git are considered. |

These patterns are always excluded: `node_modules`, `.git`, `.qualis`, `dist`, `out`, `obj`, `*.min.js`, `*.Designer.cs`, `*.g.cs`, `*.g.i.cs`, `vendor/bundle`, `db/schema.rb`. Files larger than 2 MB are skipped and listed in the report diagnostics. A file is analyzed only if a plugin handles its extension.

Folders named `bin`, `build` and `coverage` can hold sources or what the tools write, so Qualis looks at each one. It analyzes the folder when git tracks files in it, or when it is not in the root of the project nor beside a manifest (`package.json`, `*.csproj`, `Gemfile`…), as `src/coverage`. Outside git only the second case applies. In these folders, source maps, assemblies (`*.dll`) and coverage reports (`lcov.info`…) mark an output: what is beside or below them is skipped, also when it is in the repository. To skip another output you keep in git, such as a bundle without source maps, add it to `exclude`.

### Test code

`tests.sources` lists the glob patterns of test code. Test files are analyzed and listed in the report (`"test": true`), but they are left out of the size, complexity, duplication and coverage measures, and their lines do not count in the debt ratio. Their size is reported on its own in `measures.overall.testCode`.

| Field | Default | Meaning |
|---|---|---|
| `tests.sources` | `**/*.test.*`, `**/*.spec.*`, `**/*.cy.*`, `**/__tests__/**`, `**/__mocks__/**`, `**/test/**`, `**/tests/**`, `**/e2e/**`, `**/cypress/**`, `**/*.Tests/**`, `**/*.UnitTests/**`, `**/*.IntegrationTests/**`, `**/*Tests.cs`, `**/spec/**/*.rb`, `**/*_spec.rb`, `**/*_test.rb` | Patterns of test code. Replaces the default list; `[]` treats every file as production code. |

The defaults leave out folders such as `testing/`, which can hold test helpers but also production code (a documentation route, a `*.Testing` library shipped to consumers). Add them when they are test code:

```json
{ "tests": { "sources": ["**/*.test.*", "**/tests/**", "packages/indexer/src/testing/**"] } }
```


Each rule has a **scope**: `main` (production code), `test` (test code) or `all`. Rules that do not declare one apply to all code when they report bugs, and to production code only otherwise: naming conventions, complexity limits and security hotspots are rarely meaningful in tests, while a bug in a test makes the test wrong. The issues found in test code count in the issue totals and ratings like any other. The rule catalog shows the scope of each rule; `scope` in the rule configuration changes it.

## Plugins

`plugins` lists the plugins to load, and replaces the default list. See [Add plugins](add-plugins.html) for the bundled plugins, their options and how to add others.

## Rules

Each key of `rules` is a rule id. The value is one of:

| Value | Effect |
|---|---|
| `"off"` | Disable the rule. |
| `"on"` | Enable the rule with its default severity. |
| `"blocker"` … `"info"` | Enable the rule with this severity. |
| `{ "enabled", "severity", "params", "exclude", "scope" }` | Full form: `params` sets rule parameters, `exclude` lists glob patterns of files where the rule does not apply, `scope` (`main`, `test` or `all`) the code it applies to (see [Test code](#test-code)). |

```json
{
  "rules": {
    "csharp:no-hardcoded-credentials": { "exclude": ["samples/**"] },
    "typescript:no-unsafe-html-sink": { "scope": "all" },
    "typescript:too-many-parameters": { "severity": "minor", "params": { "max": 5 } }
  }
}
```

Unknown rule ids and parameters are reported as warnings in the report diagnostics. Rules of imported reports (`external:<tool>:<rule>`, see [External issues](external-issues.html)) take the same settings, except `params`. The [rule catalog](rules/index.html) lists every rule with its parameters.

Some rules are off by default, because whether they help depends on the project: texts written many times (`typescript:repeated-text`, `csharp:repeated-text`, `ruby:repeated-text`), numbers without a name (`eslint:no-magic-numbers`, `eslint:ts-no-magic-numbers`, `csharp:magic-number`, `ruby:magic-number`), output on the console (`eslint:no-console`, `csharp:console-output`), the security headers a server does not send (`typescript:missing-security-headers`, `csharp:missing-security-headers`) and jQuery where the language is enough (`typescript:jquery-native-equivalent`). Turn them on with `"on"`, or with parameters:

```json
{
  "rules": {
    "csharp:magic-number": "on",
    "typescript:repeated-text": { "enabled": true, "params": { "max": 5 } }
  }
}
```

Some rules of the rule packs **supersede** an equivalent Qualis rule: for example `roslyn:ca5351` replaces `csharp:no-weak-hash`, and `eslint:no-eval` replaces `typescript:no-eval`. The replaced rule does not run while the superseding rule is enabled and its pack could run (a Roslyn pack without .NET leaves the C# rules in place). Writing the replaced rule in `rules` keeps both. The report diagnostics list every replacement.

### The project's linter decides

A team that configured a linter chose its rules. When the analysed project has an ESLint, Oxlint or .NET analyzer configuration, every Qualis rule that detects the same problem as one of its rules follows the linter's setting, unless `rules` sets it:

| The linter sets the equivalent rule to | The Qualis rule |
|---|---|
| `off` (ESLint `0`, Oxlint `allow`, .NET `none` or `silent`) | Does not run. |
| `error` (ESLint `2`, Oxlint `deny`, .NET `error`) | Runs, at `major` or its own higher severity. |
| `warn` (ESLint `1`, .NET `warning`) | Runs, at `minor` or its own lower severity. |
| .NET `suggestion` | Runs, at `info`. |
| Nothing | Keeps its defaults. |

A Qualis rule off by default runs when the linter turns its equivalent on. When a rule has several equivalents (`no-unused-vars` and `@typescript-eslint/no-unused-vars`), the highest setting wins. Each rule's page in the [rule catalog](rules/index.html) lists its equivalents, and a value in `rules` always wins over the linter.

Qualis looks for these files in the project folder:

| Linter | Read without running code | Read only when the project is [trusted](security.html) |
|---|---|---|
| ESLint | `.eslintrc.json`, `.eslintrc`, `eslintConfig` in `package.json` (the `rules` they set) | `eslint.config.js` (`.mjs`, `.cjs`, `.ts`, `.mts`, `.cts`), `.eslintrc.js`, `.eslintrc.cjs`: the ESLint installed in the project computes their rules, presets included |
| Oxlint | `.oxlintrc.json` | `oxlint.config.ts` (and `.js`, `.mjs`…): `oxlint --print-config` of the project |
| .NET analyzers | `dotnet_diagnostic.<id>.severity` in `.editorconfig`, then `.globalconfig` | |

When the project is not trusted, or a configuration cannot be read, Qualis does not know its settings: the Qualis rules it overlaps do not run, and a warning in the report's diagnostics says how many. Run with `--trust`, or import the linter's own report with [`--external`](external-issues.html).

### Suppressing an issue

When an issue is a deliberate exception, write a directive in a comment, with the reason after `--`:

```ts
// qualis-ignore-next-line typescript:no-weak-hash -- ETag only, not a security use
const etag = createHash("md5").update(body).digest("hex");

const data = eval(trusted); // qualis-ignore-line typescript:no-eval -- input built above
```

| Directive | Scope |
|---|---|
| `qualis-ignore-line [rule-id …]` | The line of the comment. |
| `qualis-ignore-next-line [rule-id …]` | The line after the comment. |
| `qualis-ignore-file [rule-id …]` | The whole file. |

Without rule ids, the directive applies to every rule. Prefer listing the rule id so that new problems on the same line are still reported.

## Reports

| Field | Meaning |
|---|---|
| `coverage.reports` | Glob patterns of LCOV, Cobertura XML, OpenCover XML, JaCoCo XML, Clover XML or Go coverage profile files. See [Coverage and tests](coverage-and-tests.html). |
| `coverage.missingFiles` | `"uncovered"` (default) counts source files that no report mentions as not covered, for the languages present in the reports; `"ignore"` leaves them out. |
| `coverage.exclude` | Files not expected to be covered, besides the test code (default: `*.d.ts` and `*.config.*` files). Replaces the default list. |
| `tests.run` | Command line, or list of command lines, run in the system shell from the project root before the analysis, for example `"dotnet test --logger trx"` or `["npm test", "pytest --junitxml=reports/pytest.xml"]`. A failing command is a warning; the analysis goes on. Runs only when the project is trusted (`--trust`, see [Security model](security.html)). See [Run the tests before the analysis](coverage-and-tests.html#run-the-tests-before-the-analysis). |
| `tests.timeoutMinutes` | Time limit of each `tests.run` command, in minutes (default 60). A command still running then is stopped with every process it started and reported as a warning; the analysis goes on. |
| `tests.reports` | Glob patterns of JUnit XML or Visual Studio TRX files. |
| `externalIssues.reports` | Glob patterns of SARIF 2.1.0 or ESLint JSON reports of other linters and analyzers. See [External issues](external-issues.html). |
| `externalIssues.types` | Issue type per external rule id (`external:<tool>:<rule>`, `*` matches any text). Default: code smell, or security hotspot for rules the tool tags as security. |
| `externalIssues.dotnetErrorLogs` | Read the build error log (SARIF) of each `.csproj` and `.vbproj` for the files of that project (default `true`). See [.NET build error logs](external-issues.html#net-build-error-logs). |
| `externalIssues.effortMinutes` | Remediation effort of one external issue, in minutes (default 5). |
| `dependencies.enabled` | Check the locked package versions for known vulnerabilities (default `true`). See [Vulnerable dependencies](dependencies.html). |
| `dependencies.sources` | Advisory databases: any of `osv`, `github`, `nvd` (default all three). |
| `dependencies.offline` | Use only the advisory cache (default `false`). |
| `dependencies.cacheDir`, `dependencies.cacheHours` | Cache folder (default the user's cache folder; `null` disables it) and lifetime of an answer (default 24 hours). For a project that is not trusted, a folder outside the project is replaced by the default one. |
| `dependencies.privatePackages` | `skip` (default): packages from a private registry are not sent to the advisory databases and are listed in a note; `check`: send them too. |
| `dependencies.timeoutSeconds` | Time limit of each source (default 120). |
| `dependencies.exclude` | Package names (globs) never sent to the sources. |
| `dependencies.ignore` | Accepted vulnerabilities: `{ "id", "reason", "package"?, "until"? }`. |

The command-line options `--coverage`, `--tests`, `--run-tests` and `--external` override these lists; `--no-run-tests` skips `tests.run`.

## New code

`newCode.reference` sets the git reference new code is compared with: `"auto"` (default), a branch, tag or commit such as `"origin/main"`, or `null` to disable new-code detection. See [New code](new-code.html).

## Duplications

| Field | Default | Meaning |
|---|---|---|
| `duplication.enabled` | `true` | Turn duplication detection on or off. |
| `duplication.minTokens` | `100` | Minimum length of a duplicated block, in tokens. |
| `duplication.minLines` | `10` | Minimum number of lines a block must span. |
| `duplication.exclude` | `[]` | Files that are analyzed but not checked for duplications. |

## Quality gate and ratings

`qualityGate` defines the gate (see [Quality gate](quality-gate.html)). `ratings.developmentCostMinutesPerLine` (default 30) and `ratings.maintainabilityThresholds` (default `[5, 10, 20, 50]`) tune the maintainability rating (see [Ratings and technical debt](ratings.html)).

## Thresholds

Every threshold Qualis applies by default, and where to change it. The defaults follow the values most code analysis tools use.

| Threshold | Default | Change it with |
|---|---|---|
| Cognitive complexity of a function | 15 | `rules["typescript:cognitive-complexity"].params.max`, `rules["csharp:cognitive-complexity"].params.max`, `rules["ruby:cognitive-complexity"].params.max` |
| Cyclomatic complexity of a function (rule off by default) | 10 | `rules["typescript:function-complexity"].params.max`, `rules["csharp:function-complexity"].params.max`, `rules["ruby:function-complexity"].params.max` |
| Parameters of a function | 7 | `rules["typescript:too-many-parameters"].params.max`, `rules["csharp:too-many-parameters"].params.max`, `rules["ruby:too-many-parameters"].params.max` |
| Lines of code of a file | 1000 | `rules["typescript:file-too-long"].params.max`, `rules["csharp:file-too-long"].params.max`, `rules["ruby:file-too-long"].params.max` |
| Duplicated block | 100 tokens, 10 lines | `duplication.minTokens`, `duplication.minLines` |
| Maintainability rating: debt ratio limits of A, B, C, D | 5, 10, 20, 50 % | `ratings.maintainabilityThresholds` |
| Development cost of a line, for the debt ratio | 30 min | `ratings.developmentCostMinutesPerLine` |
| Quality gate on new code | 0 new issues, 0 new security hotspots, coverage ≥ 80 %, duplicated lines ≤ 3 % | `qualityGate` |
| Quality gate on the whole project | security rating C or better, 0 failed tests, 0 files not analysed | `qualityGate` |

A test of the repository checks this table against the defaults of the code.

## Output

| Field | Default | Meaning |
|---|---|---|
| `output.dir` | `.qualis` | Directory of the reports, relative to the project root. |
| `output.formats` | `["json"]` | `json` writes `report.json`, `sarif` writes `report.sarif`. |
| `output.includeSources` | `false` | Embed file contents in `report.json`, for viewers that do not have access to the sources. |
| `output.history` | `20` | Analyses kept in `<dir>/history`, the latest included; `0` disables the history. |
