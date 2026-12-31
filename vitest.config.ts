import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const fromRoot = (file: string) => fileURLToPath(new URL(file, import.meta.url));

export default defineConfig({
  resolve: {
    // The paths of packages/ui/tsconfig.json; "server-only" is what it is on the server: nothing.
    alias: [
      // The language of the page; without one around the component, English.
      { find: /^#i18n$/, replacement: fromRoot("packages/ui/test/kit/i18n.tsx") },
      { find: /^@\//, replacement: fromRoot("packages/ui/") },
      { find: /^@docs\//, replacement: fromRoot("docs/") },
      { find: /^server-only$/, replacement: fromRoot("packages/ui/node_modules/server-only/empty.js") },
    ],
  },
  test: {
    include: [
      "packages/*/test/**/*.test.{ts,tsx}",
      "plugins/*/test/**/*.test.ts",
      "docs/test/**/*.test.ts",
      "docs/examples/*/test/**/*.test.ts",
      "test/**/*.test.ts",
    ],
    testTimeout: 60_000,
    coverage: {
      provider: "v8",
      // lcov for Qualis itself, text for the terminal.
      reporter: ["text-summary", "lcov"],
      reportsDirectory: "coverage",
      include: [
        "packages/*/src/**",
        "plugins/*/src/**",
        "packages/ui/{app,bin,components,lib,types}/**",
        "packages/ui/proxy.ts",
        "scripts/**",
        "packages/schema/scripts/*.ts",
        "docs/build/**",
        "docs/examples/*/src/**",
        "docs/lib/**",
        "docs/types/**",
        "docs/components/**",
        "docs/website/**",
      ],
      // They only rise (CLAUDE.md).
      thresholds: { lines: 90, functions: 90, branches: 90, statements: 90 },
    },
  },
});
