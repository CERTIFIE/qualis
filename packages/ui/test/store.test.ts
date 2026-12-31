import { mkdir, mkdtemp, readFile, rm, utimes, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Report } from "@qualis/schema";
import { ReportValidator } from "../lib/projects/report-validator";
import { SourceReader } from "../lib/projects/source-reader";
import { ProjectStore } from "../lib/projects/project-store";

const fixture = JSON.parse(await readFile(new URL("./fixtures/report.json", import.meta.url), "utf8")) as Report;

function variant(id: string, finishedAt: string, key = "tiny", name = "Tiny"): Report {
  const copy = structuredClone(fixture);

  copy.analysis.id = id;
  copy.analysis.finishedAt = finishedAt;
  copy.project = { key, name };

  return copy;
}

let tmp: string;
let root: string;

async function put(file: string, content: unknown): Promise<string> {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, typeof content === "string" ? content : JSON.stringify(content));

  return file;
}

/** A project folder as `qualis analyze` leaves it: .qualis/report.json plus history copies. */
async function projectFolder(name: string, reports: Report[]): Promise<string> {
  const folder = path.join(root, name);

  await mkdir(folder, { recursive: true });
  const latest = [...reports].sort((a, b) => b.analysis.finishedAt.localeCompare(a.analysis.finishedAt))[0];

  if (latest) {
    await put(path.join(folder, ".qualis", "report.json"), latest);
  }

  for (const r of reports) {
    await put(path.join(folder, ".qualis", "history", `${r.analysis.finishedAt.replace(/[-:.]/g, "")}.json`), r);
  }

  return folder;
}

beforeEach(async () => {
  tmp = await mkdtemp(path.join(os.tmpdir(), "qualis-ui-"));
  root = path.join(tmp, "workspace");
  await mkdir(root, { recursive: true });
});

afterEach(async () => {
  await rm(tmp, { recursive: true, force: true });
});

describe("validation", () => {
  it("accepts a report produced by the CLI and rejects anything else", () => {
    expect(ReportValidator.parse(JSON.stringify(fixture)).ok).toBe(true);
    const bad = ReportValidator.parse("{ nope");

    expect(bad).toMatchObject({ ok: false, errors: [expect.stringMatching(/Not valid JSON/)] });

    expect(ReportValidator.parse(JSON.stringify({ schemaVersion: "1.0.0" })).ok).toBe(false);
  });
});

describe("ProjectStore history", () => {
  it("reads a project's report and history, deduplicated by analysis id, newest first", async () => {
    const a = variant("a", "2026-11-01T10:00:00.000Z");
    const b = variant("b", "2026-11-03T10:00:00.000Z");
    const folder = await projectFolder("tiny", [a, b]);
    const store = new ProjectStore({ folders: [folder], root: null, ttlMs: 0 });
    const project = (await store.project("tiny"))!;

    expect(project.analyses.map((x) => x.id)).toEqual(["b", "a"]);
    expect((await store.report("tiny"))?.analysis.id).toBe("b");
    expect((await store.report("tiny", "a"))?.report.analysis.id).toBe("a");
    expect(await store.report("tiny", "missing")).toBeUndefined();
    expect(await store.report("ghost")).toBeUndefined();
  });

  it("re-reads .qualis when a new analysis is written, parsing unchanged files once", async () => {
    const folder = await projectFolder("tiny", [variant("a", "2026-11-01T10:00:00.000Z")]);
    const store = new ProjectStore({ folders: [folder], root: null, ttlMs: 0 });

    await store.scan();
    const parsed = store.parseCount;

    await store.scan();
    expect(store.parseCount).toBe(parsed);

    const next = variant("b", "2026-11-02T10:00:00.000Z");

    await put(path.join(folder, ".qualis", "report.json"), next);
    const later = new Date(Date.now() + 5000);

    await utimes(path.join(folder, ".qualis", "report.json"), later, later);
    await put(path.join(folder, ".qualis", "history", "20261102T100000000Z.json"), next);
    expect((await store.project("tiny"))!.analyses.map((x) => x.id)).toEqual(["b", "a"]);
  });

  it("reports invalid files as diagnostics, and forgets a folder that is gone", async () => {
    const folder = await projectFolder("tiny", [variant("a", "2026-11-01T10:00:00.000Z")]);

    await put(path.join(folder, ".qualis", "history", "broken.json"), "{ nope");
    const store = new ProjectStore({ folders: [folder], root: null, ttlMs: 0 });
    const project = (await store.project("tiny"))!;

    expect(project.analyses).toHaveLength(1);
    expect(project.diagnostics.map((d) => path.basename(d.file))).toEqual(["broken.json"]);

    await rm(folder, { recursive: true });
    expect((await store.scan()).projects).toEqual([]);
  });

  it("shows a project none of whose reports can be read, without taking the key of a readable one", async () => {
    const readable = await projectFolder("z", [variant("a", "2026-11-01T10:00:00.000Z", "app", "App")]);
    const broken = path.join(root, "app");

    await put(path.join(broken, ".qualis", "report.json"), "{ nope");
    const store = new ProjectStore({ folders: [root, readable, broken], root: null, ttlMs: 0 });
    const { projects } = await store.scan();

    expect(projects.map((p) => [p.key, p.name, p.analyses.length, p.diagnostics.length])).toEqual([
      ["app", "App", 1, 0],
      ["app-2", "app", 0, 1],
    ]);
  });

  it("keeps the last scan for the TTL, and scans again when forced", async () => {
    const folder = await projectFolder("tiny", [variant("a", "2026-11-01T10:00:00.000Z")]);
    const store = new ProjectStore({ folders: [folder], root: null, ttlMs: 60_000 });
    const first = await store.scan();

    await rm(folder, { recursive: true });
    expect(await store.scan()).toBe(first);
    expect((await store.scan(true)).projects).toEqual([]);
  });
});

describe("source from the project folder", () => {
  const sourceFile = (sha256: string | undefined) => ({
    ...structuredClone(fixture.files[0]!),
    path: "src/a.ts",
    source: undefined,
    ...(sha256 ? { sha256 } : {}),
  });

  it("hashes like the analyzer: UTF-8 without a byte order mark", () => {
    expect(SourceReader.hash("const a = 1;\n")).toBe(SourceReader.hash("﻿const a = 1;\n"));
    expect(SourceReader.hash("const a = 1;\n")).not.toBe(SourceReader.hash("const a = 2;\n"));
  });

  it("reads the file, detects changes and refuses paths outside the folder", async () => {
    const folder = path.join(root, "proj");
    const text = "export const a = 1;\n";

    await put(path.join(folder, "src", "a.ts"), "﻿" + text);
    const hash = SourceReader.hash(text);

    expect(await SourceReader.read(sourceFile(hash), folder)).toMatchObject({ mode: "disk", text });

    expect(await SourceReader.read(sourceFile(SourceReader.hash("old")), folder)).toMatchObject({
      mode: "changed",
      text,
    });

    expect(await SourceReader.read(sourceFile(undefined), folder)).toMatchObject({ mode: "disk-unverified" });

    expect(await SourceReader.read({ ...sourceFile(hash), path: "src/missing.ts" }, folder)).toMatchObject({
      mode: "missing",
      reason: "not-found",
    });

    await put(path.join(tmp, "outside.ts"), text);

    expect(await SourceReader.read({ ...sourceFile(hash), path: "../../outside.ts" }, folder)).toMatchObject({
      mode: "missing",
      reason: "outside",
    });

    expect(await SourceReader.read(sourceFile(hash), null)).toEqual({ mode: "no-folder" });

    expect(await SourceReader.read({ ...sourceFile(hash), source: "embedded" }, folder)).toEqual({
      mode: "embedded",
      text: "embedded",
    });
  });
});
