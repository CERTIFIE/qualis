---
title: Tutorial: a plugin in TypeScript
description: Write, test, check and publish a Qualis language plugin in TypeScript, from an empty folder, with the complete code of a working plugin.
---
This tutorial writes a language plugin for Java `.properties` files, with two rules: a key defined twice, and a value that ends with spaces. At the end you have a working plugin, its tests, and a package to publish. Every file shown on this page is the code the Qualis test suite runs, so it works as written.

You need Node.js 22.18 or later, which runs the TypeScript source directly as this tutorial does, and npm. The published package of step 6 is JavaScript and runs on Node.js 20.19, like Qualis. The [Language plugin guide](language-plugins.html) is the complete contract; this page shows the parts a first plugin needs.

## 1. Create the package

```bash
mkdir qualis-plugin-properties && cd qualis-plugin-properties
npm init -y
npm install @qualis/plugin-api@npm:{{npm-scope}}/qualis-plugin-api
npm install --save-dev vitest
```

The API is installed under its source name, `@qualis/plugin-api`, so that the imports below work unchanged. It is a dependency, not a development dependency: the plugin uses it when it runs. It gives the types of the contract and a few helpers: `definePlugin`, `LineIndex` (line and column positions), `Suppressions` (the `qualis-ignore-*` comments).

{{include:examples/properties-plugin/package.json}}

Edit the `package.json` that `npm init` wrote until it looks like this one: `"type": "module"`, `exports` instead of `main`. `exports` points at the TypeScript source, which Node.js runs as it is. To publish, see [step 6](#6-publish-it).

## 2. Describe the plugin and its rules

A plugin is its **manifest** (id, name, version, the languages it owns and its rules) plus the functions the host calls. The manifest is the object passed to `definePlugin`, at the end of the file below.

Each rule declares what it reports and why. Three fields matter most:

- `references`: at least one official source of the problem. Here, the documentation of `java.util.Properties.load`, which says how the file is read. The schema refuses a rule without one ([Rules need sources](plugins.html#rules-need-sources)).
- `rationale`: the problem in your own words, not copied from the source.
- `noncompliantExample` and `compliantExample`: a snippet that raises the rule and one that does not. The tests of step 4 and `qualis plugin check` run them.

Rule ids start with the plugin id (`properties:duplicate-key`); the type (`bug`, `vulnerability`, `security-hotspot`, `code-smell`) decides which rating an issue lowers ([Ratings](ratings.html)).

## 3. Analyse a file

The host calls `analyzeFile` once per file with the file, its content and the enabled rules. It returns a **file analysis**:

- `issues`: one per problem, with the rule id, a message and a range. Positions are 1-based lines and 1-based columns counted in UTF-16 code units; the end column is exclusive ([Positions](language-plugins.html#positions)). Report only the rules the request lists.
- `measures`: lines, lines of code, comment lines, functions, classes, statements and the two complexities, as defined in [Metrics](metrics.html). A comment line counts only when it has a letter or a digit, so `# ----` does not. A `.properties` file has no functions, so most are 0 ([Languages without code](language-plugins.html#languages-without-code)).
- `codeLines`: the lines with code, so that Qualis can measure [new code](new-code.html) line by line.
- `executableLines`: `[]`, because nothing in the file is executed; without it, a project with coverage reports would count its lines as not covered.

Suppression comments come for free: `Suppressions.parse` reads the `qualis-ignore-line`, `qualis-ignore-next-line` and `qualis-ignore-file` directives of the comments you give it (each with its lines and its text, the `#` included), and `isSuppressed` says whether an issue is silenced.

The plugin is one file. To split it, import the other files with their `.ts` extension (`import { RULES } from "./rules.ts"`): Node.js runs them as they are, and the `tsconfig.json` of step 6 rewrites the imports to `.js`.

{{include:examples/properties-plugin/src/index.ts}}

## 4. Test it

Test each rule on its own examples and on the cases that are easy to get wrong: positions, continued lines, suppressions. `analyzeProperties` is a plain function, so the tests call it directly.

{{include:examples/properties-plugin/test/plugin.test.ts}}

```bash
npx vitest run
```

## 5. Try it on a project

In the project to analyse, name the plugin by its path in `qualis.config.json`. A path starts with `./` or `../` (from the project root) or is absolute; a name without them is a package name:

```json title="qualis.config.json"
{
  "plugins": [{ "module": "../qualis-plugin-properties/src/index.ts" }]
}
```

```bash
qualis rules            # the two rules of the plugin are listed
qualis analyze --trust  # a plugin named by path is code of the project: Qualis asks before it runs it
```

Then let Qualis check the plugin against the contract: it runs the examples of every rule and checks every result. `plugin check` takes a path or a package name and runs the plugin without asking, because you name your own code.

```bash
qualis plugin check ../qualis-plugin-properties/src/index.ts
```

## 6. Publish it

An npm package ships JavaScript: compile the source with `tsc` and point `exports` at the result.

```json title="tsconfig.json"
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "outDir": "dist",
    "declaration": true,
    "strict": true,
    "rewriteRelativeImportExtensions": true
  },
  "include": ["src"]
}
```

In `package.json`, set `"exports": "./dist/index.js"`, add `"files": ["dist"]` and a `"build": "tsc"` script, then `npm publish`. Users install the package and name it in `plugins` by its package name ([Add plugins](add-plugins.html)); a plugin installed next to the CLI needs no trust.

Next: the same steps for a plugin written in another language, in [Tutorial: a plugin in any language](process-plugin-tutorial.html).
