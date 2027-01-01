# Contributing to Qualis

Qualis is free and open source software under the [Apache License 2.0](LICENSE). Everyone is welcome to use it, fork it, help maintain it and extend it with new plugins. This guide explains how to contribute to the project and how to write a plugin.

## Ways to contribute

- **Report a bug or propose a feature**: open an [issue](https://github.com/CERTIFIE/qualis/issues). For a bug, include the Qualis version, the command you ran, what you expected and what happened, and if possible a small file that reproduces it. A false positive or a missed issue is a bug too: include the rule id and the code.
- **Improve the documentation**: the pages are in `docs/content/` (Markdown) and the rule pages are generated from the rule metadata of the plugins.
- **Fix a bug or add a rule** to one of the bundled plugins.
- **Write a plugin** for a new language or a new set of rules, either in this repository or in your own (see [Writing a plugin](#writing-a-plugin)).
- **Review pull requests** and help other users in the issues.

## License of contributions

By opening a pull request you agree that your contribution is licensed under the Apache License 2.0, as section 5 of the license states, and that you have the right to submit it. Do not copy code, rule texts or examples from sources whose license does not allow it. When a contribution includes a third-party component, keep its license and add it to the list in [NOTICE](NOTICE).

New source files do not need a license header: the repository's LICENSE and NOTICE cover them.

## Development setup

Requirements: Node.js 20.19 or later (22.18 or later to build the documentation, whose build is TypeScript run by Node), pnpm 10 and git. The .NET SDK 10 is optional and needed only for the Roslyn rule pack.

```bash
git clone https://github.com/CERTIFIE/qualis.git   # or your fork
cd qualis
pnpm install
pnpm build          # compile every package (tsc -b)
pnpm test           # build, then run all the tests with vitest
pnpm qualis analyze path/to/project   # run the local qualis command
```

`pnpm test:watch` reruns the tests on every change, and `pnpm vitest run plugins/csharp` runs the tests of one package (after `pnpm build`).

Other scripts:

```bash
pnpm typecheck      # type-check every package, its tests and the scripts
pnpm check          # lint (Oxlint) and formatting (Oxfmt); pnpm lint:fix and pnpm format correct what they can
pnpm test:coverage  # the tests with coverage (coverage/lcov.info) and its thresholds, and the reports of each project
pnpm test:dotnet    # the tests of the Roslyn helper (needs the .NET SDK)
pnpm qualis analyze # Qualis on this repository, with its own quality gate
pnpm docs:build     # build, then the documentation: the site in docs/site, the data of the UI in docs/site/data
pnpm docs:serve     # serve docs/site on http://localhost:4321 (PORT changes the port)
pnpm ui [folder]    # web UI on http://localhost:3000 on the projects of the folders (default: the checkout)
pnpm ui:dev         # the same with the Next.js development server
pnpm ui:build       # production build of the web UI
```

After cloning, `pnpm install` also installs the Git hooks of `lefthook.yml` (format, lint and typecheck before each commit).

To use your checkout as the `qualis` command in any folder, run `npm install --global ./packages/cli`: npm links it to the checkout, so after `pnpm build` the command runs your latest code.

### The quality gate of this repository

The gate of `qualis.config.json` only warns when a project has no tests, when the reports of its tests and of their coverage are missing, or when the new code cannot be determined, for example outside git (`"onNoData": "warn"` on those conditions). Any other condition without data fails it. The reports are not in git: in a fresh checkout, write them first, or the tests and the coverage are not checked:

```bash
pnpm test:coverage  # coverage/lcov.info and reports/junit.xml, then the part of each project in its own folder
pnpm test:dotnet    # the coverage of the Roslyn helper (needs the .NET SDK)
```

Then analyse the repository in one of the two ways:

```bash
pnpm qualis analyze --trust                # one project, as qualis.config.json says
pnpm qualis analyze --trust --as solution  # one report and one gate for each package, plugin and the documentation
```

`--trust` lets Qualis read `oxlint.config.ts`, which is code, and build the .NET helper for the Roslyn rules: without it, or a yes to its question, the 126 rules that Oxlint also has and the Roslyn rules do not run on the whole repository, and two warnings say so.

In a solution every project reads the reports inside its own folder: `scripts/split-reports.mjs`, the last step of `pnpm test:coverage`, puts them there. The tests in `test/` and the code in `scripts/` belong to no project, so only the first way counts them. The conditions on new code compare with `origin/main`, or are left out when the checkout is on the reference branch.

### Repository layout

```text
packages/schema        JSON Schemas and TypeScript types (report, config, plugin protocol)
packages/plugin-api    Plugin contract, stdio protocol, helpers (Halstead, suppressions, line index)
packages/core          Engine: plugin host, git new code, duplication, coverage, tests, metrics, gate, SARIF
packages/cli           `qualis` command
packages/i18n          Languages of the UI and the documentation: the list, messages, plurals, numbers, dates
packages/ui            Web UI (Next.js), the `qualis-ui` package; Docker image in packages/ui/Dockerfile
plugins/typescript     TypeScript/JavaScript plugin
plugins/csharp         C# plugin (tree-sitter)
plugins/ruby           Ruby, ERB and Ruby on Rails plugin (tree-sitter)
plugins/eslint         ESLint + typescript-eslint rule pack
plugins/roslyn         Roslyn rule pack (C# helper and its tests in dotnet/, npm wrapper in src/)
plugins/rubocop        RuboCop rule pack: runs the installed RuboCop; scripts/read-cops.rb updates cops.json
plugins/brakeman       Brakeman rule pack: runs the installed Brakeman, which is not part of Qualis
docs                   Documentation site: pages in docs/content/, generator in docs/build/
```

The documentation site is generated from `docs/content/*.md`, the rule metadata of the plugins and the published schemas. The rule pages, with their sources and examples, are generated: change the rule definition, not the page.

### Translations

The web UI and the documentation are in the languages of [`packages/i18n/src/languages.ts`](packages/i18n/src/languages.ts). English is the source; `<language>` is the code in that list.

| Texts | English | Translation |
|---|---|---|
| Web UI | `packages/ui/dictionaries/en/*.json` | `packages/ui/dictionaries/<language>/` |
| Menus and generated pages of the documentation | `docs/dictionaries/en/*.json` | `docs/dictionaries/<language>/` |
| Guides | `docs/content/*.md` | `docs/content/<language>/`, with the same file names |
| Rules | the definitions in `plugins/` | `docs/rules/<language>/<plugin>.json`, by rule id |

- **Correct a translation**: edit its file. Keep the parameters (`{count}`), the tags (`<b>`), the code and the links of the English text; the tests compare them.
- **Change an English text**: change its translations too. A guide and a rule carry in `source` the fingerprint of the English text they were translated from: when it no longer matches, a guide says that it may be out of date and a rule is shown in English, and `pnpm docs:build` lists both.
- **Add a language**: one line in `languages.ts`, with its direction (`rtl` for a language written from right to left), and its dictionaries. Guides and rules without a translation are shown in English, so they can follow one at a time.
- The titles and descriptions of the Roslyn rules are Microsoft's own translations where they exist; take them from the resources of `Microsoft.CodeAnalysis.NetAnalyzers` when that package is updated.

## Pull requests

1. Fork the repository and create a branch from `main`.
2. Keep each pull request focused on one change, and explain in its description what it changes and why.
3. Add or update tests. Every rule's noncompliant example must raise the rule and its compliant example must not; the tests run the examples shown in the documentation.
4. Update the documentation (`README.md`, `docs/content/`) when behaviour, options or rules change.
5. Run `pnpm typecheck`, `pnpm check` and `pnpm test:coverage` before pushing (and `pnpm test:dotnet` when you change the Roslyn helper). The [pipeline](.github/workflows/pipeline.yml) runs the same checks on every pull request, then Qualis on its own code: a failed quality gate fails the build. On a pull request from a fork that analysis runs without `--trust`, so it is partial, and a warning in the log says so: run the complete one on the branch before merging it.

A maintainer reviews the pull request, may ask for changes, and merges it when it is ready. Be patient and kind: reviews are done by volunteers.

### Style

The rules every change follows are in [CLAUDE.md](CLAUDE.md), written for people and coding assistants alike. In short:

- TypeScript in strict mode, ES modules, no `any` and no unsafe cast.
- At most 512 lines a file, 128 lines of code a function and a cognitive complexity of 15; braces on every block, no nested ternary.
- In `packages/core`, `packages/cli` and `packages/ui`, one class or interface per `.ts` file, named after it, with functions as methods; one component per `.tsx` file.
- In `packages/ui`, `docs/components` and `docs/website`, a component with files of its own is a folder (`index.tsx`, with its `components/`, `types/` and `lib/`), a component without is a single file; what several components share is in the nearest common folder, and nesting stops at two levels.
- `core` never imports the CLI or a plugin, a plugin imports only `@qualis/plugin-api` and `@qualis/schema`, and nothing imports the UI.
- In the UI, Tailwind classes instead of hand-written CSS and of `style` attributes.
- A bug is fixed after a test that reproduces it. The coverage thresholds of `vitest.config.ts` only rise.
- A finding of the linter or of Qualis is corrected in the code, not suppressed.
- Prefer small functions and clear names to comments; comment the *why*, not the *what*.
- Messages, documentation and code are written in English; the web UI and the documentation are translated from it.

## Writing a plugin

A plugin teaches Qualis a language or adds rules to one. The core does everything else (duplication, coverage, tests, new code, ratings, quality gate, report), so a plugin stays small. The full contract is in [Write a plugin](https://certifie.github.io/qualis/plugins.html); the tutorials build a complete plugin [in TypeScript](https://certifie.github.io/qualis/plugin-tutorial.html) and [in any language](https://certifie.github.io/qualis/process-plugin-tutorial.html), and their code is in `docs/examples/`, tested with the rest of the repository. This section is a short path through it; `qualis plugin check` checks a plugin against the contract.

### Choose the kind and the transport

| | Language plugin | Rule pack |
|---|---|---|
| Owns files | yes, by extension | no, it receives the files of a language plugin |
| Returns | issues and measures | issues only |
| Examples | `plugins/typescript`, `plugins/csharp` | `plugins/eslint`, `plugins/roslyn` |

A plugin can run **in process**, as an npm package written in JavaScript or TypeScript, or **out of process**, as any executable that speaks JSON-RPC 2.0 over stdin/stdout, so it can be written in any language. [`plugins/roslyn/dotnet`](plugins/roslyn/dotnet) is a complete out-of-process plugin written in C#, and [Write a plugin](docs/content/plugins.md) shows the protocol.

### A minimal in-process plugin

Outside this repository, add the plugin API to your package. It is published on npmjs as `@certifie/qualis-plugin-api`; install it under its source name, so that the imports below work unchanged:

```bash
npm install @qualis/plugin-api@npm:@certifie/qualis-plugin-api
```

```ts
import { definePlugin, defineRule, LineIndex, PLUGIN_API_VERSION } from "@qualis/plugin-api";

const noTabs = defineRule({
  id: "yaml:no-tabs",
  name: "Tabs should not be used for indentation",
  languages: ["yaml"],
  type: "bug",
  severity: "major",
  tags: ["syntax"],
  enabledByDefault: true,
  effortMinutes: 1,
  description: "Reports lines indented with tab characters.",
  rationale: "The YAML specification forbids tabs in indentation, so parsers reject the file.",
  noncompliantExample: "a:\n\tb: 1",
  compliantExample: "a:\n  b: 1",
  references: [{ publisher: "YAML", id: "YAML 1.2.2", title: "Indentation Spaces", url: "https://yaml.org/spec/1.2.2/#61-indentation-spaces" }],
});

export default definePlugin({
  apiVersion: PLUGIN_API_VERSION,
  id: "yaml",
  name: "YAML",
  version: "0.1.0",
  languages: [{ id: "yaml", name: "YAML", extensions: [".yml", ".yaml"] }],
  rules: [noTabs],
  analyzeFile({ content, rules }) {
    const lines = new LineIndex(content);
    return {
      issues: [], // report only the rules listed in `rules`
      measures: { lines: lines.lineCount, ncloc: 0, commentLines: 0, functions: 0, classes: 0, statements: 0, complexity: 0, cognitiveComplexity: 0 },
    };
  },
});
```

The rule definition above follows the schema; check the exact fields in [`packages/schema`](packages/schema) and copy a rule of an existing plugin when in doubt. Enable the plugin in `qualis.config.json`:

```json
{ "plugins": ["@qualis/plugin-typescript", "qualis-plugin-yaml"] }
```

or, for an out-of-process plugin, `{ "command": "python3", "args": ["tools/my_plugin.py"] }`.

### Rules need sources

Every rule must have at least one reference to a published authority (the language or platform vendor, a standard such as CWE, ISO, NIST or IETF, or OWASP). Explain the problem in your own words in `rationale`, link the exact section in `references`, and give a noncompliant and a compliant example that the tests check. This keeps the catalog trustworthy.

### Where to publish it

- **In your own repository**: you own it and choose its license; Qualis loads any npm package or executable. Name it, for example, `qualis-plugin-<language>`, say that it is a plugin for Qualis, and open an issue so that we can list it in the documentation.
- **In this repository**: add it under `plugins/<name>` with its own `package.json` (`"license": "Apache-2.0"`), `tsconfig.json` and `test/`, add it to the references of the root `tsconfig.json`, and propose it in a pull request. Plugins bundled by default are listed in `packages/core/src/config/config-defaults.ts`, and the documentation site reads their rules through `docs/package.json`. Open an issue first to discuss a new bundled plugin.

## Releases

The [pipeline](.github/workflows/pipeline.yml) runs the tests on every pull request and push, with a dry run of the packages, the documentation and the image. It publishes only when a release tag is pushed:

| Tag | Release | npm tag / image tag | Documentation |
|---|---|---|---|
| `vX.Y.Z` (on a commit of `main`) | `vX.Y.Z`, latest | `latest` | https://certifie.github.io/qualis/ |
| `vX.Y.Z-beta.N` (any suffix after `-`, e.g. `-rc.1`; any branch) | `vX.Y.Z-beta.N`, prerelease | `beta` | https://certifie.github.io/qualis/beta/ |

The tag is the version: the pipeline writes it into every `package.json` before building, so they do not need to be changed by hand (keeping them on the next version is still a good habit). To release:

```bash
git checkout main && git pull
git tag v0.2.0
git push origin v0.2.0
```

The pipeline creates the GitHub Release itself: push only the tag, and do not create the release from the GitHub page (a tag whose release already exists publishes nothing). Pushes to branches never publish, and the documentation site is deployed only with a release, so it always matches a published version.

A release contains the `qualis` command with its dependencies (`qualis-X.Y.Z.tar.gz` / `.zip`), the npm tarballs, the documentation site and `SHA256SUMS.txt`. The npm packages are published on npmjs and on GitHub Packages as `@certifie/qualis`, `@certifie/qualis-core`, ... (GitHub Packages requires the owner's scope; the dependencies between them are npm aliases of `@qualis/*`), the CLI also as `qualis` on npmjs (the `npmjs` job needs the `NPM_TOKEN` secret, a granular token of the npm user `certifie`, or trusted publishing with the `NPMJS_TRUSTED_PUBLISHING` variable set to `true`; without either it is skipped), and the web UI as the `ghcr.io/certifie/qualis-ui` image. When a tag's release already exists (a re-run), nothing is published again. `node scripts/release/version.mjs --tag vX.Y.Z` and `node scripts/release/pack.mjs` reproduce the version and the packages locally (output in `release/`).

## Forks

You are free to fork Qualis and to give your fork any name. A redistributed fork must keep the [LICENSE](LICENSE) and the [NOTICE](NOTICE), with the credit to Qualis and the link to this project, and must state in the files it changed that they were changed. If your fork fixes something, a pull request back here helps everyone.

## Security

Do not report vulnerabilities in public issues. Use GitHub's [private vulnerability reporting](https://github.com/CERTIFIE/qualis/security/advisories/new) instead.
