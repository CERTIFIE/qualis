import { chmodSync, existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { findExecutable } from "@qualis/plugin-api";
import createPlugin, { unavailablePack, unavailableReason } from "../src/index.js";

// Whether the .NET helper is built must not change what these tests see.
vi.mock("node:fs", async (importOriginal) => {
  const fs = await importOriginal<typeof import("node:fs")>();

  return { ...fs, existsSync: vi.fn<typeof fs.existsSync>() };
});

vi.mock("@qualis/plugin-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@qualis/plugin-api")>()),
  findExecutable: vi.fn<typeof findExecutable>(),
}));

const dir = mkdtempSync(path.join(tmpdir(), "qualis-dotnet-"));

afterAll(() => rmSync(dir, { recursive: true, force: true }));

beforeEach(() => {
  vi.mocked(existsSync).mockReturnValue(true);
});

afterEach(() => {
  vi.resetAllMocks();
});

/** Writes a `dotnet` command that lists the given runtimes, in a folder of its own; returns its path. */
function fakeDotnet(runtimes: string[], exitCode = 0): string {
  const folder = mkdtempSync(path.join(dir, "bin-"));
  const lines = runtimes.map((runtime) => `echo "${runtime} [/usr/share/dotnet]"`);
  const file = path.join(folder, "dotnet");

  writeFileSync(file, ["#!/bin/sh", ...lines, `exit ${exitCode}`, ""].join("\n"));
  chmodSync(file, 0o755);

  return file;
}

const reasonWith = (runtimes: string[], exitCode?: number) => unavailableReason(fakeDotnet(runtimes, exitCode));

const TRUSTED = { trustProject: true };

describe.skipIf(process.platform === "win32")("why the .NET helper cannot run", () => {
  it("is that it is not built", () => {
    vi.mocked(existsSync).mockReturnValue(false);

    expect(reasonWith(["Microsoft.NETCore.App 10.0.1"])).toContain("the .NET helper is not built");
  });

  it("is that dotnet is not found or fails", () => {
    expect(unavailableReason()).toBe("the `dotnet` command was not found");
    expect(reasonWith(["Microsoft.NETCore.App 10.0.1"], 1)).toBe("the `dotnet` command was not found");
  });

  it("is that its runtime is too old", () => {
    expect(
      reasonWith(["Microsoft.NETCore.App 8.0.4", "Microsoft.AspNetCore.App 10.0.1", "Microsoft.NETCore.App 9.0.0"]),
    ).toBe("the .NET runtime 10 or later is required (found 8, 9)");

    expect(reasonWith([])).toBe("the .NET runtime 10 or later is required (found none)");
  });

  it("is nothing with a runtime that is recent enough", () => {
    expect(reasonWith(["Microsoft.NETCore.App 8.0.4", "Microsoft.NETCore.App 11.0.0"])).toBeUndefined();
  });
});

describe.skipIf(process.platform === "win32")("the pack for a trusted project", () => {
  it("is the helper, run from its own folder", () => {
    const dotnet = fakeDotnet(["Microsoft.NETCore.App 10.0.1"]);

    vi.mocked(findExecutable).mockReturnValue(dotnet);
    const pack = createPlugin(TRUSTED);

    expect(pack).toMatchObject({ command: dotnet });
    expect("args" in pack && pack.args?.[0]).toMatch(/Qualis\.Roslyn\.dll$/);
    expect("cwd" in pack && pack.cwd).toBe(path.dirname("args" in pack ? (pack.args?.[0] ?? "") : ""));
  });

  it("says why when the helper cannot run", () => {
    expect(createPlugin(TRUSTED)).toMatchObject({ description: "Unavailable: the `dotnet` command was not found." });

    vi.mocked(findExecutable).mockReturnValue(fakeDotnet(["Microsoft.NETCore.App 8.0.4"]));

    expect(createPlugin(TRUSTED)).toMatchObject({
      description: "Unavailable: the .NET runtime 10 or later is required (found 8).",
    });
  });
});

describe("the pack that stands in for the helper", () => {
  it("has no rules and finds nothing", async () => {
    const pack = unavailablePack("a reason");
    const file = { path: "A.cs", absolutePath: path.join(dir, "A.cs"), language: "csharp" };

    expect(pack.rules).toEqual([]);
    expect(await pack.analyzeFile({ file, content: "", rules: [] })).toEqual({ issues: [] });
  });
});
