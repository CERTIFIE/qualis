import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { build, type BuildOptions } from "rolldown";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bundleOptions } from "../build/bundle-options.ts";
import { clientDirectivePlugin, withoutUseClient } from "../build/without-use-client.ts";

const BLANK = " ".repeat('"use client";'.length);

let dir = "";

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "qualis-docs-"));
});

afterAll(() => rm(dir, { recursive: true, force: true }));

/** Bundles without writing; the codes of the warnings, and the output. */
async function bundled(options: BuildOptions) {
  const warnings: string[] = [];

  const { output } = await build({
    ...options,
    write: false,
    onLog: (level, log) => {
      if (level === "warn") {
        warnings.push(log.code ?? log.message);
      }
    },
  });

  return { warnings, chunk: output[0] };
}

describe("the directive of the components in the bundles of the website", () => {
  it.each([
    ["the first line", '"use client";\n\nexport const a = 1;\n', `${BLANK}\n\nexport const a = 1;\n`],
    ["single quotes, no semicolon", "'use client'\nexport {};\n", `${" ".repeat(12)}\nexport {};\n`],
    ["after a comment", '// Più • 😀\n"use client";\nexport {};\n', `// Più • 😀\n${BLANK}\nexport {};\n`],
    ["after another directive", '"use strict";\n"use client";\nexport {};\n', `"use strict";\n${BLANK}\nexport {};\n`],
  ])("goes from %s, and nothing moves", (_, code, expected) => {
    expect(withoutUseClient(code, "a.tsx")).toBe(expected);
  });

  it.each([
    ["another directive", '"use server";\nexport {};\n'],
    ["the same text after the first statement", 'export {};\n"use client";\n'],
    ["a directive of a function", 'export function a() {\n  "use client";\n}\n'],
    ["a string", 'export const a = "use client";\n'],
    ["a comment", '// "use client";\nexport const a: number = 1;\n'],
  ])("leaves %s", (_, code) => {
    expect(withoutUseClient(code, "a.ts")).toBe(code);
  });

  it("keeps the source map right", async () => {
    const input = path.join(dir, "mapped.ts");

    await writeFile(input, '"use client";\n\nexport function boom(): never {\n  throw new Error("here");\n}\n');

    const plain = await bundled({ input, output: { sourcemap: true } });
    const { chunk } = await bundled({ input, plugins: [clientDirectivePlugin()], output: { sourcemap: true } });

    expect(chunk.code).not.toContain("use client");
    expect(chunk.map?.sourcesContent).toEqual(plain.chunk.map?.sourcesContent);
    expect(chunk.map?.mappings.replace(/^;+/, "")).toBe(plain.chunk.map?.mappings.replace(/^;+/, ""));
  });

  it("does not hide the warning of another directive", async () => {
    const input = path.join(dir, "worker.ts");

    await writeFile(input, '"use client";\n"use worker";\nexport const a = 1;\n');

    expect((await bundled({ input })).warnings).toEqual(["MODULE_LEVEL_DIRECTIVE", "MODULE_LEVEL_DIRECTIVE"]);
    expect((await bundled({ input, plugins: [clientDirectivePlugin()] })).warnings).toEqual(["MODULE_LEVEL_DIRECTIVE"]);
  });

  it.each([
    ["render.tsx", "node"],
    ["client.tsx", "browser"],
    ["lib/open-first-visit.ts", "browser"],
  ] as const)("gives no warning in %s, bundled for the %s", async (input, target) => {
    expect((await bundled(bundleOptions(input, path.join(dir, "out.js"), target))).warnings).toEqual([]);
  });
});
