// Code style of the Qualis repository. The rules are described in CONTRIBUTING.md
// ("Code style"); `pnpm lint` checks them and `pnpm lint:fix` applies the fixable ones.
import stylistic from "@stylistic/eslint-plugin";
import globals from "globals";
import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";

import noLiteralText from "./tools/eslint/no-literal-text.mjs";
import oneComponentPerFile from "./tools/eslint/one-component-per-file.mjs";

export default defineConfig(
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "**/.next/**",
      "**/coverage/**",
      "**/*.d.ts",
      "**/test/fixtures/**",
      "docs/site/**",
      "plugins/csharp/grammar/**",
      "plugins/roslyn/bin/**",
      "**/dotnet/**",
    ],
  },
  {
    files: ["**/*.{ts,tsx,mts,cts,js,mjs,cjs}"],
    languageOptions: {
      parser: tseslint.parser,
      ecmaVersion: "latest",
      sourceType: "module",
      globals: { ...globals.node, ...globals.browser },
    },
    linterOptions: {
      reportUnusedDisableDirectives: "off",
    },
    plugins: {
      "@stylistic": stylistic,
      "@typescript-eslint": tseslint.plugin,
    },
    rules: {
      // Every if, else, for, while and do has braces, even around a single statement.
      curly: ["error", "all"],
      // The opening brace stays on the line of the statement, the body goes on its own lines.
      "@stylistic/brace-style": ["error", "1tbs", { allowSingleLine: false }],
      // Two spaces of indentation.
      "@stylistic/indent": ["error", 2],
      // Vertical space: a blank line around blocks, after declarations and before return.
      "@stylistic/padding-line-between-statements": [
        "error",
        { blankLine: "always", prev: "*", next: ["return", "throw"] },
        { blankLine: "always", prev: ["const", "let", "var"], next: "*" },
        { blankLine: "any", prev: ["const", "let", "var"], next: ["const", "let", "var"] },
        { blankLine: "always", prev: "*", next: ["if", "for", "while", "do", "switch", "try", "function", "class"] },
        { blankLine: "always", prev: ["if", "for", "while", "do", "switch", "try", "function", "class"], next: "*" },
        { blankLine: "always", prev: "directive", next: "*" },
        { blankLine: "always", prev: "import", next: "*" },
        { blankLine: "any", prev: "import", next: "import" },
      ],
      // No unused imports or variables (a leading underscore marks an intentionally unused one).
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrors: "none", ignoreRestSiblings: true }],
      // No file longer than 256 lines of code (blank lines and comments are not counted).
      "max-lines": ["error", { max: 256, skipBlankLines: true, skipComments: true }],
    },
  },
  {
    // Plain JavaScript is not type-checked: catch references to undefined names.
    files: ["**/*.{js,mjs,cjs}"],
    rules: {
      "no-undef": "error",
    },
  },
  {
    files: ["apps/ui/**/*.tsx"],
    plugins: { local: { rules: { ...oneComponentPerFile.rules, "no-literal-text": noLiteralText } } },
    rules: {
      // One React component per file.
      "local/one-component-per-file": "error",
      // No text in the code: every message the UI shows is a key of the language dictionaries.
      "local/no-literal-text": "error",
    },
  },
);
