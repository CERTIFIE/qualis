import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { LogLevel, PluginFile, PrepareContext, RulePackAnalysis } from "@qualis/plugin-api";
import { afterAll, vi } from "vitest";
import createPlugin from "../src/index.js";

/** What one run of the fake RuboCop saw in its folder. */
export type Run = { options: string; config: Record<string, unknown>; files: Record<string, string>; env: string[] };

const folders: string[] = [];

afterAll(() => {
  for (const folder of folders) {
    rmSync(folder, { recursive: true, force: true });
  }
});

function temporary(name: string): string {
  const folder = realpathSync(mkdtempSync(path.join(tmpdir(), `qualis-${name}-`)));

  folders.push(folder);

  return folder;
}

const BIN = temporary("bin");
const RUNS = path.join(BIN, "runs.jsonl");

/** Written at the start of every fake RuboCop: it notes what it was given. */
const NOTES = `
const fs = require("node:fs");
const read = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8") : undefined);
const config = JSON.parse(read("config.json"));
const files = Object.fromEntries(["Gemfile.lock", "db/schema.rb"].filter(read).map((f) => [f, read(f)]));
const run = { options: read(".rubocop"), config, files, env: Object.keys(process.env) };
fs.appendFileSync(${JSON.stringify(RUNS)}, JSON.stringify(run) + "\\n");
const fail = (text) => { console.error(text); process.exit(2); };
const report = (files, version = "1.93.0") =>
  fs.writeFileSync("report.json", JSON.stringify({ metadata: { rubocop_version: version }, files }));
`;

/** Puts in PATH a RuboCop that runs this code of Node.js. */
export function fakeRuboCop(code: string): void {
  writeFileSync(RUNS, "");
  writeFileSync(path.join(BIN, "rubocop"), `#!${process.execPath}\n${NOTES}\n${code}\n`, { mode: 0o755 });
  vi.stubEnv("PATH", BIN);
}

export const runs = (): Run[] =>
  readFileSync(RUNS, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line) as Run);

/** A project on disk, its Ruby files and the rule pack on them. */
export class Project {
  readonly folder = temporary("project");
  readonly logs: [LogLevel, string][] = [];
  readonly plugin = createPlugin();
  private readonly files: PluginFile[] = [];

  constructor(private readonly contents: Record<string, string>) {
    for (const [file, content] of Object.entries(contents)) {
      const absolutePath = path.join(this.folder, file);

      mkdirSync(path.dirname(absolutePath), { recursive: true });
      writeFileSync(absolutePath, content);

      if (/\.(?:rb|rake|ru)$/.test(file)) {
        this.files.push({ path: file, absolutePath, language: "ruby" });
      }
    }
  }

  async prepare(ids: readonly string[], options: PrepareContext["options"] = {}): Promise<void> {
    await this.plugin.prepare?.({
      baseDir: this.folder,
      files: this.files,
      options,
      rules: ids.map((id) => ({ id, params: {} })),
      log: { log: (level, message) => this.logs.push([level, message]) },
    });
  }

  async issues(file: string): Promise<RulePackAnalysis["issues"]> {
    const found = this.files.find((f) => f.path === file);

    if (!found) {
      throw new Error(`${file} is not a Ruby file of the project`);
    }

    return (await this.plugin.analyzeFile({ file: found, content: this.contents[file] ?? "", rules: [] })).issues;
  }
}
