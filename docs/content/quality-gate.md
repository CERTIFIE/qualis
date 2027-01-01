---
title: Quality gate
description: The conditions that decide whether an analysis passes, the default gate and how to define your own.
---
The quality gate is a list of conditions on metrics. The analysis **fails** when at least one condition fails; the CLI then exits with code 1.

## Default gate

| Metric | Scope | Fails when |
|---|---|---|
| Issues | New code | above 0 |
| Security hotspots | New code | above 0 |
| Coverage | New code | below 80 % |
| Duplicated lines | New code | above 3 % |
| Security rating | Overall | worse than C: a critical or blocker vulnerability, in the code or in a dependency |
| Test failures | Overall | above 0 |
| Files not analysed | Overall | above 0 |

The default gate concentrates on new code: an old project can adopt Qualis without fixing its history first, while every change must be clean, with no new issue and no new security hotspot. Three overall conditions hold everywhere, also on the default branch where there is no new code: a critical vulnerability (a known critical CVE in a dependency included), a failed test and a file that could not be analysed fail the gate. The coverage and duplication targets are team conventions; adapt them to your project.

## No data

A condition whose metric is not available has **no data**. The report gives the reason (`reason`) and the policy that applied (`onNoData`), and the summary prints both under the condition. Typical reasons:

- no coverage or test report is configured, the configured pattern matches no file, or the reports name none of the analysed files (wrong paths);
- new code cannot be determined: the project is not a git work tree, the clone is shallow, or the target branch of the pull request was not fetched (see [New code](new-code.html#ci-checkouts));
- the dependencies could not all be checked for vulnerabilities (the advisory sources were not reachable, or `--offline` without cached answers). Then an overall `securityRating` or `vulnerabilities` condition that would pass has **incomplete data**: it keeps its value, but it is handled like a condition without data, because it passes on the code and the checked packages only. A condition that fails anyway still fails.

What such a condition does is set by `onNoData`, for the whole gate or per condition:

| `onNoData` | Effect |
|---|---|
| `"warn"` (default outside CI, and everywhere for missing tests and coverage) | The condition stays **no-data** and does not fail the gate; the summary and the diagnostics warn that it was not evaluated. |
| `"fail"` (default in CI for the other conditions) | The condition **fails**, and with it the gate. |
| `"ignore"` | The condition stays **no-data**, without a warning. |

```json title="qualis.config.json"
{
  "qualityGate": {
    "onNoData": "fail",
    "conditions": [
      { "metric": "coverage", "scope": "new", "operator": "lt", "threshold": 80 },
      { "metric": "testFailures", "operator": "gt", "threshold": 0, "onNoData": "ignore" }
    ]
  }
}
```

`qualis analyze --strict` applies `"fail"` to every condition without its own `onNoData`, without changing the configuration. In CI (the `CI` variable set, as on GitHub Actions, GitLab and most services, or Azure Pipelines, Jenkins, TeamCity, Buildkite) this is the default when the configuration sets no `qualityGate.onNoData`: nobody reads the warnings of a pipeline that passes. Missing test results and coverage are the exception: they only warn in CI too, because a project may have no tests. With `--strict` or `"onNoData": "fail"` they fail the gate. `--no-strict` keeps `"warn"` there.

`--quiet` does not hide what was not measured: it still prints the conditions without data, the analysis errors (files not analysed) and the security warnings on stderr.

Some conditions do not apply to an analysis, and are never failed for lack of data: new-code conditions on the reference branch itself (there is no new code to judge) or with new-code detection disabled, and new-code coverage or duplication when the change adds no line of code.

A coverage or test report given on the command line (`--coverage`, `--tests`) that matches no file stops the analysis with exit code 2: the pipeline asked for that file. A pattern of the configuration (`coverage.reports`, `tests.reports`) that matches no file gives no data instead, because the same configuration also serves runs without tests (a developer's machine): the gate fails on it only with `--strict` or `"onNoData": "fail"`, also in CI.

## Custom gate

```json title="qualis.config.json"
{
  "qualityGate": {
    "name": "Release",
    "conditions": [
      { "metric": "securityRating", "scope": "overall", "operator": "gt", "threshold": "A" },
      { "metric": "securityHotspots", "scope": "new", "operator": "gt", "threshold": 0 },
      { "metric": "coverage", "scope": "new", "operator": "lt", "threshold": 90 },
      { "metric": "testFailures", "operator": "gt", "threshold": 0 }
    ]
  }
}
```

- `operator` is `gt` (fails when the value is greater, or the rating worse) or `lt` (fails when the value is lower).
- `threshold` is a number, or a rating letter for rating metrics.
- `scope` is `overall` (default) or `new`.

## Metrics

| Metric | Overall | New code |
|---|---|---|
| `reliabilityRating`, `securityRating`, `maintainabilityRating` | yes | yes |
| `issues`, `blockerIssues`, `criticalIssues`, `majorIssues` | yes | yes |
| `bugs`, `vulnerabilities`, `securityHotspots`, `codeSmells` | yes | yes |
| `technicalDebtMinutes`, `debtRatio` | yes | yes |
| `coverage`, `lineCoverage`, `branchCoverage` | yes | yes |
| `duplicatedLinesDensity` | yes | yes |
| `testFailures` (failed + errors), `testSuccessDensity` | yes | no |
| `failedFiles`: files a plugin could not analyse, missing from every other measure | yes | no |
| `uncheckedDependencies`: package versions no advisory source could check (no data when the check is off) | yes | no |

An inconsistent condition (a letter for a numeric metric, a test metric on new code) stops the analysis with exit code 2.
