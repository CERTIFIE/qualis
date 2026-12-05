# Changelog

All notable changes to Qualis are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Sign-in for Qualis UI: `qualis-ui add <email>` gives someone access, and
  once anybody has access the UI asks everyone to sign in, with a link sent
  to their e-mail (SMTP or Resend; without mail settings the link appears in
  the terminal) or single sign-on (any OpenID Connect provider: Entra ID,
  Google Workspace, Okta, Keycloak, …; or GitHub), with Better Auth. Projects
  are visible only to people with a role on them (viewer, maintainer,
  administrator; `*` for every project), the **Access** page manages people,
  roles and CI tokens and shows an audit log of sign-ins, uploads and
  changes. `qualis-ui users` and `qualis-ui remove` list and remove people;
  `qualis-ui start -a 0.0.0.0` refuses to listen on the network while nobody
  has access (unless `--insecure`), and `--url` gives the public address.
  With nobody added nothing changes: the UI is a local tool without login.
- `qualis upload`: sends the latest analysis (every project's, at a solution
  root) to a Qualis server with a CI token (`QUALIS_TOKEN`), adding the CI
  branch when the report has none.
- Projects with analyses of several branches get a Branch select, and their
  history charts follow the branch of the analysis shown.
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

### Fixed

- The dependency check of a workspace member (npm, pnpm or yarn workspaces,
  e.g. a project of a solution) reads the lockfile of the workspace root,
  restricted to the packages the member uses, instead of reporting that the
  member has no lockfile and checking nothing.
- The Python example plugin answers an unsupported `apiVersion` with the
  JSON-RPC error -32602 (invalid params), and documents its limitations
  (UTF-8 byte columns, no suppression comments).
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

## [1.0.0] - 2026-11-23

All packages are published on npmjs at 1.0.0. The release pipeline takes
the version from the tag, so `package.json` is not bumped.

### Added

- Publish the packages on npmjs as well as GitHub Packages (#6, #7).
- Contributing guide and `NOTICE` with the attribution to Qualis (#4).

### Changed

- Releases are built only from tags named `vX.Y.Z` (#7).
- Rewrite the README around the user journey and move the details to the
  documentation site (#5).
- Restructure the documentation site around the user journey (#5).
- Forks may use any name; the credit to Qualis stays (#4).

### Fixed

- Deploy GitHub Pages from its own job, also when no release is
  published (#2, #3).

## [0.1.0] - 2026-11-21

### Added

- First version of Qualis: CLI, core, plugin API and schema packages, the
  UI app, and the C#, Roslyn, ESLint and TypeScript plugins.
- Release pipeline: tests, GitHub Release, GitHub Packages and Pages (#1).

[Unreleased]: https://github.com/CERTIFIE/qualis/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/CERTIFIE/qualis/compare/v0.1.0...v1.0.0
[0.1.0]: https://github.com/CERTIFIE/qualis/releases/tag/v0.1.0
