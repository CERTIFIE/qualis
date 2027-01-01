# CLAUDE.md — Qualis

Rules for every change to this repository, whoever or whatever writes it. Qualis is an open source static code
analyzer: a CLI (`packages/cli`) on an engine (`packages/core`), language plugins (`plugins/`), an open report format
(`packages/schema`), a plugin contract (`packages/plugin-api`) and a web UI (`packages/ui`). How to build and
contribute is in `CONTRIBUTING.md`.

## Settled rules

The code is being brought to these rules area by area. **Every new or changed line
follows them from its first commit**, and code that is moved or touched leaves at this level.

| What is asked for | Where it is described | What checks it |
|---|---|---|
| Files of at most 512 lines, functions of at most 128 lines of code, cognitive complexity at most 15 | Readable code | Oxlint |
| No nested ternary, braces on every block, blank lines between blocks | Readable code | Oxlint, Oxfmt |
| No `any`, no unsafe member access, no needless type assertion | Readable code | Oxlint, `tsc` |
| The layering of the packages, no import cycle | Layering | Oxlint, review |
| One component per file in the UI, Tailwind before hand-written CSS, no `style` attribute | The web UI | Oxlint, review |
| A component with files of its own has a folder: `index.tsx`, `components/`, `types/`, `lib/`; what is shared goes up; at most two levels | The web UI | `test/code-rules.test.ts` |
| Issues fixed in the code, never silenced | Readable code | Review |
| No dead code | Readable code | Review |
| One class or interface per `.ts` file, named after it; functions are methods; `.tsx` files hold functions only | Readable code | `test/code-rules.test.ts` |
| Tests first; coverage never below the thresholds of `vitest.config.ts`, 90% at the end of the refactoring | Tests | `pnpm test:coverage` |
| The owner's external analysis at 0 issues and 0 security hotspots; Qualis's own gate passed on its own code | Before a change is done | The analyses |

- **No "later".** A change that would take a file or a function past its limit splits it in the same change.
- **The checks are not loosened to let a change through**: the limits, the lint rules, the coverage thresholds and
  the exclusions of the analyses change only with the owner's explicit approval, written under "Approved deviations"
  with what, who and when. The coverage thresholds only rise.
- **A test that fails after a refactoring keeps its assertions**: what is corrected is the code, or the test's
  imports and setup.
- **Behaviour stays the same unless the change is about it**: the CLI output, the exit codes, the report (it validates
  against the same schema) and the look of the UI.

## Readable code

- **Every block has braces**, also around a single statement.
- **Blank lines separate the blocks**: before and after an `if`, `for`, `while`, `switch`, `try`, a function or a
  class; before a `return`; after the imports and a run of declarations.
- **Short files and functions**: at most 512 lines a file (every line counts), 128 lines of code a function (blank
  lines and comments do not count), cognitive complexity 15. The limits are powers of two. A long function
  hands its parts to functions of their own; a chain of choices becomes a function with early returns or a lookup
  table, never a nested ternary.
- **Types are exact**: no `any`, no `as unknown as`, no `!` where a check can say why the value is there.
- **No suppression**: no `eslint-disable`, `oxlint-disable`, `@ts-ignore`, `@ts-expect-error`,
  `#pragma warning disable` or any other marker. The code is fixed; a rule is excluded only when the owner approves it
  (for example a confirmed false positive), under "Approved deviations".
- **One class or interface per file** (decided by the owner, 2026-12-27):
  - a `.ts` file holds one class or one interface, and is named after it in kebab-case (`RuleSet` in `rule-set.ts`);
  - functions are methods of classes (or of the objects that implement an interface); a static method where an
    instance would hold no state, judged case by case;
  - the type aliases an interface or a class uses go in its file; constants become `static readonly` fields of the
    class that uses them;
  - a `.tsx` file holds functions only: the component and its helpers; its props interface is a `.ts` file of its own;
  - a file of re-exports only (`index.ts`) is allowed.

  The rule applies to `packages/core`, `packages/cli` and `packages/ui`. It does not apply to the public API of
  `@qualis/plugin-api`, to the plugins already written (`plugins/*`), to `@qualis/schema` (the open format), to tests,
  configuration files, Next.js route files (`route.ts`, `proxy.ts`) and `.mjs` scripts. `test/code-rules.test.ts`
  checks it; the files that do not follow it yet are listed in `test/not-yet-one-per-file.ts`, a list that only
  shrinks.
- **No dead code**: a function, export, file or CSS rule that nothing uses is removed in the change that leaves it
  unused. An export used only in its own file is not exported.
- **English only** in identifiers, comments, messages of the CLI, commit messages and pull requests. English is also the
  source of what readers see in the web UI and the documentation: every other language is a translation of it.
- **No text for the reader in the code of the web UI and of the documentation**: it is in a dictionary
  (`packages/ui/dictionaries/`, `docs/dictionaries/`) and the code asks for it by key. A change of an English text changes
  its translations in the same change: dictionaries, `docs/content/<language>/` and `docs/rules/<language>/`. How to
  translate is in `CONTRIBUTING.md`.

## Layering

```text
schema  ◄──  plugin-api  ◄──  plugins/*
   ▲             ▲
   └──  core  ───┘   ◄──  cli
schema  ◄──  ui  ──►  i18n  ◄──  docs
```

- `schema` and `i18n` depend on nothing of Qualis; `plugin-api` only on `schema`. `i18n` (the list of the languages, the
  messages, the numbers and the dates) does not know React.
- A plugin imports only `@qualis/plugin-api` and `@qualis/schema`, never `core` or `cli` (they may be dev
  dependencies of its tests).
- `cli` depends on `core` and on the bundled plugins; `core` never imports `cli` or a plugin; nothing imports `ui`. The UI reads the files in `.qualis/` through `schema` only.
- No import cycle, not even between files of one package: shared types go into a `types.ts`.

## Security

Analysing a repository must not run it: the analysed project is untrusted unless the person running Qualis says
otherwise (`docs/content/security.md`).

- Code of the analysed project (its `tests.run` commands, plugins it names, builds, executable linter
  configurations) runs only when the project is trusted. Every new feature that would run such code goes through the
  same trust question (`packages/cli/src/trust.ts`).
- Trust is never read from the analysed project's own files: a repository cannot declare itself trusted.
- Text from the analysed project printed to the terminal goes through `safeText`; paths from it are checked to stay
  inside the project; patterns from its configuration never build an unbounded regular expression.

## The web UI

`packages/ui` (Next.js) is a read-only viewer of `.qualis/` folders.

- One component per file. Components are in `components/`, types and interfaces in `types/`, helper functions, hooks and
  classes in `lib/`: at the root for what everything shares, and in the folder of an area (`components/charts`) or of a
  page (`app/p/[project]/issues`) for what only that area or page uses. The same holds for `docs/components` and
  `docs/website`. In these folders (decided by the owner, 2026-12-30):

  ```text
  components/
    DocsPager.tsx          a component without files of its own: a single file
    DocsArticle/
      index.tsx            the component
      components/          the components only it uses
      types/  lib/         its types, its helper functions and hooks
  types/  lib/             what several components share
  ```

  1. **A folder only when it is needed**: a component without files of its own stays a single `.tsx`.
  2. **What is shared goes up** to the nearest common folder. A component never imports from inside another one, only
     the component itself (its `index.tsx`).
  3. **At most two levels of nesting**: a component that would be deeper becomes one of its area or page.

  An import names the folder (`@/components/charts/TrendChart`); in `docs/`, whose files Node.js also runs, it names the
  file (`../components/DocsArticle/index.tsx`).
- Components render; reading files and calling `/api/*` happen in `lib/`.
- Every style Tailwind can express is a Tailwind class; hand-written CSS only for what it cannot do; no `style={…}`.
- A change of look is checked in the browser at 390 and 1280 px before and after.
- `packages/ui/AGENTS.md` is written by `next dev`: read it before changing the UI.

## Tests

- Vitest, from the root: `packages/*/test/**` and `plugins/*/test/**`.
- A bug is fixed after a test that reproduces it; an area is covered before it is restructured.
- Every rule has its noncompliant and compliant examples, and the tests run them.

## Before a change is done

1. `pnpm typecheck`, `pnpm check` (lint and formatting), `pnpm test:coverage`, `pnpm test:dotnet` and `pnpm build`
   pass; the pipeline runs them too.
2. A change to the UI: looked at in the browser at 390 and 1280 px.
3. Qualis on its own code passes its gate; the owner's external analysis shows 0 issues and 0
   security hotspots.
4. The documentation (`README.md`, `docs/content/`) follows any change of behaviour, option or rule.

## Commands

```bash
pnpm build            # TypeScript, the C# grammar and the .NET helper
pnpm typecheck        # tsc -b
pnpm test             # build, then every test
pnpm test:coverage    # the same with coverage (coverage/lcov.info) and the thresholds
pnpm qualis analyze   # Qualis on this repository
pnpm ui:dev           # the web UI with the Next.js development server
pnpm docs:build       # the documentation site in docs/site
```

## Approved deviations

- **`packages/cli/src/bin.ts` is exempt from "one class or interface per file"**: only this file, the lines that start
  the program. Its top-level `await` cannot be in a class, and without it the exit code of a question whose input ends
  would change. Approved by Lorenzo, the owner, on 2026-12-30.
- **`typescript:deprecated-api` does not apply to `plugins/eslint/src/rules.ts`**: only this rule in only this file. It
  reads the metadata of ESLint's own rules from `builtinRules`, which ESLint marks as deprecated without naming a
  replacement. The exclusion is in `qualis.config.json`, for the analysis as one project, and in
  `plugins/eslint/qualis.config.json`, for the one as a solution. Approved by Lorenzo, the owner, on 2026-12-30.
- **Missing tests or coverage only warn in the gate of `qualis.config.json`**: a project without tests, or with tests
  but without their reports, does not fail it (`"onNoData": "warn"` on the two `coverage` conditions and on
  `testFailures`). Every other condition without data still fails it, and so do failed tests and a coverage below the
  thresholds. Asked for by Lorenzo, the owner, on 2027-01-01.
- **New code that cannot be determined only warns in the gate of `qualis.config.json`**: outside git, in a shallow
  clone or without the branch to compare with, the conditions on the new code (`issues`, `securityHotspots`,
  `duplicatedLinesDensity`) do not fail it (`"onNoData": "warn"`). When the new code is known they fail as before.
  Approved by Lorenzo, the owner, on 2027-01-01.
