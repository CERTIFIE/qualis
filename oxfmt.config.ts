import { defineConfig } from "oxfmt";

// The formatting of the code (CLAUDE.md, "Readable code"): `pnpm format` writes it, `pnpm check` checks it. Today's
// style (double quotes, semicolons, trailing commas) with lines of at most 120 characters.
export default defineConfig({
  printWidth: 120,
  ignorePatterns: [
    "**/dist/**",
    "**/.next/**",
    "coverage/**",
    "docs/site/**",
    "plugins/csharp/grammar/**",
    "plugins/ruby/grammar/**",
    "plugins/roslyn/dotnet/**",
    "packages/ui/next-env.d.ts",
    "pnpm-lock.yaml",
    // Analysed by the tests at exact lines and columns.
    "**/test/fixtures/**",
  ],
});
