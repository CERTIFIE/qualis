// Shared setup of the cli tests.

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, vi } from "vitest";

export const root = mkdtempSync(path.join(tmpdir(), "qualis-cli-"));

afterAll(() => rmSync(root, { recursive: true, force: true }));

writeFileSync(path.join(root, "index.js"), "export const run = (code) => eval(code);\n");

writeFileSync(
  path.join(root, "qualis.config.json"),
  JSON.stringify({ qualityGate: { conditions: [{ metric: "vulnerabilities", operator: "gt", threshold: 0 }] }, newCode: { reference: null } }),
);

export const quiet = () => {
  vi.spyOn(process.stdout, "write").mockImplementation(() => true);
  vi.spyOn(process.stderr, "write").mockImplementation(() => true);
};
