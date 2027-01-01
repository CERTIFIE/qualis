---
title: New code
description: How Qualis decides which lines are new and what it measures on them.
---
New code is every line **added or changed** since the reference, including uncommitted changes in the working tree. Files not yet tracked by git are new in full. Deleted lines are not new code.

## Choosing the reference

| `newCode.reference` | Behaviour |
|---|---|
| `"auto"` (default) | On a pull request, the target branch from the CI variables (`GITHUB_BASE_REF`, `SYSTEM_PULLREQUEST_TARGETBRANCH`, `CI_MERGE_REQUEST_TARGET_BRANCH_NAME`). Otherwise the default branch: `origin/HEAD`, then `origin/main`, `origin/master`, `main`, `master`. An `origin/HEAD` that shares no commit with `HEAD`, as after the history was rewritten, gives way to the first of the others that shares one. On the default branch itself there is no new code. |
| `"origin/main"`, a tag or a commit | Compare with this reference. If it does not exist, the analysis fails with exit code 2. |
| `null` | Disable new-code detection. |

Qualis compares with the **merge base** of `HEAD` and the reference (`git merge-base`), so commits added to the target branch after the branch was created are not counted as new.

## CI checkouts

New code needs the reference branch and enough history to find the merge base. Many CI checkouts are **shallow** (`actions/checkout` fetches one commit by default) and miss both. Qualis then cannot tell which lines are new: it says so in a warning (`New code cannot be determined: …`), records the reason in `analysis.newCodeStatus` of the report, and the new-code conditions of the quality gate have no data (see [No data](quality-gate.html#no-data)). Cases detected:

- the target branch named by the CI variable is not in the clone;
- `HEAD` and the reference have no common commit in the clone (history cut by `--depth`);
- a shallow clone of a single branch other than `main` or `master`, where `origin/HEAD` points at the cloned branch itself;
- the project is not in a git work tree.

Fetch the full history (`fetch-depth: 0` with `actions/checkout`, `fetchDepth: 0` on Azure DevOps, `git fetch --unshallow`), or set `newCode.reference` explicitly. Run with `--strict` so that a broken checkout fails the gate instead of passing it unchecked.

## What is measured

| Measure | Meaning |
|---|---|
| Lines, lines of code | Added or changed lines, and those of them that contain code. |
| Issues | Issues whose first line is a new line (`isNew: true` in the report). |
| Ratings, debt | Computed on the new issues and the new lines of code. |
| Coverage | Coverage of the new lines that the coverage report knows about. |
| Duplications | New lines that belong to a duplicated block. |

## Stable issues

Each issue has a fingerprint built from the rule, the file, the text of the offending line and its rank among identical lines. An issue keeps the same id when unrelated lines are inserted above it, which lets viewers track issues from one analysis to the next.
