import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll } from "vitest";
import createPlugin from "../src/index.js";

const roots: string[] = [];

afterAll(() => {
  for (const root of roots) {
    rmSync(root, { recursive: true, force: true });
  }
});

/** Writes a project in a temporary folder, removed after the tests of the file; returns the folder. */
export function writeProject(files: Record<string, string>): string {
  const root = mkdtempSync(path.join(tmpdir(), "qualis-eslint-"));

  roots.push(root);

  for (const [name, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    writeFileSync(path.join(root, name), content);
  }

  return root;
}

const silent = { log: () => undefined };

/** Analyses a file of a project with the rules that are on by default, and the others asked for. */
export async function lint(files: Record<string, string>, target: string, others: string[] = []) {
  const root = writeProject(files);
  const plugin = createPlugin();
  const file = {
    path: target,
    absolutePath: path.join(root, target),
    language: target.endsWith(".js") ? "javascript" : "typescript",
  };

  await plugin.prepare?.({ baseDir: root, files: [file], rules: [], options: {}, log: silent });
  const rules = plugin.rules
    .filter((r) => r.enabledByDefault || others.includes(r.id))
    .map((r) => ({ id: r.id, params: {} }));

  return plugin.analyzeFile({ file, content: files[target] ?? "", rules });
}
