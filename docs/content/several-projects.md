---
title: Several projects in one folder
description: Monorepos, workspaces and .NET solutions: analyse a folder as one project or as a solution with one report per project.
---
The folder where `qualis analyze` runs is the project, and its `.qualis/` holds the analysis of everything below it. When that folder visibly contains several projects, as a monorepo with workspaces or a .NET solution with several `.csproj`, Qualis does not decide alone whether it is one project or a solution: it asks once and saves the answer in `qualis.config.json`, so the question does not come back and CI does the same as the developer's machine.

## How Qualis finds the projects

Before any plugin runs, Qualis looks at the manifests below the folder, up to 4 levels down. Files ignored by git, hidden folders and `node_modules`, `bin`, `obj`, `dist`, `build`, `out`, `coverage`, `target` and `vendor` are skipped. A sub-folder is a project when it has:

| Marker | Notes |
|---|---|
| A workspace declaration of the root: `pnpm-workspace.yaml`, or `workspaces` in the root `package.json` (npm, Yarn, Bun) | The workspace packages are the JavaScript projects, exactly. |
| A `package.json` with a `name` | Without workspace declarations. Manifests inside `test`, `tests`, `__tests__` and `fixtures` folders are test data, not projects. |
| A `.csproj` | Each `.csproj` is a project; a `.sln` or `.slnx` does not group them, it only gives the solution its default name. Test projects (`*.Tests.csproj`, `*.Test.csproj`, `<IsTestProject>true</IsTestProject>`) are listed but not selected by default: their test and coverage reports belong to the projects they test. |
| A `qualis.config.json`, or a `.qualis/report.json` | Someone already configured or analysed it on its own. |

The root itself is never one of them, and a project inside another project is part of it. Qualis asks when it finds **at least two projects** other than test projects; a folder with one project is analysed as before.

## The question

In a terminal, `qualis analyze` (and `qualis init`) show what they found and ask:

```text
$ qualis analyze
This folder contains 5 projects:
  packages/core               package.json       @gitcat/core
  packages/desktop            package.json       @gitcat/desktop
  packages/mcp-server         package.json       @gitcat/mcp-server
  packages/vscode-extension   package.json       @gitcat/vscode-extension
  packages/website            package.json       @gitcat/website

How should Qualis analyse it?
  1) As one project: one report for the whole folder
  2) As a solution: one report per project, grouped as a solution
  3) As a solution, choosing the projects
Choice [1-3]: 2
Solution name [gitcat]:
Save this in qualis.config.json? [Y/n] y
```

The answer is saved in the root's `qualis.config.json` (created if there is none):

```json title="qualis.config.json"
{ "layout": "project" }
```

or

```json title="qualis.config.json"
{
  "solution": {
    "name": "gitcat",
    "projects": ["packages/*"]
  }
}
```

`projects` takes folders and globs relative to the root (`packages/*`; a leading `!` excludes), so new packages join without editing. When every workspace package is chosen, Qualis saves the workspace patterns themselves. Without `projects`, or with `"layout": "solution"`, the members are the projects Qualis detects at each run. If you do not save, the choice applies to this run only and the next run asks again.

## In CI

A pipeline cannot answer. When the question would be asked and there is no terminal (or `CI` is set), `qualis analyze` **exits with 2 without analysing**:

```text
error: this folder contains 5 projects (packages/core, packages/desktop, …).
Decide how to analyse it, either in qualis.config.json ("layout": "project", or a "solution" section)
or on the command line: qualis analyze --as project | --as solution [--projects <glob,...>]
Run `qualis init` in a terminal to choose interactively.
```

A silent default would make CI produce a different result from the developer's machine. Commit the saved choice, or pass it on the command line: `--as project`, `--as solution` and `--projects <glob,...>` (which implies `--as solution`) also override a saved choice for one run.

## What a solution analysis writes

- Each project is analysed as a normal project, from its own folder: its own `.qualis/report.json` and `history/`, and its own project key and name (from its configuration, otherwise its package or `.csproj` name). Coverage and test report globs are looked up **in each project's folder**, so `coverage/lcov.info` is the coverage of the project it sits in, and a project without a report has no coverage rather than diluting the others.
- The root gets `.qualis/solution.json`, a small index ([solution.schema.json](schemas/solution.schema.json)): the solution name and, for each member, its folder, key, name, latest report and [tags](configuration.html#what-a-project-is-made-of), with the tags of the whole solution. The combined metrics are computed from each member's latest report.
- The terminal shows the solution summary: one line per project with its gate, ratings, coverage and issues, the worst rating of each kind, and the coverage weighted by lines to cover with how many projects have coverage. The exit code is `1` when any project's quality gate failed, `2` when a project could not be analysed.
- The [Qualis UI](web-ui.html) imports a folder with `.qualis/solution.json` as a solution with that name and those projects.

Running `qualis analyze` in one member's folder analyses that project alone, with the same settings it gets in the solution, and updates its report: the solution never keeps stale numbers.

## Configuration of the projects

A project of a solution uses the root's configuration, **overridden** by its own `qualis.config.json` when it has one, as `extends` works in ESLint or tsconfig:

- `rules` are merged per rule id: a project can switch off or tune one rule without repeating the others;
- `qualityGate` is replaced as a whole: a gate is one decision, and merging conditions would produce a gate nobody wrote;
- the other sections (`coverage`, `tests`, `externalIssues`, `duplication`, `newCode`, `ratings`, `output`) are merged per key; arrays (`exclude`, report globs, `plugins`) are replaced, not concatenated, so a project can remove an entry;
- glob patterns (`include`, `exclude`, report globs, test sources) are matched inside the project, whichever file they come from; local plugin paths of the root's file stay relative to the root;
- `project`, `layout` and `solution` describe the root folder and are not inherited;
- `"extends": false` in a project's file ignores the root's settings entirely.
