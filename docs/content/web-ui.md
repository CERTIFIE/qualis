---
title: Use Qualis UI
description: Show the repositories analyzed with the qualis command: their results, the solutions they belong to, and favorites.
---
Qualis UI shows the results of the `qualis` command: projects, quality gates, issues, code, rules and history. It reads the same [report format](report-format.html) that any other tool can read. To install it, see [Install Qualis UI](ui-install.html).

## Connect a repository

**Step 1.** Analyze the repository with the [CLI](usage.html). It writes `.qualis/report.json`, and keeps the previous analyses in `.qualis/history/`:

```bash
cd ~/projects/my-app
qualis analyze
```

**Step 2.** In the repository folder run `qualis-ui start` ([installed from npm](ui-install.html#with-npm)): it opens on that folder's projects. With Docker, mount the folder that contains your repositories under `/workspace`: every analysed project below it is shown.

**Step 3.** That's it: the UI reads `.qualis/` on every visit, so each new `qualis analyze` appears by itself, with the history of the previous ones. The UI never writes into the folder, nor anywhere else.

## Where the projects come from

Qualis UI keeps no list of projects: at every visit it looks for `.qualis` folders, up to 4 levels below

- the folders it was started on: `qualis-ui start ~/projects/my-app ~/projects/shop` (`pnpm ui <folder>…` from a checkout);
- the root folder `QUALIS_BROWSE_ROOT` when it is set (`/workspace` in Docker, `--browse-root` with `qualis-ui start`).

Hidden folders (such as `.git`) and `node_modules`, `bin`, `obj`, `dist`, `build`, `target` and `vendor` are skipped. A project's key and name are those of its latest report; two projects with the same key get `-2`, `-3`. A project whose folder is removed disappears at the next visit.

An analysis made where the UI cannot see it, for example in CI, is shown once its `.qualis` folder is copied into a folder the UI reads.

## Themes

The gear at the top right opens the settings. Every theme shows the same results and has the same functions:

| Theme | What it is |
|---|---|
| **Hero** | A start page with the latest projects, the pages of the project on the side (at the bottom on a phone), the projects in a table, what stops the quality gate first, and each issue beside the list with its code and its rule. Light, dark or like the system. |
| **Read** | One column of cards, simple, for those who want to read the results and nothing else. Light, dark or like the system. |

The UI opens with Hero, light or dark like the system. **Moving lines** turns off the lines that light up on the start page and, under the mouse, in the band at the top; they also stay still when the system asks for less motion.

The choice is saved in a cookie of the browser, `qualis-theme`, so that the page arrives already drawn with it.

## Languages

Qualis UI and this documentation are in English, Italian, Spanish, German, Hindi, Russian, Japanese and simplified Chinese. The language is chosen at the top right, next to the settings; until then the UI follows the browser's language, or is in English when Qualis does not have it. The choice is saved in a cookie of the browser, `qualis-language`.

The names and the pages of the bundled rules are translated too; the rules of other plugins read as their authors wrote them. The `qualis` command, its reports and the messages of the issues are in English.

## Solutions

A solution groups related projects, for example the services and apps of one product. A folder that `qualis analyze` analysed as a solution (`--as solution`, see [Several projects in one folder](several-projects.html)) has a `.qualis/solution.json`: the UI shows it as a solution of the projects it lists, with its name. When the folder is analysed again as one project, its newer `report.json` makes it a project again.

A solution card and the solution page show combined metrics of the latest analyses of its projects:

| Metric | How it is combined |
|---|---|
| Issues, lines of code, technical debt | Sums |
| Coverage | Weighted by lines to cover |
| Duplications | Weighted by lines |
| Debt ratio | Weighted by lines of code |
| Ratings | The worst among the projects ("worst of N projects") |
| Quality gate | A solution has none of its own: the page counts its projects' gates ("2 of 5 failing") and names the failing ones; the card also says why, with the number of projects for each reason |
| Issues trend | The sum of each project's latest value at every analysis date, from the date every project has an analysis; not shown when a project has none |

With the Read theme, the card of a solution on the Projects page is a folder: its label stands for the whole solution and its sheets for the projects, the ones that fail first. Choose a sheet to see only the measures of that project, with a title that names both, as in **Platform / Platform API**; the sheets keep their place, and the label of the folder goes back to the whole solution. When the projects are more than the sheets, the last one opens the list of them all, with a search. The sheets leave out an npm scope (`@acme/`) that all the names share.

With the Read theme, opening a project of a solution shows the path **Projects › Solution › Project**.

## Favorites

The bookmark on a project or solution (on its card and next to its title) marks it as a favorite, and **Favorites** on the Projects page shows only them. With the Read theme:

- a favorite solution is shown as a whole, with its favorite projects marked inside it;
- a favorite project of a solution that is not a favorite is shown on its own, with a link to the solution it belongs to.

With the Hero theme the table lists the favorite projects and those of the favorite solutions.

Favorites and the All / Favorites choice are saved **in the browser** (local storage): the UI has no user accounts, so every browser keeps its own. Where local storage is not available, favorites last until the page is reloaded.

## Analyses behind their branch

For a project in a git repository, the UI compares the commit an analysis was made on (`analysis.vcs` in the report) with the same branch in the folder now. Only the commits that touch the project folder count, so the projects of a monorepo are not marked by each other's changes.

- On a project card, or in its line of the table, an amber **N commits behind** (or **Branch moved**, when the analysed commit is no longer on the branch after a rebase or reset), and **Up to date** when the branch has no newer commit in the folder. The tooltip names both commits.
- On a solution card, **N of M behind**, with the projects in the tooltip.
- In the project header, a thin strip under the details says how far behind the analysis shown is, when the newest commit was made, and copies the `qualis analyze` command for the folder.

Nothing is shown for analyses without a branch or commit (detached HEAD, no git), or a branch the folder does not have. Answers are kept for 10 seconds.

## The code view

Reports do not embed the sources by default. The file view reads the file from the project folder and compares it with the `sha256` recorded in the report:

- **unchanged**: the code is shown with issues, coverage and duplicated lines;
- **changed since the analysis**: the current file is shown with a warning, because lines may not line up;
- **not available**: the file is gone: issues and coverage are listed by line.

A report analysed with `--include-sources` (`output.includeSources`) carries the code itself and needs no source file.

## Who can see it

The UI has no login: whoever reaches it sees the reports and the code of the projects it shows. It listens on this computer only unless you choose otherwise. To share it, use a network where everyone may read those projects, or put it behind a reverse proxy that asks for a login, and add the name people type to `QUALIS_ALLOWED_HOSTS`: requests for unknown host names are refused. See [Install Qualis UI](ui-install.html#settings) for the settings and [Security model](security.html#the-web-ui) for what the UI refuses.

## Documentation

**Docs**, in the header or on the side, opens this documentation inside the UI, with its own search: on the documentation pages the header search looks through the pages and the rules. The **?** next to the quality gate, the ratings, the coverage, the tests, the duplications, the technical debt and the metrics opens the page that explains them, and the **?** next to a rule's name opens the rule's page.

The published image already contains them.

