import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import type { QualisConfig } from "@qualis/schema";
import { Analyzer, type ProgressEvent } from "../src/index.js";

const roots: string[] = [];

afterAll(() => {
  for (const root of roots) {
    rmSync(root, { recursive: true, force: true });
  }
});

const tempDir = () => {
  const root = mkdtempSync(path.join(tmpdir(), "qualis-plugins-"));

  roots.push(root);

  return root;
};

/**
 * The source of a plugin that reports the lines with a mark, warns about files with WARN and throws on files with FAIL
 * followed by its id; the option `fail` makes it throw while preparing.
 */
const pluginSource = (id: string, extensions: string[], kind = "language") => `
const rule = {
  id: "${id}:todo", name: "TODO", languages: ["${id}"], type: "code-smell", severity: "info", tags: [],
  enabledByDefault: true, effortMinutes: 0, description: "Reports TODO.", rationale: "Used by the tests.",
  references: [{ publisher: "Test", title: "Fixture", url: "https://example.org/fixture" }],
};
const measures = {
  lines: 1, ncloc: 1, commentLines: 0, functions: 0, classes: 0, statements: 0, complexity: 0, cognitiveComplexity: 0,
};
const range = (line) => ({ startLine: line, startColumn: 1, endLine: line, endColumn: 5 });

export default {
  apiVersion: 1, kind: "${kind}", id: "${id}", name: "${id}", version: "1.0.0",
  languages: [{ id: "${kind === "language" ? id : "txt"}", name: "${id}", extensions: ${JSON.stringify(extensions)} }],
  rules: [{ ...rule, languages: ["${kind === "language" ? id : "txt"}"] }],
  prepare({ options }) {
    if (options.fail) throw new Error("no toolchain");
  },
  analyzeFile({ content }) {
    if (content.includes("FAIL ${id}")) throw new Error("cannot parse");
    return {
      issues: content.split("\\n").flatMap((text, i) => text.includes("TODO")
        ? [{ ruleId: rule.id, message: "TODO", range: range(i + 1), secondaryLocations: [{ range: range(1), message: "first" }] }]
        : []),
      diagnostics: content.includes("WARN") ? [{ level: "warning", message: "odd file" }] : [],
      ...("${kind}" === "language" && { measures }),
    };
  },
};
`;

async function run(plugins: Record<string, string>, files: Record<string, string>, config: QualisConfig = {}) {
  const root = tempDir();
  const events: ProgressEvent[] = [];

  for (const [name, content] of Object.entries({ ...plugins, ...files })) {
    mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    writeFileSync(path.join(root, name), content);
  }

  const settings = { newCode: { reference: null }, plugins: Object.keys(plugins).map((p) => `./${p}`), ...config };

  writeFileSync(path.join(root, "qualis.config.json"), JSON.stringify(settings));
  symlinkSync(tempDir(), path.join(root, "elsewhere"));

  const report = await Analyzer.analyze({
    baseDir: root,
    trustProject: true,
    onProgress: (event) => events.push(event),
  });
  const from = (source: string) =>
    report.diagnostics.filter((d) => d.source === source).map((d) => [d.level, d.message, d.path]);

  return { report, events, from };
}

const text = { "txt.mjs": pluginSource("txt", [".txt"]) };
const pack = { "pack.mjs": pluginSource("pack", [".txt"], "rule-pack") };

describe("the plugins of an analysis", () => {
  it("analyse the other files when one fails, and name it", async () => {
    const { report, events, from } = await run(text, { "a.txt": "FAIL txt", "b.txt": "one\nTODO", "c.txt": "WARN" });

    expect(report.files.map((f) => f.path)).toEqual(["b.txt", "c.txt"]);

    expect(from("txt")).toEqual([
      ["error", "analysis failed, the file is missing from the measures: cannot parse", "a.txt"],
      ["warning", "odd file", "c.txt"],
    ]);

    expect(events.flatMap((e) => (e.type === "file-analyzed" ? [[e.path, e.done, e.total]] : []))).toEqual([
      ["a.txt", 1, 3],
      ["b.txt", 2, 3],
      ["c.txt", 3, 3],
    ]);
  });

  it("keep the secondary locations of an issue", async () => {
    const { report } = await run(text, { "b.txt": "one\nTODO" });

    expect(report.issues.map((i) => i.secondaryLocations)).toEqual([
      [{ range: { startLine: 1, startColumn: 1, endLine: 1, endColumn: 5 }, message: "first" }],
    ]);
  });

  it("name the files that a language plugin could not prepare", async () => {
    const plugins = [{ module: "./txt.mjs", options: { fail: true } }];
    const { report, from } = await run(text, { "a.txt": "a", "b.txt": "b" }, { plugins });

    expect(report.files).toEqual([]);

    expect(from("txt")).toEqual([["error", "prepare failed, 2 file(s) not analysed: no toolchain", undefined]]);
  });

  it("keep the results of the language when a rule pack fails on a file", async () => {
    const { report, from } = await run({ ...text, ...pack }, { "a.txt": "FAIL pack\nTODO", "b.txt": "WARN\nTODO" });

    expect(report.issues.map((i) => [i.ruleId, i.path])).toEqual([
      ["txt:todo", "a.txt"],
      ["pack:todo", "b.txt"],
      ["txt:todo", "b.txt"],
    ]);

    expect(from("pack")).toEqual([
      ["error", "analysis failed: cannot parse", "a.txt"],
      ["warning", "odd file", "b.txt"],
    ]);
  });

  it("give an extension to the first plugin that claims it, and the longest extension wins", async () => {
    const plugins = {
      ...text,
      "other.mjs": pluginSource("other", [".txt"]),
      "long.mjs": pluginSource("long", [".min.txt"]),
    };
    const { report, from } = await run(plugins, { "a.txt": "TODO", "b.min.txt": "TODO", "c.bin": "TODO" });

    expect(report.issues.map((i) => i.ruleId)).toEqual(["txt:todo", "long:todo"]);

    expect(from("core")).toContainEqual([
      "warning",
      "Extension .txt is claimed by txt and other; using txt",
      undefined,
    ]);
  });

  it("report the unknown rules of the configuration and the files that are too large", async () => {
    const files = { "a.txt": "a", "big.txt": "x".repeat(5 * 1024 * 1024) };
    const { report, from } = await run(text, files, { rules: { "txt:nothing": "on" } });

    expect(report.files.map((f) => f.path)).toEqual(["a.txt"]);

    expect(from("core").map(([level, message, file]) => [level, String(message), file])).toEqual(
      expect.arrayContaining([
        ["warning", expect.stringContaining("txt:nothing"), undefined],
        ["info", expect.stringMatching(/^Skipped: larger than \d+ MB$/), "big.txt"],
      ]),
    );
  });
});
