import { rules as pluginRules } from "eslint-plugin-sonarjs";
import { defineConfig } from "oxlint";

// The lint of the whole repository (CLAUDE.md, "Settled rules"): Oxlint's own rules, type-aware, with the
// rules of eslint-plugin-sonarjs and the blank lines between blocks from @stylistic, both loaded as JS plugins.

type Rules = Record<string, unknown>;

/**
 * The rules for JavaScript and TypeScript that eslint-plugin-sonarjs recommends, without those that need the TypeScript
 * type checker inside the plugin (a JS plugin of Oxlint gets no type information): the type-aware rules of Oxlint below
 * cover the most important of them.
 */
const recommendedRules: Rules = Object.fromEntries(
  Object.entries(pluginRules)
    .filter(([, rule]) => rule.meta?.docs?.recommended === true && rule.meta.docs.requiresTypeChecking !== true)
    .map(([id]) => [`sonarjs/${id}`, "error"]),
);

/** The size and shape limits: errors in refactored code, warnings in NOT_YET_REFACTORED until its turn comes. */
const STRUCTURE: Rules = {
  "eslint/max-lines": ["error", { max: 512, skipBlankLines: false, skipComments: false }],
  "eslint/max-lines-per-function": ["error", { max: 128, skipBlankLines: true, skipComments: true }],
  "sonarjs/cognitive-complexity": ["error", 15],
  "sonarjs/no-nested-conditional": "error",
  "eslint/curly": ["error", "all"],
  "@stylistic/padding-line-between-statements": [
    "error",
    { blankLine: "always", prev: "import", next: "*" },
    { blankLine: "any", prev: "import", next: "import" },
    {
      blankLine: "always",
      prev: "*",
      next: ["if", "for", "while", "do", "switch", "try", "function", "class", "return"],
    },
    { blankLine: "always", prev: ["if", "for", "while", "do", "switch", "try", "function", "class"], next: "*" },
    { blankLine: "always", prev: ["const", "let", "var"], next: "*" },
    { blankLine: "any", prev: ["const", "let", "var"], next: ["const", "let", "var"] },
    { blankLine: "always", prev: "multiline-expression", next: "*" },
    { blankLine: "always", prev: "*", next: "multiline-expression" },
  ],
  "react/no-multi-comp": "error",
  "react/forbid-dom-props": ["error", { forbid: ["style"] }],
};

/** Exact types (CLAUDE.md, "Readable code"). */
const TYPE_SAFETY: Rules = {
  "typescript/no-explicit-any": "error",
  "typescript/no-unsafe-argument": "error",
  "typescript/no-unsafe-assignment": "error",
  "typescript/no-unsafe-call": "error",
  "typescript/no-unsafe-member-access": "error",
  "typescript/no-unsafe-return": "error",
  "typescript/no-unnecessary-type-assertion": "error",
};

/**
 * Bugs and security issues: errors everywhere from the start, never warnings. Oxlint's correctness
 * category (enabled below) adds its own bug rules.
 */
const BUGS_AND_SECURITY: Rules = {
  "import/no-cycle": "error",
  "typescript/no-floating-promises": "error",
  "typescript/no-misused-promises": "error",
  "typescript/require-await": "error",
  "typescript/no-base-to-string": "error",
  "eslint/no-control-regex": "error",
  "eslint/no-irregular-whitespace": "error",
  "eslint/no-fallthrough": "error",
  "eslint/no-useless-assignment": "error",
  "sonarjs/no-os-command-from-path": "error",
  "sonarjs/os-command": "error",
  "sonarjs/super-linear-regex": "error",
  "sonarjs/publicly-writable-directories": "error",
  "sonarjs/no-hardcoded-ip": "error",
  "sonarjs/no-hardcoded-passwords": "error",
  "sonarjs/no-hardcoded-secrets": "error",
  "sonarjs/pseudo-random": "error",
  "sonarjs/hashing": "error",
};

const isList = (value: unknown): value is readonly unknown[] => Array.isArray(value);

const asWarnings = (rules: Rules): Rules =>
  Object.fromEntries(
    Object.entries(rules).map(([id, value]) => [id, isList(value) ? ["warn", ...value.slice(1)] : "warn"]),
  );

/**
 * The areas whose turn in the refactoring has not come yet: there the structural rules are
 * warnings. The list only shrinks, and it is empty at the end of the refactoring.
 */
const NOT_YET_REFACTORED: string[] = [];

// The layering (CLAUDE.md, "Layering").
const noImport = (...packages: string[]) => ({
  group: packages,
  message: 'This import breaks the layering of the packages (CLAUDE.md, "Layering").',
});

export default defineConfig({
  plugins: ["typescript", "unicorn", "import", "promise", "node", "vitest", "react", "jsx-a11y"],
  jsPlugins: ["eslint-plugin-sonarjs", "@stylistic/eslint-plugin"],
  options: { typeAware: true },
  categories: { correctness: "error" },
  rules: { ...recommendedRules, ...STRUCTURE, ...TYPE_SAFETY, ...BUGS_AND_SECURITY },
  overrides: [
    { files: NOT_YET_REFACTORED, rules: asWarnings({ ...recommendedRules, ...STRUCTURE, ...TYPE_SAFETY }) },
    // Bugs and security issues are errors everywhere, also where the ratchet makes the rest warnings.
    { files: NOT_YET_REFACTORED, rules: BUGS_AND_SECURITY },
    {
      files: ["packages/{schema,i18n}/src/**"],
      rules: { "eslint/no-restricted-imports": ["error", { patterns: [noImport("@qualis/*")] }] },
    },
    {
      files: ["packages/plugin-api/src/**"],
      rules: {
        "eslint/no-restricted-imports": [
          "error",
          { patterns: [noImport("@qualis/core", "@qualis/cli", "@qualis/plugin-*", "@qualis/ui")] },
        ],
      },
    },
    {
      files: ["plugins/*/src/**"],
      rules: {
        "eslint/no-restricted-imports": [
          "error",
          { patterns: [noImport("@qualis/core", "@qualis/cli", "@qualis/ui")] },
        ],
      },
    },
    {
      files: ["packages/core/src/**"],
      rules: {
        "eslint/no-restricted-imports": [
          "error",
          {
            patterns: [
              noImport(
                "@qualis/cli",
                "@qualis/ui",
                "@qualis/plugin-brakeman",
                "@qualis/plugin-csharp",
                "@qualis/plugin-eslint",
                "@qualis/plugin-roslyn",
                "@qualis/plugin-rubocop",
                "@qualis/plugin-ruby",
                "@qualis/plugin-typescript",
              ),
            ],
          },
        ],
      },
    },
    {
      files: ["packages/ui/{app,components,lib,types}/**", "packages/ui/proxy.ts"],
      rules: {
        "eslint/no-restricted-imports": [
          "error",
          { patterns: [noImport("@qualis/core", "@qualis/cli", "@qualis/plugin-*")] },
        ],
      },
    },
  ],
  ignorePatterns: [
    "**/dist/**",
    "**/node_modules/**",
    "**/.next/**",
    "coverage/**",
    "docs/site/**",
    "plugins/csharp/grammar/**",
    "plugins/ruby/grammar/**",
    "plugins/roslyn/dotnet/**",
    "packages/ui/next-env.d.ts",
    "**/test/fixtures/**",
  ],
});
