import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { Analyzer } from "@qualis/core";
import type { Report } from "@qualis/schema";
import { findExecutable } from "@qualis/plugin-api";
import { afterEach, describe, expect, it } from "vitest";

const analyze = Analyzer.analyze.bind(Analyzer);

// The examples of the plugin tutorials, run through the real host: what the pages show is what works.

const EXAMPLES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../examples");
const PYTHON = findExecutable("python3") ?? findExecutable("python");
const projects: string[] = [];

/** Analyses a project of one file with one plugin, the way `qualis analyze --trust` would. */
async function analyzeWith(plugin: object, file: string, content: string): Promise<Report> {
  const dir = mkdtempSync(path.join(tmpdir(), "qualis-example-"));

  projects.push(dir);
  writeFileSync(path.join(dir, file), content);

  writeFileSync(
    path.join(dir, "qualis.config.json"),
    JSON.stringify({ plugins: [plugin], newCode: { reference: null } }),
  );

  return analyze({ baseDir: dir, trustProject: true, strictPlugins: true });
}

const found = (report: Report) => report.issues.map((i) => `${i.ruleId}@${i.range.startLine}:${i.range.startColumn}`);

afterEach(() => {
  for (const dir of projects.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("the TypeScript example (properties)", () => {
  it("runs in the host and reports its issues and measures", async () => {
    const report = await analyzeWith(
      { module: path.join(EXAMPLES, "properties-plugin/src/index.ts") },
      "app.properties",
      "timeout=30\nhost=example.com \ntimeout=60\n",
    );

    expect(found(report).sort()).toEqual(["properties:duplicate-key@3:1", "properties:trailing-whitespace@2:17"]);
    expect(report.files[0]?.measures).toMatchObject({ lines: 3, ncloc: 3 });
  }, 60_000);
});

describe.skipIf(!PYTHON)("the Python example (CSV)", () => {
  const plugin = { command: PYTHON ?? "python3", args: [path.join(EXAMPLES, "csv-plugin/plugin.py")] };

  it("runs in the host and reports its issues and measures", async () => {
    const report = await analyzeWith(plugin, "people.csv", "name,age\nAda, 36,London\n");

    expect(found(report).sort()).toEqual(["csv:padded-field@2:5", "csv:ragged-row@2:1"]);
    expect(report.files[0]?.measures).toMatchObject({ lines: 2, ncloc: 2, statements: 2 });
  }, 60_000);

  it("speaks the protocol: errors with their codes, shutdown, exit", async () => {
    const child = spawn(plugin.command, plugin.args, { stdio: ["pipe", "pipe", "inherit"] });
    const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
    const exchange = async (line: string): Promise<unknown> => {
      child.stdin.write(`${line}\n`);

      return JSON.parse(String((await lines.next()).value));
    };

    expect(await exchange("{ not json")).toMatchObject({ id: null, error: { code: -32700 } });

    expect(await exchange('{"jsonrpc":"2.0","id":1,"method":"nope","params":{}}')).toMatchObject({
      id: 1,
      error: { code: -32601 },
    });

    expect(
      await exchange('{"jsonrpc":"2.0","id":2,"method":"initialize","params":{"apiVersion":9,"host":{}}}'),
    ).toMatchObject({ id: 2, error: { code: -32602 } });

    expect(await exchange('{"jsonrpc":"2.0","id":3,"method":"shutdown","params":{}}')).toEqual({
      jsonrpc: "2.0",
      id: 3,
      result: null,
    });

    const exited = new Promise<number | null>((resolve) => child.on("exit", resolve));

    child.stdin.write('{"jsonrpc":"2.0","method":"exit"}\n');

    expect(await exited).toBe(0);
  }, 30_000);
});
