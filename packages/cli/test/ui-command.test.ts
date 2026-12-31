import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { UiCommand } from "../src/commands/ui-command.js";
import { tempDir } from "./cli-test-kit.js";

const PACKAGE = "@someone/qualis-ui";

/** A folder with a web UI package installed, whose program is `script`; returns the file it is looked up from. */
const installed = (manifest: object, script = ""): { from: string; dir: string } => {
  const dir = tempDir();
  const folder = path.join(dir, "node_modules", PACKAGE);

  mkdirSync(folder, { recursive: true });
  writeFileSync(path.join(folder, "package.json"), JSON.stringify({ name: PACKAGE, ...manifest }));
  writeFileSync(path.join(folder, "bin.cjs"), script);

  return { from: pathToFileURL(path.join(dir, "cli.js")).href, dir };
};

const bin = { bin: { "qualis-ui": "bin.cjs" } };

/** Runs the command and returns its exit code with what it wrote to stderr. */
const run = async (command: UiCommand, args: string[] = []) => {
  const write = vi.spyOn(process.stderr, "write").mockReturnValue(true);
  const code = await command.run(args);

  return { code, err: write.mock.calls.map(([text]) => String(text)).join("") };
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("qualis ui", () => {
  it("starts the installed web UI with the arguments and returns its exit code", async () => {
    const script = `require("fs").writeFileSync(__dirname + "/args.json", JSON.stringify(process.argv.slice(2)));process.exit(3)`;
    const { from, dir } = installed(bin, script);

    expect(await run(new UiCommand(PACKAGE, from), ["--port", "4000"])).toEqual({ code: 3, err: "" });
    const args = readFileSync(path.join(dir, "node_modules", PACKAGE, "args.json"), "utf8");

    expect(JSON.parse(args)).toEqual(["start", "--port", "4000"]);
  });

  it("fails when a signal ends the web UI", async () => {
    const { from } = installed(bin, `process.kill(process.pid, "SIGKILL")`);

    expect((await run(new UiCommand(PACKAGE, from))).code).toBe(2);
  });

  it("says how to install the published package", async () => {
    const from = pathToFileURL(path.join(tempDir(), "cli.js")).href;
    const { code, err } = await run(new UiCommand(PACKAGE, from));

    expect(code).toBe(2);
    expect(err).toContain(`npm install --global ${PACKAGE}`);
    expect(err).toContain(`npx ${PACKAGE} start`);
  });

  it("does not start a package without the qualis-ui program", async () => {
    const { from } = installed({});

    expect((await run(new UiCommand(PACKAGE, from))).code).toBe(2);
  });
});
