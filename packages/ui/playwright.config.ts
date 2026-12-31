import { mkdtempSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { defineConfig } from "@playwright/test";

// The smoke test: the built UI (`pnpm build && pnpm --filter @qualis/ui build`) on the demo projects, in a browser.
// `pnpm --filter @qualis/ui test:smoke`. QUALIS_SMOKE_BROWSER picks the browser (default: the Chrome installed here).

const PORT = Number(process.env.QUALIS_SMOKE_PORT ?? 4318);

// The workers read this file too: the folder is chosen once, by the first process.
process.env.QUALIS_SMOKE_ROOT ??= realpathSync(mkdtempSync(path.join(tmpdir(), "qualis-smoke-")));

export default defineConfig({
  testDir: "test/smoke",
  testMatch: "*.smoke.ts",
  globalTeardown: "./test/smoke/teardown.ts",
  outputDir: "../../node_modules/.cache/playwright",
  reporter: "list",
  forbidOnly: true,
  use: { baseURL: `http://127.0.0.1:${PORT}`, channel: process.env.QUALIS_SMOKE_BROWSER ?? "chrome", trace: "off" },
  webServer: {
    command: `node test/smoke/serve.ts ${PORT}`,
    url: `http://127.0.0.1:${PORT}/api/health`,
    // A server that is already there shows other projects: the test fails instead of using it.
    reuseExistingServer: false,
  },
});
