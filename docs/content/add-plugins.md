---
title: Add plugins
description: The plugins that come with the qualis command, their options, and how to install and enable other plugins.
---
Plugins teach Qualis a language, or add rules to one. The CLI comes with six of them, installed and enabled by default: if your code is TypeScript, JavaScript, C# or Ruby, there is nothing to do.

## Bundled plugins

| Plugin | Kind | Analyzes |
|---|---|---|
| `@qualis/plugin-typescript` | language | TypeScript and JavaScript (`.ts .tsx .mts .cts .js .jsx .mjs .cjs`), with type information |
| `@qualis/plugin-csharp` | language | C# (`.cs`) and the markup of Razor pages (`.cshtml .razor`), with tree-sitter: no .NET needed |
| `@qualis/plugin-ruby` | language | Ruby (`.rb .rake .gemspec .ru`) and ERB templates (`.erb`), with tree-sitter: no Ruby needed. Its Ruby on Rails rules run where the project uses Rails |
| `@qualis/plugin-eslint` | rule pack | Adds the ESLint and typescript-eslint recommended rules to TypeScript and JavaScript, with others of theirs about mistakes and readability, and the rules of React about hooks |
| `@qualis/plugin-roslyn` | rule pack | Adds the Microsoft .NET code analysis rules (CA) to C#; needs the .NET SDK 10 |
| `@qualis/plugin-rubocop` | rule pack | Adds the RuboCop cops on errors, security, Ruby on Rails and performance to Ruby; needs [RuboCop](#the-tools-for-ruby) |
| `@qualis/plugin-brakeman` | rule pack | Adds the security checks of Brakeman to Ruby on Rails applications; **not enabled by default**, needs [Brakeman](#the-tools-for-ruby) |

A **language** plugin owns the files with its extensions and measures them; a **rule pack** adds the rules of an existing analyzer to the files of a language plugin. The rules of every plugin are in [Rules](rules/index.html). To write your own, follow [Write a plugin](plugins.html) and its tutorials.

## Add a plugin

**Step 1.** Install the plugin in the repository, if it is an npm package:

```bash
npm install --save-dev qualis-plugin-yaml   # example name of a plugin published on npm
```

A plugin can also be any program on disk, written in any language: then there is nothing to install with npm.

**Step 2.** List it in `qualis.config.json`. The `plugins` list **replaces** the default one, so also list the bundled plugins you still want:

```json title="qualis.config.json"
{
  "plugins": [
    "@qualis/plugin-typescript",
    "@qualis/plugin-eslint",
    "qualis-plugin-yaml",
    { "command": "python3", "args": ["tools/qualis_python.py"] }
  ]
}
```

Each entry is a package name, a package with options (`{ "module": "…", "options": { … } }`), or a command that starts a plugin running as a separate program (`{ "command": "…", "args": [ … ], "options": { … } }`). Package names resolve from the installation of the CLI, which holds the bundled plugins. Modules named by a path, commands, and packages installed only in the repository are code from the project: they load only when the project is trusted (`qualis analyze --trust`, `QUALIS_TRUST=1`, or a yes when Qualis asks on a terminal), and the project's `node_modules` is then searched first. See [Security model](security.html).

**Step 3.** Check the result:

```bash
qualis rules
```

It lists the rules of the configured plugins and whether each one is enabled. Then run `qualis analyze` as usual.

## Plugin options

| Plugin | Options |
|---|---|
| `@qualis/plugin-typescript` | `tsconfig`: path of the TypeScript configuration (default `tsconfig.json`). `typeCheck`: `false` disables the type-aware rules. |
| `@qualis/plugin-ruby` | `rails`: `true` or `false` turns the Ruby on Rails rules on or off for every file. By default they run when a `Gemfile`, `Gemfile.lock`, `gems.rb`, `gems.locked` or `*.gemspec` in the folder of the file, or in one above it, names `rails` or `railties`, and when the project has none of these files. |
| `@qualis/plugin-eslint` | `typeChecked`: run the type-aware typescript-eslint rules (default: when `tsconfig.json` exists in the project root). `dependencyCheck`: `false` turns off the check for missing dependencies (see below). |
| `@qualis/plugin-roslyn` | `solution` or `projects`: what to load (default: the `.slnx`/`.sln` in the root, otherwise every `.csproj`). `restore`: `false` skips the automatic `dotnet restore` of projects that were never restored (a restore stops after 10 minutes). `timeoutMinutes`: how long the whole analysis may take (default 30); the targets must be inside the analysed folder. |
| `@qualis/plugin-rubocop` | `timeoutMinutes`: how long RuboCop may take (default 10). |
| `@qualis/plugin-brakeman` | `confidence`: how sure Brakeman must be, `high`, `medium` (default) or `weak`. `timeoutMinutes`: how long it may take for each application (default 15). |

```json title="qualis.config.json"
{
  "plugins": [
    { "module": "@qualis/plugin-typescript", "options": { "tsconfig": "tsconfig.app.json" } },
    "@qualis/plugin-csharp"
  ]
}
```

## The tools for Ruby

The packs for Ruby run the tool installed on the machine, found in the folders of `PATH`:

```bash
gem install rubocop rubocop-rails rubocop-performance
gem install brakeman
```

- **RuboCop** 1.72 or later. Without it, or without one of its extensions, a warning says so and the other rules run. The cops about the style of the code are left out. Those that find the same problem as a rule of `@qualis/plugin-ruby` start disabled; enabling one replaces that rule.
- **Brakeman** follows the data of a request through the application, from the controller to the query or to the page. It is [free for non-commercial use](https://github.com/presidentbeef/brakeman) and is not part of Qualis: check that its license suits you, install it, and add the plugin to the list.

```json title="qualis.config.json"
{
  "plugins": [
    "@qualis/plugin-ruby",
    "@qualis/plugin-rubocop",
    { "module": "@qualis/plugin-brakeman", "options": { "confidence": "high" } }
  ]
}
```

Neither tool reads its configuration from the analysed project, because `.rubocop.yml` and `config/brakeman.yml` can name code to load: turn the rules on and off in `qualis.config.json`. The comments `# rubocop:disable` and the warnings accepted in `config/brakeman.ignore` count. To use the configuration of the project, run the tool yourself and [import its report](external-issues.html).

## Install the dependencies first

Type-aware rules need the types of the packages the code imports. Analyse a JavaScript or TypeScript project **after** installing its dependencies (`npm ci`, `pnpm install`): without them every imported value is typed `any`, and rules such as `ts-no-unsafe-call` or `ts-no-unsafe-member-access` would report clean code by the thousand.

The ESLint plugin checks this before the analysis. When imported packages or the types the code needs (`@types/node` for Node.js code, the `types` of `tsconfig.json`) are missing, it writes one warning that names them, and skips the type-aware rules that report values typed `any` (`ts-no-unsafe-*`, `ts-no-redundant-type-constituents`, `ts-restrict-template-expressions` and a few more). The other rules run as usual. Install the dependencies and analyse again to get those rules back. Aliases are not taken for packages: each file is looked at with the nearest `tsconfig.json` that contains it, with what it `extends` and `references`.

## Findings of other tools

To import the results of linters you already run (SARIF or ESLint JSON), you don't need a plugin: see [External issues](external-issues.html). To write a plugin of your own, see [Write a plugin](plugins.html).
