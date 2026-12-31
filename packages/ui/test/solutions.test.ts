import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Report } from "@qualis/schema";
import { ProjectDiscovery } from "../lib/projects/project-discovery";
import { UrlKeys } from "../lib/projects/url-keys";
import { ProjectStore } from "../lib/projects/project-store";

const fixture = JSON.parse(await readFile(new URL("./fixtures/report.json", import.meta.url), "utf8")) as Report;

function variant(id: string, finishedAt: string, key: string, name: string): Report {
  const copy = structuredClone(fixture);

  copy.analysis.id = id;
  copy.analysis.finishedAt = finishedAt;
  copy.project = { key, name };

  return copy;
}

let tmp: string;
let root: string;

async function put(file: string, content: unknown): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, typeof content === "string" ? content : JSON.stringify(content));
}

/** A project folder below the root with one analysis in .qualis/. */
async function project(rel: string, key: string): Promise<string> {
  const folder = path.join(root, rel);

  await put(
    path.join(folder, ".qualis", "report.json"),
    variant(`${key}-1`, "2026-11-01T10:00:00Z", key, key.toUpperCase()),
  );

  return folder;
}

beforeEach(async () => {
  tmp = await mkdtemp(path.join(os.tmpdir(), "qualis-sol-"));
  root = path.join(tmp, "workspace");
  await mkdir(root, { recursive: true });
});

afterEach(async () => {
  await rm(tmp, { recursive: true, force: true });
});

describe("solutionId", () => {
  it("turns a name into lower-case letters, digits and dashes", () => {
    expect(UrlKeys.ofSolution("  Shop & Co. 2026 ")).toBe("shop-co-2026");
    expect(UrlKeys.ofSolution("---")).toBe("solution");
  });
});

describe("discovery", () => {
  it("finds projects up to 4 levels down, skipping dependency, build and hidden folders", async () => {
    await project("suite/web", "web");
    await project("suite/services/orders", "orders");
    await project("suite/a/b/c/d", "deep4");
    await project("suite/a/b/c/d/e", "deep5");
    await project("suite/node_modules/lib", "dep");
    await project("suite/bin/out", "bin");
    await project("suite/.git/x", "hidden");
    const found = await ProjectDiscovery.search(root, path.join(root, "suite"));

    expect(found.map((f) => f.rel)).toEqual(["a/b/c/d", "services/orders", "web"]);
    expect(await ProjectDiscovery.search(root, path.join(root, "suite"), { maxDepth: 1 })).toHaveLength(1);
  });

  it("lists the folder itself first, never searches the browse root and stays inside it", async () => {
    await project("mono", "mono");
    await project("mono/packages/sdk", "sdk");
    const outside = path.join(tmp, "outside");

    await project("../outside/escaped", "escaped");
    await symlink(outside, path.join(root, "mono", "link-out"));
    const found = await ProjectDiscovery.search(root, path.join(root, "mono"));

    expect(found.map((f) => f.rel)).toEqual(["", "packages/sdk"]);
    expect(await ProjectDiscovery.search(root, root)).toEqual([]);
    expect(await ProjectDiscovery.search(root, outside)).toEqual([]);
  });
});

describe("ProjectStore from a root folder", () => {
  it("shows every analysed project below the root, and a folder analysed as a solution as a solution", async () => {
    await project("shop/web", "web");
    await project("shop/api", "api");
    await project("tools/cli", "cli");

    await put(path.join(root, "shop", ".qualis", "solution.json"), {
      schemaVersion: "1.0.0",
      name: "Shop",
      members: [
        { path: "web", key: "web", name: "WEB" },
        { path: "api", key: "api", name: "API" },
      ],
    });

    const s = new ProjectStore({ folders: [], root, ttlMs: 0 });
    const snap = await s.scan();

    expect(snap.projects.map((p) => p.key).sort()).toEqual(["api", "cli", "web"]);

    expect(snap.solutions.map((x) => [x.id, x.name, x.folder, [...x.projects].sort()])).toEqual([
      ["shop", "Shop", await realFolder("shop"), ["api", "web"]],
    ]);

    expect(snap.projects.find((p) => p.key === "web")?.solution).toEqual({ id: "shop", name: "Shop" });
    expect(snap.projects.find((p) => p.key === "cli")?.solution).toBeNull();
    expect((await s.solution("shop"))?.latest).toBe("2026-11-01T10:00:00Z");
  });

  it("gives two projects with the same key different keys, safe for a URL", async () => {
    await project("a/app", "app");
    await project("b/app", "app");
    await project("c/odd", "bad key/..");
    const keys = (await new ProjectStore({ folders: [], root, ttlMs: 0 }).scan()).projects.map((p) => p.key).sort();

    expect(keys).toEqual(["app", "app-2", "odd"]);
  });
});

describe("ProjectStore from the folders it starts with", () => {
  it("shows the folder itself and the projects below it, outside any root", async () => {
    await project("mono", "mono");
    await project("mono/packages/sdk", "sdk");
    await project("elsewhere", "other");
    const s = new ProjectStore({ folders: [path.join(root, "mono")], root: null, ttlMs: 0 });

    expect((await s.scan()).projects.map((p) => p.key).sort()).toEqual(["mono", "sdk"]);
  });
});

async function realFolder(rel: string): Promise<string> {
  const { realpath } = await import("node:fs/promises");

  return realpath(path.join(root, rel));
}

describe("folder analysed as a solution after being a project", () => {
  it("is a solution only while solution.json is newer than the folder's own report", async () => {
    const { utimes } = await import("node:fs/promises");
    const mono = await project("mono", "mono");

    await project("mono/a", "a");
    await project("mono/b", "b");
    const store = new ProjectStore({ folders: [mono], root: null, ttlMs: 0 });

    expect((await store.scan()).solutions).toEqual([]);

    const index = path.join(mono, ".qualis", "solution.json");

    await put(index, {
      schemaVersion: "1.0.0",
      name: "Mono",
      members: [
        { path: "a", key: "a", name: "A" },
        { path: "b", key: "b", name: "B" },
      ],
    });

    const later = new Date(Date.now() + 60_000);

    await utimes(index, later, later);
    expect((await store.scan()).solutions.map((x) => [x.name, [...x.projects].sort()])).toEqual([["Mono", ["a", "b"]]]);

    // Analysed again as one project: the report is the newer file.
    const report = path.join(mono, ".qualis", "report.json");
    const latest = new Date(Date.now() + 120_000);

    await utimes(report, latest, latest);
    expect((await store.scan()).solutions).toEqual([]);
  });
});
