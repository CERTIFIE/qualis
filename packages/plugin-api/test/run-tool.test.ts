import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { runTool, type ToolOptions } from "../src/run-tool.js";

const BIN = realpathSync(mkdtempSync(path.join(tmpdir(), "qualis-tool-")));

const OPTIONS: ToolOptions = { cwd: BIN, timeoutMinutes: 1, install: "gem install it" };

/** Puts a program of Node.js in a folder of PATH. */
function install(name: string, code: string): void {
  writeFileSync(path.join(BIN, name), `#!${process.execPath}\n${code}\n`, { mode: 0o755 });
}

beforeAll(() => {
  vi.stubEnv("PATH", BIN);
});

afterAll(() => {
  vi.unstubAllEnvs();
  rmSync(BIN, { recursive: true, force: true });
});

describe.skipIf(process.platform === "win32")("running a tool of the machine", () => {
  it("gives it the arguments and the folder, and returns its error output", async () => {
    install("echoes", "console.error(JSON.stringify([process.cwd(), ...process.argv.slice(2)]))");

    expect(JSON.parse(await runTool("echoes", ["a b", "$(c)"], OPTIONS))).toEqual([BIN, "a b", "$(c)"]);
  });

  it("keeps the variables that are left out from it", async () => {
    vi.stubEnv("RUBYOPT", "-rsetup");
    vi.stubEnv("GEM_HOME", "gems");
    install("env", "console.error(process.env.RUBYOPT, process.env.GEM_HOME)");

    expect(await runTool("env", [], { ...OPTIONS, withoutEnv: /^RUBYOPT$/ })).toBe("undefined gems\n");
    expect(await runTool("env", [], OPTIONS)).toBe("-rsetup gems\n");
  });

  it("takes an exit code for an answer, with or without an error output", async () => {
    install("finds", "console.error('found'); process.exitCode = 1");
    install("silent", "process.exitCode = 3");

    expect(await runTool("finds", [], OPTIONS)).toBe("found\n");
    expect(await runTool("silent", [], OPTIONS)).toContain("Command failed");
  });

  it("starts a batch file with its interpreter", async () => {
    install("lint.bat", "console.error('batch')");
    install("fake-ruby", "console.error(process.argv.slice(2).join(' '))");

    expect(await runTool("lint.bat", ["x"], { ...OPTIONS, interpreter: "fake-ruby" })).toBe("-S lint.bat x\n");
    expect(await runTool("lint.bat", ["x"], { ...OPTIONS, interpreter: "no-ruby" })).toBe("batch\n");
  });

  it("says how to install a tool that is missing", async () => {
    await expect(runTool("missing", [], OPTIONS)).rejects.toThrow(
      "the `missing` command was not found (gem install it)",
    );
  });

  it("stops a tool that takes too long", async () => {
    install("sleeps", "setTimeout(() => undefined, 60000)");

    await expect(runTool("sleeps", [], { ...OPTIONS, timeoutMinutes: 0.005 })).rejects.toThrow(
      "`sleeps` did not finish in 0.005 minutes",
    );
  });
});
