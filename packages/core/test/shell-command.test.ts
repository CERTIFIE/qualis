import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { ShellCommand } from "../src/shell-command.js";

const runShellCommand = ShellCommand.run.bind(ShellCommand);

const root = mkdtempSync(path.join(tmpdir(), "qualis-cmd-"));

afterAll(() => rmSync(root, { recursive: true, force: true }));

const node = JSON.stringify(process.execPath);

describe("runShellCommand", () => {
  it("runs a command line with the shell's syntax and keeps the last lines", async () => {
    const chunks: string[] = [];
    const result = await runShellCommand(`${node} -e "console.log('a')" && ${node} -e "console.log('b')"`, {
      cwd: root,
      tailLines: 1,
      onOutput: (chunk) => chunks.push(chunk),
    });

    expect(result).toMatchObject({ exitCode: 0, signal: null, tail: ["b"] });
    expect(result.error).toBeUndefined();
    expect(chunks.join("")).toContain("a");
  });

  it("reports the exit code of a command that fails", async () => {
    const result = await runShellCommand(`${node} -e "process.exit(3)"`, { cwd: root });

    expect(result.exitCode).toBe(3);
  });

  it("reports a command that cannot start", async () => {
    const result = await runShellCommand("true", { cwd: path.join(root, "missing") });

    expect(result.exitCode).toBeNull();
    expect(result.error).toBeDefined();
  });

  it("stops a command and the processes it started at the time limit", async () => {
    const started = Date.now();
    const result = await runShellCommand(`${node} -e "setTimeout(() => {}, 30000)"; echo done`, {
      cwd: root,
      timeoutMs: 300,
    });

    expect(Date.now() - started).toBeLessThan(10_000);
    expect(result.exitCode).toBeNull();
    expect(result.error).toBe("stopped at the time limit");
    expect(result.tail).not.toContain("done");
  });

  it("keeps a partial last line", async () => {
    const result = await runShellCommand(`${node} -e "process.stdout.write('no newline')"`, { cwd: root });

    expect(result.tail).toEqual(["no newline"]);
  });
});
