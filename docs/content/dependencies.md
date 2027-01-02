---
title: Vulnerable dependencies
description: Check the package versions of the lockfiles against OSV.dev, the GitHub Advisory Database and NIST NVD.
---
`qualis analyze` reads the package versions the project locks and checks each one against three public advisory databases. Every vulnerability found is an issue of type **vulnerability** on the line of the lockfile (or project file) that declares the version, so it counts in the security rating, the quality gate, the report, SARIF and the web UI. The **Dependencies** tab of the UI lists them with the affected and fixed versions.

## What is read

| Ecosystem | Manifests (most precise first) |
| --- | --- |
| npm | `package-lock.json`, `npm-shrinkwrap.json`, `pnpm-lock.yaml` (v5 to v9), `yarn.lock` (classic and Berry) |
| NuGet | `packages.lock.json`; `obj/project.assets.json` after `dotnet restore` (transitive packages included); otherwise the `PackageReference` versions of `*.csproj`/`*.fsproj`/`*.vbproj` with `Directory.Packages.props`; `packages.config` |
| RubyGems | `Gemfile.lock` (or `gems.locked`) |

A project that is a member of an npm, pnpm or yarn workspace usually has no lockfile of its own: Qualis then looks for the lockfile in the parent folders, up to the workspace root (a folder with `workspaces` in its `package.json` or a `pnpm-workspace.yaml`) and never above the git work tree, and reads from it only the packages this project uses: its own dependencies, those of the workspace packages it depends on, and theirs, transitively. The issues are then raised on the project's `package.json`, on the line of the direct dependency that brings the package in.

Links, workspace members, `file:` and git dependencies are not published packages and are skipped. Nothing else is skipped silently: a `package.json` without lockfile, a `Gemfile` without `Gemfile.lock`, a NuGet version range (`[3.0,4.0)`) or a manifest that cannot be read is a warning in the diagnostics.

## The sources

| Source | Used for |
| --- | --- |
| [OSV.dev](https://osv.dev/) | Finds the vulnerabilities of each package version (aggregates GitHub, npm, NuGet and other databases; also flags malicious packages). |
| [GitHub Advisory Database](https://github.com/advisories) | Finds the reviewed GitHub advisories of each package version, with severity, CVSS and first patched version. |
| [NIST NVD](https://nvd.nist.gov/) | Confirms each CVE found by the other two and gives its CVSS score and CWEs. NVD indexes products by CPE, not by package name, so asking it by package would give false matches. |

The same vulnerability under several ids (CVE, GHSA, OSV) is merged into one entry that lists every id and the sources that report it. The severity is the highest one the sources give; the fixed version is the highest first-fixed version any source names.

Issue severity: critical → critical, high → major, medium → minor, low → info, unknown → major, malicious package → blocker. A severity set for the rule `dependencies:vulnerable-dependency` in `rules` applies to all of them; `"off"` keeps the list in the report without issues.

## When a source cannot be reached

The report always says what was checked. Each source has a status in `dependencies.sources` of the report (`ok`, `partial`, `failed`, `disabled`), and anything but `ok` is a **warning** diagnostic, also printed by the CLI next to the summary and shown on the Dependencies tab. When a source is down, cached answers are used if there are any, with a warning that gives their date.

## Cache, offline use and CI

Answers are cached in the user's cache folder (`$XDG_CACHE_HOME/qualis/advisories`, `~/.cache/qualis/advisories`, `%LOCALAPPDATA%\qualis\advisories`) for 24 hours. In CI, keep this folder between runs (for example with `actions/cache`) to save requests.

- `--offline` (or `"offline": true`) uses only the cache: packages not in it are reported as not checked.
- `--no-dependencies` (or `"enabled": false`) skips the check.
- Behind a proxy, Node.js uses `HTTPS_PROXY` only with `NODE_USE_ENV_PROXY=1` (Node.js 22.21 or later).

Optional credentials, read from the environment:

| Variable | Effect |
| --- | --- |
| `GITHUB_TOKEN` (or `GH_TOKEN`, `QUALIS_GITHUB_TOKEN`) | GitHub rate limit 5,000 requests per hour instead of 60. Any token works, no scope is needed. |
| `NVD_API_KEY` | NVD rate limit 50 requests in 30 seconds instead of 5 ([request a key](https://nvd.nist.gov/developers/request-an-api-key)). Without it, a project with many CVEs takes a while the first time. |

## Test fixtures, examples and docs

Lockfiles in test, fixture, example, sample and documentation folders (`**/test/**`, `**/tests/**`, `**/__tests__/**`, `**/fixtures/**`, `**/__fixtures__/**`, `**/testdata/**`, `**/example(s)/**`, `**/sample(s)/**`, `**/docs/**`) describe what a test or an example installs, not what the project ships: they are not checked, and a note lists them. Set `dependencies.skipPaths` to other globs, or to `[]` to check every lockfile.

A `package.json` with dependencies is reported when no lockfile locks it: neither its own nor a parent lockfile that names its folder as a workspace member.

## When nothing could be checked

Package versions that no source could check are counted in `measures.overall.uncheckedDependencies`. The security rating then covers the code and the checked packages only, and the summary says so. An overall `securityRating` or `vulnerabilities` condition of the quality gate that would pass has incomplete data and follows `onNoData`: a warning by default, a failure with `--strict` and in CI. See [Quality gate](quality-gate.html#no-data).

## Privacy

The names and versions of the packages are sent to OSV.dev and GitHub, and the CVE ids to NVD; no source code is sent.

Packages from a private registry are never sent: those whose lockfile `resolved` URL is not the public npm registry (`registry.npmjs.org`, `registry.yarnpkg.com`), and those that `.npmrc` (`@acme:registry=…`, `registry=…`) or `.yarnrc.yml` (`npmScopes`, `npmRegistryServer`) send to another registry. So are gems from a source other than `rubygems.org`. A note names them; they are not checked. Set `privatePackages` to `"check"` to send them anyway. List other private names in `exclude`.

The GitHub token is sent only to `api.github.com`. A token that GitHub rejects (HTTP 401) is dropped for the run with a warning, and the anonymous API is used.

## Configuration

```json title="qualis.config.json"
{
  "dependencies": {
    "sources": ["osv", "github", "nvd"],
    "cacheHours": 24,
    "timeoutSeconds": 120,
    "exclude": ["@acme/*"],
    "ignore": [
      { "id": "CVE-2021-23337", "package": "lodash", "reason": "template() is never called", "until": "2027-03-31" }
    ]
  }
}
```

An accepted vulnerability (`ignore`) stays in the report, marked as accepted, without an issue; after `until` it is reported again, with a warning. An `ignore` entry that matches nothing is pointed out so it can be removed.
