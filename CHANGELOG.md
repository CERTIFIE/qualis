# Changelog

All notable changes to Qualis are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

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
