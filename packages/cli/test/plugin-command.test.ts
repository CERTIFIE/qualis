import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { findExecutable } from "@qualis/plugin-api";
import { PluginCommand } from "../src/commands/plugin-command.js";

const EXAMPLES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../docs/examples");
const PYTHON = findExecutable("python3") ?? findExecutable("python");

const run = async (args: string[]) => {
  const out: string[] = [];
  const code = await new PluginCommand([], (t) => void out.push(t)).run(args);

  return { code, text: out.join("") };
};

describe("qualis plugin check", () => {
  it("passes the example of the TypeScript tutorial, named by its path", async () => {
    const { code, text } = await run(["check", path.join(EXAMPLES, "properties-plugin/src/index.ts")]);

    expect(text).toContain("The plugin keeps the contract");
    expect(text).toContain("2 rules checked");
    expect(code).toBe(0);
  }, 60_000);

  it.skipIf(!PYTHON)(
    "passes the example of the process plugin tutorial, started by its command",
    async () => {
      const { code, text } = await run([
        "check",
        "--command",
        PYTHON ?? "python3",
        path.join(EXAMPLES, "csv-plugin/plugin.py"),
      ]);

      expect(text).toContain("2 rules checked");
      expect(code).toBe(0);
    },
    60_000,
  );

  it("lists the problems of a plugin that cannot be loaded", async () => {
    const { code, text } = await run(["check", "./no-such-plugin.mjs"]);

    expect(text).toContain("The plugin cannot be loaded");
    expect(text).toContain("1 problem ");
    expect(code).toBe(1);
  });

  it("takes a file written without ./ as the module, not as a package", async () => {
    const relative = path.relative(process.cwd(), path.join(EXAMPLES, "properties-plugin/src/index.ts"));

    expect(relative.startsWith(".")).toBe(false);
    expect((await run(["check", relative])).code).toBe(0);
  }, 60_000);

  it("shows the usage for --help, with success", async () => {
    expect(await run(["--help"])).toEqual({ code: 0, text: PluginCommand.USAGE });
    expect((await run(["check", "--help"])).code).toBe(0);
  });

  it("shows the usage for anything else", async () => {
    expect((await run([])).code).toBe(2);
    expect((await run(["check"])).code).toBe(2);
    expect((await run(["check", "--command"])).code).toBe(2);
    expect((await run(["check", "a", "b"])).code).toBe(2);
  });
});
