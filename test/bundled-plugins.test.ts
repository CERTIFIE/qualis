import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { PluginCheck } from "../packages/core/src/index.js";

// The bundled plugins keep the contract they ask of every plugin: `qualis plugin check` passes on each of them.

const CLI_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../packages/cli");

describe("qualis plugin check on the bundled plugins", () => {
  it.each([
    "@qualis/plugin-typescript",
    "@qualis/plugin-csharp",
    "@qualis/plugin-ruby",
    "@qualis/plugin-eslint",
    "@qualis/plugin-rubocop",
    "@qualis/plugin-brakeman",
  ])(
    "%s keeps the contract",
    async (plugin) => {
      const report = await new PluginCheck(plugin, { baseDir: CLI_DIR, resolveFrom: [CLI_DIR] }).run();

      expect(report.findings.filter((f) => f.level === "error")).toEqual([]);
    },
    300_000,
  );
});
