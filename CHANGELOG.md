# Changelog

All notable changes to Qualis are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [Semantic Versioning](https://semver.org/).

The versions up to 1.2.1-beta were released from an earlier repository: their
tags and commits are not in this one.

## [Unreleased]

### Added

- Rules for mistakes in the logic, which no rule found before. TypeScript and
  JavaScript: identical operands and branches, comparisons that miss a case,
  wrong loop counters, unused results, collections filled and never read,
  parameters replaced before they are read, swapped arguments, timers nobody
  stops. C#: most of the same, and tasks that are forgotten or outlive their
  `using`, switches that leave out a value of an enum, divisions that lose their
  decimals. Ruby: unused results, unread collections, swapped arguments and
  `retry` without a limit. Seven rules of ESLint and typescript-eslint outside
  their recommended sets are on by default too.
- Security rules for the code of a server and of a page: what the client chooses
  and the server then opens, calls, runs or sends back; cookies, tokens,
  passwords and their comparison; uploads, CORS, errors and logs; old encryption
  and plain HTTP; frames, messages between windows and links that hold code.
  They are in TypeScript and JavaScript, C# (ASP.NET Core) and Ruby (Rails).
- Accessibility, in JSX, in the markup of Razor pages (`.cshtml`, `.razor`) and
  in ERB templates: images without text, fields without a label, clicks without
  the keyboard, ARIA roles that do not exist, links without a target.
- React: lists without keys or with the position as key, state changed in place,
  components defined in other components, and the two rules of
  `eslint-plugin-react-hooks`.
- Rules for tests, also in C# (xUnit, NUnit, MSTest) and Ruby (RSpec, Minitest):
  tests that exclude the others, stay disabled, check nothing, leave an
  assertion unfinished or have the name of another one.
- Maintainability rules in the three languages: long functions, deep nesting,
  copied functions, conditions that can be joined or returned, unused private
  methods and parameters (C#), import cycles and undeclared packages
  (TypeScript), global and class variables (Ruby). Six more rules of ESLint and
  typescript-eslint are on by default. Repeated texts, numbers without a name and
  output on the console are off by default: `rules` turns them on.
- What a project is made of: `frontend`, `backend`, `api`, `database`. The tags
  are in the report (`project.tags`, schema 1.2.0), in the index of a solution
  (schema 1.1.0), in the terminal and in the web UI; a solution has those of all
  its projects. `api` is only for a server that programs of others can call, not
  only its own pages. `project.tags` in the configuration sets them by hand.
- Security of the functions a server offers, in TypeScript and JavaScript, C#
  and Ruby on Rails: objects given without checking who they belong to, queries
  without a maximum of rows, passwords tried without a limit, changes made by a
  GET, webhooks nobody verifies, keys in the address, descriptions of the API
  open to everybody. TypeScript also: addresses without authorization, request
  bodies saved as they are, GraphQL tools left on. C# also: antiforgery and JWT
  checks turned off. `open-cors` reports the origin repeated from the request.
- The security headers of the answers, in Node.js (Helmet too), ASP.NET Core and
  Rails: weak or missing `Content-Security-Policy` and
  `Strict-Transport-Security`, `X-Frame-Options`, `X-Content-Type-Options`,
  `Referrer-Policy`, an `X-XSS-Protection` that is on, versions of the server,
  cookies sent to other sites, pages of a user in shared caches. The rule on the
  headers a server never sends, `missing-security-headers`, is off by default.
- Tests in a browser, with Playwright, Cypress and Testing Library: fixed waits,
  forgotten `await`, commands for debugging, forced clicks, checks that do not
  wait, queries on the structure of the page.
- jQuery: HTML and scripts from variable data, removed and deprecated functions,
  requests that stop the page or hide their errors. `jquery-native-equivalent`,
  on what the language does by itself, is off by default.
- The gems of `Gemfile.lock` and `gems.locked` are checked for known
  vulnerabilities, as the npm and NuGet packages are. A `Gemfile` without a
  lockfile is a warning, and gems from a source other than rubygems.org are
  never sent to the advisory databases.
- The environment variables to set before a deploy: the summary of `qualis
  analyze` and `qualis result`, and a new Environment tab in the web UI, list the
  ones the production code reads, with the places that read them, whether the
  code has a default and which ones the new code adds. The report has them in
  `environment` (schema 1.1.0), by name only: a value never enters it.
- Secrets and personal data: eight rules look for private keys, API tokens,
  passwords, files such as `.env` and key stores, certificates, tax codes,
  IBANs, cards, names, addresses, emails and telephones in every file git does
  not ignore, or tracks in spite of `.gitignore`, whatever its language. The
  values never enter the report, and are hidden in the sources it includes.
  Keys, tokens and passwords are vulnerabilities, which fail the default
  quality gate; the others are security hotspots to review.
- Secrets and personal data in the git history: two rules report what older
  commits still hold and the files no longer do, with the commit to look at.
  A secret that was only removed from its file must be revoked too.
- The web UI has a page for a file with issues that is not analysed code, such
  as a `.env`. It lists the issues and does not show the content.
- The Read theme can be light, dark or like the system, as Hero.
- Ruby and Ruby on Rails: `@qualis/plugin-ruby`, installed and enabled by
  default, analyses Ruby files and ERB templates, without Ruby installed. It has
  the size, complexity and duplication measures of the other languages, and 78
  rules; those for Ruby on Rails run where the project uses it (the option
  `rails` decides otherwise). Installed gems (`vendor/bundle`) and
  `db/schema.rb` are not analysed, specs count as test code, and the
  configuration, the migrations and the Rake tasks are not expected in the
  coverage reports.
- RuboCop: `@qualis/plugin-rubocop`, installed and enabled by default, runs the
  RuboCop of the machine with 349 rules on errors, security, Ruby on Rails and
  performance. It never reads the `.rubocop.yml` of the analysed project, which
  can load code. Without RuboCop a warning says so and the other rules run.
- Brakeman: `@qualis/plugin-brakeman`, installed but not enabled, runs the
  Brakeman of the machine, which follows the data of a request through a Ruby on
  Rails application, with 33 rules. Brakeman is free for non-commercial use
  only, and is not part of Qualis.
- `runTool` in `@qualis/plugin-api`, for the plugins that run a program of the
  machine: it finds it only in the folders of `PATH`, and runs it out of the
  analysed project.
- Invisible characters: the rule `source-text:bidirectional-characters` reports
  the Unicode control characters that show a line in a different order than the
  one it is read in, in text files of any language. They can hide malicious code
  from a review ("Trojan Source", CVE-2021-42574). It is a security hotspot.

- Four more rules of typescript-eslint, off by default:
  `ts-no-unnecessary-type-annotations`, `ts-no-unsafe-never`,
  `ts-no-unused-destructure-type-properties` and
  `ts-restrict-comparison-operands`.

### Changed

- `**/e2e/**`, `**/cypress/**` and `**/*.cy.*` count as test code by default.
- Dependabot opens one pull request a month with all the updates (npm, NuGet,
  GitHub Actions and Docker), no longer one for each group.
- The TypeScript and JavaScript files that no coverage report names count as not
  covered only the lines where a statement starts, as Istanbul and Vitest count
  them, and no longer every line of code: imports, braces and the other lines of
  a statement are left out. The coverage of a project with such files rises, and
  files without statements no longer count.
- With `"newCode": { "reference": "auto" }`, an `origin/HEAD` that shares no commit
  with `HEAD` gives way to `origin/main`, `origin/master`, `main` or `master`.
  git sets it when it clones and does not update it, so after the history was
  rewritten the new code could not be determined.
- `qualis analyze` does not repeat an analysis when nothing has changed since
  the latest one: not the code, the commit, the configuration, the options, the
  reports, the installed packages, nor Qualis and its plugins. It says so and
  shows that result again, with the same exit code and without running the
  tests. `--force` analyses anyway; in CI every run is a new analysis.
- Sources in folders named `bin`, `build` and `coverage` are analysed: these
  folders were always skipped. Qualis analyses one when git tracks files in it,
  or when it is not beside the manifest of a project, and still skips build
  outputs and coverage reports. A project with such sources gets their issues
  and measures. To leave a folder out, add it to `exclude`.
- With the Read theme, the card of a solution is a folder, and its projects are
  the sheets inside: they keep their place when one is chosen, and the label of
  the folder goes back to the whole solution. With more projects than sheets,
  the last one opens the list of them all, with a search, where the tabs had to
  be scrolled.
- A browser that had chosen the Read theme now follows the mode chosen in the
  settings, which starts like the system: on a dark system it opens dark.
- In CI, missing test results or coverage only warn when the configuration sets
  no `qualityGate.onNoData`, as outside CI: a project may have no tests. Other
  conditions without data still fail the gate there. `--strict` or
  `"onNoData": "fail"` make missing tests and coverage fail it too.

### Fixed

- The 38 Microsoft rules specific to C#, such as CA2016 (cancellation token not
  passed on) and CA2014 (`stackalloc` in a loop), were missing from the .NET
  rules without a warning: their library was opened before the one it needs. A
  library that cannot be loaded is now an error.
- Without a `tsconfig.json`, TypeScript took the types of `node_modules/@types`
  from the folder Qualis was started in, not from the analysed project.
- `qualis plugin check` runs the examples of the rules that look at several
  files: a comment with its path starts each one.
- The rules that the .NET SDK reports as warnings by default, such as CA2200 and
  CA2022, are on by default. They were off, because Microsoft's Recommended
  profile does not list them.

## [2.0.0] - 2026-12-31

## [2.0.0-beta.1] - 2026-12-31

### Added

- The web UI has an Evidence page for the projects and the solutions with
  compliance evidence: the latest document is in front and the earlier ones
  behind it, and each comes forward as you go back in time.
- `qualis evidence`: a document for clients and auditors, as HTML and PDF, with
  what the analysis shows for NIS2, the Cyber Resilience Act, DORA and ISO/IEC
  27001, its limits and the fingerprint of its data. `--estimate` adds the
  estimated cost of rebuilding the software, by COCOMO II beside the git history.
- Every report carries a fingerprint, the SHA-256 of its data. `qualis validate`
  has `--fingerprint` to compare it with the one printed on a document.
- `qualis init` adds `.qualis/` to the `.gitignore` of a git repository, and so
  does `qualis analyze` when it creates the configuration.
- The web UI and the documentation in eight languages: English, Italian,
  Spanish, German, Hindi, Russian, Japanese and simplified Chinese, with the
  guides and the pages of the bundled rules. The language is chosen next to the
  settings, or at the top of the documentation, and starts as the browser's.
  The CLI, the reports and the messages of the issues stay in English.
- The cards of the web UI say why a quality gate fails, for example "No coverage
  or test data" or "1 new issue"; that of a solution counts its projects for
  each reason, and names those that fail when they are at most three.
- Two themes in the web UI, chosen in its settings: **Hero**, light, dark or
  like the system, with a start page, the pages of the project on the side, the
  projects in a table, what stops the quality gate first and each issue beside
  the list with its code and its rule; and **Read**, the simple light look the
  UI had. The UI now opens with Hero.
- The linter of the project decides: when the analysed project configures
  ESLint, Oxlint or the .NET analyzers (`.editorconfig`, `.globalconfig`), a
  Qualis rule that detects the same problem as one of its rules follows its
  setting, on or off and its severity, unless `qualis.config.json` sets the
  rule. Executable configurations (`eslint.config.js`, `oxlint.config.ts`) are
  read only when the project is trusted; otherwise the rules they overlap do
  not run, and a warning says how many. The rule pages list the equivalents.
- `qualis trust list` and `qualis trust revoke [dir]`: the answer to the trust
  question is remembered in the user's own `qualis.config.json`, outside every
  repository, and asked again when what would run changes.
- `typescript:cognitive-complexity` and `csharp:cognitive-complexity`: functions
  whose cognitive complexity is above 15.
- `qualis plugin check`: checks a plugin against the contract, with the examples
  of its rules.
- Two tutorials that build a complete plugin, in TypeScript and in any language,
  and a page with every default threshold and the setting that changes it.
- `tests.timeoutMinutes` (default 60): the time limit of each `tests.run`
  command.
- A note in the report's diagnostics when a configuration above the analysed
  folder applies to it, with how to ignore it (`"extends": false`).
- The Qualis UI image is published for `linux/arm64` too: it runs on Apple
  silicon and other ARM computers, where `docker pull` found no image.

### Changed

- `qualis validate` refuses a report whose data were changed after the analysis.
  Reports of earlier versions, without a fingerprint, stay valid.
- In the web UI, the card of a solution has a tab for each of its projects, and
  Failed or Passed is a stamp on every card.
- **Breaking:** the web UI is a read-only viewer of the `.qualis` folders: it
  finds the projects in the folders it is started on
  (`qualis ui [dir...]`, `qualis-ui start [dir...]`) and below
  `QUALIS_BROWSE_ROOT`, and keeps no list of its own.
- **Breaking**, for programs that import the packages: `@qualis/core` exports
  classes with static methods instead of functions (`Analyzer.analyze()` for
  `analyze()`, `ReportWriter.write()` for `writeReport()`,
  `ConfigResolver.load()` for `loadConfig()`), and the CLI package exports
  `Cli.main()`, `ExitCodes` and `CliManifest.VERSION` instead of `main()`, `EXIT`
  and `VERSION`. `@qualis/schema` and `@qualis/plugin-api` keep every name.
- **Breaking:** the default quality gate fails on any new issue and any new
  security hotspot, instead of on the ratings of the new code; it no longer has
  a condition on the blocker issues of the whole project.
- `typescript:function-complexity` and `csharp:function-complexity` (cyclomatic
  complexity) are off by default: the cognitive complexity rules replace them.
- The titles of the rules on cyclomatic complexity, parameters, file length and
  credentials are written anew; their ids are the same.
- The documentation is the same component on the website and in the UI, and both
  use the Lucide icons.

### Removed

- **Breaking:** the upload, import and deletion of projects and reports in the
  web UI, its pages and API routes, and its data folder (with the Docker volume).
- The Python example plugin in `examples/`: the tutorial in any language builds
  one.

### Fixed

- The type-aware TypeScript rules know the types of the packages also when
  `tsconfig.json` does not say how imports are resolved, as in the root of a
  monorepo that only references its projects, or is not there. They could miss
  issues, such as the use of a deprecated function of a package.
- The TypeScript rules on commands, hashes and ciphers follow a function taken
  out of `require` (`const { exec: run } = require("node:child_process")`),
  which they took for a local variable.
- `typescript:deprecated-api` reports `import a = Lib.old` once, on the deprecated
  name, no longer also on the new one.
- The C# rules on SQL and credentials read the text of raw string literals
  (`"""…"""`), on one line and on more; the interpolated ones were read already.
- `csharp:no-hardcoded-credentials` checks the properties with an expression body
  (`string Password => "…"`).
- `csharp:no-unsafe-lock-target` reports `lock ((this))`, with parentheses around
  `this`.
- C# anonymous methods (`delegate { }`) are counted and measured as functions, like
  lambdas: their decisions no longer add to the complexity of the method around
  them, and the limits on complexity and parameters apply to them.
- `qualis validate` on a solution says that a report containing only `null` is
  invalid, as it does for a single report, instead of printing `undefined`.
- The questions of `qualis analyze` share the lines typed ahead or sent together:
  an answer that came with the previous ones was lost, and the run could stop
  with exit code 13. When the input ends before the answer about trust, the
  project is not trusted and nothing is remembered; it was an error (exit code 2).
- A plugin served with `runStdioPlugin` that throws `null` or `undefined` answers
  with an error; the host waited for an answer that never came.
- Dependencies: minimatch 11.0.31, which `@qualis/plugin-eslint` brings through
  ESLint (GHSA-p9q2-3w37-w9wr, a denial of service of medium severity).
- Web UI: a project none of whose reports can be read is listed, with the reason,
  instead of disappearing.
- Web UI: the filters of the issues find files and folders with a comma in their
  name; links made before keep working.
- Web UI: the texts of the file page no longer send to a "Project menu", which
  does not exist any more.
- Web UI: the texts for screen readers round the percentages as the screen does
  ("Coverage 88.6%", no longer "Coverage 88.63636363636364%").
- Web UI: a count of one agrees with its noun ("1 file", "1 issue"), and the
  dependency check names "1 manifest" instead of "1 manifest(s)".
- A rule of a rule pack replaces another only when every rule that replaces it is
  enabled: with the Roslyn defaults, unsafe cipher modes (ECB, OFB, CFB) were no
  longer reported.
- `typescript:no-os-command-injection` follows `const run = promisify(exec)`, and
  no longer takes a parameter or a local function for the import of the same
  name.
- `csharp:no-certificate-validation-bypass` reports the callbacks passed as
  arguments, and `csharp:no-insecure-deserializer` the unsafe settings of
  Json.NET.
- A plugin that writes `null`, a number or a list on its output no longer stops
  the analysis: it is a warning.
- `--format`, `--history` and the ranges of projects are checked before the
  analysis; `qualis ui` ended by a signal exits with 2 instead of 0.
- The Roslyn rule pack no longer blocks when `dotnet restore` writes a lot of
  output.
- The rules of the Roslyn pack were missing from the documentation.
- Dependencies: the package an alias stands for (`npm:lodash@^4.0.0`) is checked
  in yarn lockfiles, instead of the alias, and in npm lockfiles of version 1,
  which skipped it; so are the packages a git or file dependency brings there.
- A `package.json` containing only `null` no longer stops the analysis.
- A SARIF report whose base URI is relative no longer stops the analysis: it is a
  folder of the project.
- The new code is found whatever the git configuration says: with
  `diff.mnemonicPrefix` no changed line was, so the conditions on new code
  passed; nor were the lines after a changed line that starts with `++ `, and
  those of files whose name git quotes.
- ESLint plugin: the `paths` aliases of a `tsconfig.json` in a subfolder, or of one
  it extends or references, are no longer reported as missing packages, which
  skipped the rules about `any` for the whole project.
- A Go or OpenCover coverage block of millions of lines no longer fills the
  memory: it is left out.

### Security

- Programs (git, dotnet) are looked up only in the absolute folders of `PATH`,
  never in the analysed project, also on Windows.
- `tests.run` commands start in an explicit shell, which on Windows does not look
  for programs in the project first.
- `dotnet restore` and the preparation of the Roslyn rule pack have a time limit,
  and the projects they are pointed at must be inside the analysed folder.
- Patterns of the configuration (`externalIssues.types`) and lockfiles are read
  without regular expressions that a crafted text could make very slow.
- Every text of the analysed project printed by the CLI has its control
  characters escaped; `qualis validate` and `qualis result` read the reports of a
  solution only inside its folder.
- Web UI: a Content-Security-Policy runs only its own scripts; the Docker example
  publishes the port on `127.0.0.1` only.
- The build error log a .NET project declares outside the analysed folder, or
  links there, is read only when the project is trusted: the start of any file
  could end up in the report's diagnostics.
- A repository's `.git/config` could still make git run a program during the
  analysis, without trust: through a filter whose name contains `=`, the
  configuration of a submodule, or the transport of a partial clone. In the web
  UI, the check for new commits could run its `gpg.program`.
- A folder of the project laid out as a git folder is no longer taken for a
  repository of its own, with its own configuration (git 2.38 or later).
- The remembered answer to the trust question covers the code of the project's
  plugins: when a file of a plugin, or a package it imports, changes, Qualis
  asks again, and where nobody can answer the project is not trusted. The
  answers remembered so far are asked once more. The question also shows the
  environment and the folder of a plugin command.

## [1.2.1-beta] - 2026-12-04

### Added

- `analysis.missingData` in the report: when there are no tests or coverage,
  why (no report configured, no file matching the patterns, `tests.run`
  skipped for an untrusted project or writing no report, no test code) and
  how to get them. Qualis recognises Vitest, Jest, Mocha, `node --test` and
  .NET test projects and suggests the command that writes a JUnit XML, TRX or
  LCOV/Cobertura report. The CLI summary and the Tests and Coverage cards of
  the UI show the reason and the command instead of a generic empty state.
- The Duplications card of the UI says which thresholds and how many files
  were compared when it finds no duplicated block, and that detection is off
  when `duplication.enabled` is false.
- Documentation: a Language plugin guide for engineers adding a programming
  language, with the full plugin contract (every protocol message, manifest
  and rule metadata, positions in UTF-16 columns, suppression comments, the
  exact definition of each measure, Halstead and duplication tokens,
  invariants, failures and their effect, testing, packaging and trust).

### Fixed

- The dependency check of a workspace member (npm, pnpm or yarn workspaces,
  e.g. a project of a solution) reads the lockfile of the workspace root,
  restricted to the packages the member uses, instead of reporting that the
  member has no lockfile and checking nothing.
- The Python example plugin answers an unsupported `apiVersion` with the
  JSON-RPC error -32602 (invalid params), and documents its limitations
  (UTF-8 byte columns, no suppression comments).
- `typescript:no-sql-injection` and `typescript:dynamic-sql-review` follow how
  a query is built: `let` variables assigned or appended (`+=`) in the
  function, arrays joined with `.join()` (also after `push`), constant object
  properties and chains of variables. Every way the query can be built is
  classified and the worst one is reported. Without type information the
  plugin resolves names lexically, so a shadowed variable is no longer
  confused with an outer one.
- Command and hash rules follow `const` aliases of the function they call and
  algorithm names held in constants.
- C# cyclomatic and cognitive complexity count `when` clauses of switch cases
  and catch filters, and `and` / `or` patterns.
- `csharp:no-blocking-async` recognises the methods of the file that return a
  task (whatever their name), `Task.FromResult` and similar factories, `var`
  variables and `this.` fields, and reports `Task.WaitAll` / `Task.WaitAny`. A
  task counts as awaited only when the `await` runs on every path before the
  use: an await in one branch of an `if` no longer hides a later `.Result`.
- `csharp:no-weak-hash` is a security hotspot to review, like
  `typescript:no-weak-hash`: the same finding has the same type in both
  languages.

### Quality gate and results

- **Breaking:** the default gate fails on a critical or blocker
  vulnerability anywhere (overall `securityRating` worse than C), so a
  critical CVE in a dependency fails it also on the default branch, and on a
  file a plugin could not analyse (new metric `failedFiles`).
- Fail closed: when advisory sources could not check every dependency
  (`measures.overall.uncheckedDependencies`, new metric), an overall
  `securityRating` or `vulnerabilities` condition that would pass has
  incomplete data and follows `onNoData`; the summary says the security
  rating covers what was checked only.
- **Breaking:** in CI (`CI` set, Azure, Jenkins, TeamCity, Buildkite)
  conditions without data fail the gate unless the configuration sets
  `qualityGate.onNoData`; `--no-strict` keeps them as warnings.
- `--quiet` still prints analysis errors and gate conditions without data.
  The summary lists errors and warnings, each message once with a count,
  instead of only counting them.
- A file whose analysis fails, or every file of a language plugin whose
  `prepare` fails, is counted and named instead of only disappearing.
- SARIF: an issue more or less severe than its rule (a critical CVE of the
  dependency rule) gets a rule variant with its own `security-severity`, so
  code scanning ranks it right; results carry `security-severity` too.
- Dependency check: lockfiles in test, fixture, example, sample and docs
  folders are left out and listed (`dependencies.skipPaths`); a nested
  `package.json` that the root lockfile does not lock is reported; the
  settings are recorded in `analysis.parameters.dependencies`.
- The report records the time spent in each phase of the analysis
  (`analysis.phases`): plugins, files, coverage, dependencies and the others.
- Internal: the analysis is split into one function per phase (`analysis/` in
  the core package) instead of one function of 660 lines; the largest has a
  cognitive complexity of 33, down from 306. The report is unchanged.

### Security

- **Breaking:** the Roslyn rule pack builds a .NET project (`dotnet restore`,
  MSBuild design-time load, which run `Directory.Build.*`, targets, NuGet
  feeds and packages, source generators) only when the project is trusted.
  Otherwise the syntactic C# rules run and a warning says why. Plugins receive
  `PluginFactoryContext.trustProject` and must not run project code without
  it. On a terminal the trust question lists the builds too.
- git runs with the repository's command drivers neutralised
  (`core.fsmonitor`, filter, diff, textconv and merge drivers, hooks,
  `diff.external`), and is looked up in `PATH`, never in the analysed folder:
  a `.git/config` of a downloaded project no longer runs code.
- An untrusted configuration can no longer make Qualis write outside the
  project: `output.dir`, a committed `.qualis` or `.qualis/history` link, and
  `dependencies.cacheDir` must lead inside it (`--output` stays free).
- The trust question, security warnings, issue lines and errors show control
  characters and bidirectional overrides as escapes; GitHub annotation
  properties escape `,` and `:`. A command can no longer hide part of itself.
- Dependency check: packages from a private registry (lockfile `resolved`
  URL, `.npmrc`, `.yarnrc.yml`) are never sent to the advisory databases
  (`dependencies.privatePackages: "check"` to send them); the GitHub token is
  sent only to the API origin (pagination links elsewhere are not followed);
  a token GitHub rejects falls back to the anonymous API with a warning;
  advisory text is plain text and only `https://` references are kept.
- `pnpm ui` rebuilds the UI when its sources are newer than the build.
- CI: GitHub Actions pinned by commit SHA, `pnpm audit --prod` (high and
  critical fail), Dependabot for npm, NuGet and Actions.

## [1.2.0] - 2026-12-04

### Added

- Check the dependencies for known vulnerabilities: the versions locked by
  npm, pnpm, yarn and NuGet (lockfiles, restored projects, project files)
  are checked against OSV.dev and the GitHub Advisory Database, and NIST NVD
  confirms the CVEs. Findings are merged by CVE/GHSA alias and reported as
  vulnerability issues with the affected and fixed versions, in the report,
  SARIF, the CLI summary and a new Dependencies tab of the UI. A source that
  cannot be reached is always a warning. Cache, `--offline`,
  `--no-dependencies`, optional `GITHUB_TOKEN` and `NVD_API_KEY`.
- `qualityGate.onNoData` (`warn` by default, `fail`, `ignore`), also per
  condition, and `qualis analyze --strict`: quality gate conditions without
  data can fail the gate. Conditions without data carry the `reason` and the
  `onNoData` policy in the report and in the summary.
- `analysis.newCodeStatus` in the report: why an analysis has no new code.
- The ESLint plugin checks that the packages and types the code imports are
  installed. When some are missing it writes one warning naming them and skips
  the type-aware rules that report values typed `any` (`ts-no-unsafe-*` and
  similar), which otherwise flood the report with false positives; option
  `dependencyCheck: false` turns the check off.
- `analysis.parameters` in the report: the rating, duplication and coverage
  settings the measures were computed with, so that they can be reproduced.
- `analysis.vcs.projectPath`: folder of the project in the git work tree.

### Changed

- `qualis-ui start` shows a folder as it was last analysed, as a solution or as a
  project; installed in a project, it keeps nothing after it ends.

### Fixed

- The quality gate no longer passes silently when new code cannot be
  determined: a shallow clone, a pull request whose target branch was not
  fetched, or a missing merge base now give a warning with the fix
  (`fetch-depth: 0`), instead of being taken for the default branch.
- A coverage or test report given with `--coverage` or `--tests` that matches
  no file stops the analysis (exit code 2); coverage reports that name none of
  the analysed files give a warning.
- SARIF for GitHub code scanning: `originalUriBaseIds` is declared, file paths
  are relative to the repository root also for a project in a subfolder (they
  were relative to the project), and vulnerabilities and security hotspots carry
  `security-severity` and the `security` tag, so alerts are ranked.
- `typescript:no-sql-injection` and `typescript:dynamic-sql-review` follow SQL
  built in a `const` of the same function and passed to the query
  (`const sql = "..." + name; db.query(sql)`), the most common form, which was
  missed. Numbers and booleans inserted in SQL (by type, annotation, `Number()`
  or `parseInt()`) are no longer reported as critical vulnerabilities.
- `typescript:no-weak-hash` is a security hotspot to review instead of a
  vulnerability: MD5 or SHA-1 for an ETag or a cache key is legitimate, and the
  rule cannot tell the use.
- `csharp:no-blocking-async` reports `.Result`, `.Wait()` and
  `.GetAwaiter().GetResult()` on any task the file declares (parameters,
  locals, fields of type `Task`/`ValueTask`, `Task.Run`, `Task.WhenAll`), not
  only on calls of `...Async` methods; tasks awaited earlier in the method are
  not reported.
- Files with type declarations only (interfaces, type aliases, `declare`) no
  longer count as uncovered code when they are missing from the coverage
  reports: the TypeScript plugin now reports the executable lines of a file,
  as the C# plugin does.
- Reports are written atomically (temporary file and rename): the UI, which
  polls `report.json`, never reads half a report.

### Security

Analysing a repository no longer runs or leaks anything the repository chooses
(see the new [Security model](docs/content/security.md) page).

- **Breaking:** `tests.run` commands of the configuration, plugins named by a
  path or a command, and plugin packages installed only in the analysed project
  run only when the project is trusted: `qualis analyze --trust`,
  `QUALIS_TRUST=1`, or a yes at the question Qualis asks on a terminal.
  `--run-tests <command>` still always runs. Pipelines that rely on
  `tests.run` must add `--trust`.
- Bundled plugins resolve from the installation of Qualis first, so a fake
  copy in the project's `node_modules` is never loaded.
- Symbolic links that leave the project (to home files, `/proc/self/environ`)
  are skipped with a warning, for source files and for coverage, test and
  linter reports, so their content cannot reach the report.
- Web UI: `pnpm ui` listens on `127.0.0.1`; requests for unknown host names
  (DNS rebinding) and cross-site requests that change data (CSRF) are refused;
  pages send `frame-ancestors 'none'`, `X-Frame-Options`, `nosniff` and
  `Referrer-Policy`. New settings `QUALIS_ALLOWED_HOSTS` and `QUALIS_HOST`.
- Dependencies: next 16.4.6, fast-xml-parser 5.12.1, eslint 10.16 (fixes the
  critical cross-spawn advisory).
- Each of these cases is reported, never silent: a security warning in the
  report's diagnostics (`source: "security"`), printed by the CLI even with
  `--quiet`, a `::warning` annotation on GitHub Actions, and a notice at the
  top of the project overview in the web UI. A copy of a bundled plugin found
  in the project is reported too.
- `SECURITY.md` with the disclosure policy.

## [1.1.0] - 2026-12-03

### Added

- Analyse a folder with several projects as one project or as a solution:
  `--as project|solution`, `--projects`, or a question on a terminal whose answer
  is saved in `qualis.config.json`; a solution has a report per project and a
  `solution.json`.
- The web UI on npm as `@certifie/qualis-ui`: `qualis-ui start`, or `qualis ui`
  from the CLI.
- `tests.run` in the configuration, `--run-tests` and `--no-run-tests`: commands
  that run the tests before the analysis reads their reports.
- Coverage from JaCoCo XML, Clover XML and Go coverage profiles.
- `qualis result` prints the gate and the summary of the latest report
  (`--issues`, `--json`, `--no-fail`), and `qualis validate` takes a report, a
  folder or nothing.

## [1.0.0] - 2026-11-23

All packages are published on npmjs at 1.0.0. The release pipeline takes
the version from the tag, so `package.json` is not bumped.

### Added

- Publish the packages on npmjs as well as GitHub Packages.
- Contributing guide and `NOTICE` with the attribution to Qualis.

### Changed

- Releases are built only from tags named `vX.Y.Z`.
- Rewrite the README around the user journey and move the details to the
  documentation site.
- Restructure the documentation site around the user journey.
- Forks may use any name; the credit to Qualis stays.

### Fixed

- Deploy GitHub Pages from its own job, also when no release is
  published.

## [0.1.0] - 2026-11-21

### Added

- First version of Qualis: CLI, core, plugin API and schema packages, the
  UI app, and the C#, Roslyn, ESLint and TypeScript plugins.
- Release pipeline: tests, GitHub Release, GitHub Packages and Pages.

[Unreleased]: https://github.com/CERTIFIE/qualis/compare/v2.0.0...HEAD
[2.0.0]: https://github.com/CERTIFIE/qualis/releases/tag/v2.0.0
