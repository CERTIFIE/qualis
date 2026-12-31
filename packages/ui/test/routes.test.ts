import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { config, proxy } from "../proxy";
import { DemoUi } from "./kit/demo-ui.ts";

let demo: DemoUi;

beforeAll(async () => {
  demo = await DemoUi.start();
});

afterAll(() => demo.stop());

const request = (url: string, headers: Record<string, string>, method = "GET") =>
  new NextRequest(url, { method, headers });

describe("GET /api/health", () => {
  it("says where the projects are read from and how many there are", async () => {
    const { GET } = await import("../app/api/health/route");
    const response = await GET();

    expect(response.status).toBe(200);

    expect(await response.json()).toEqual({
      status: "ok",
      folders: [],
      browseRoot: demo.root,
      projects: 5,
      analyses: 41,
    });
  });
});

describe("GET /api/docs/search", () => {
  it("answers with the search index, and with an empty one when the documentation is not built", async () => {
    const folder = await mkdtemp(path.join(tmpdir(), "qualis-docs-"));

    vi.stubEnv("QUALIS_DOCS_DIR", folder);

    try {
      const { GET } = await import("../app/api/docs/search/route");
      const asked = request("http://localhost:3000/api/docs/search", {});
      const none = await GET(asked);

      expect(await none.json()).toEqual([]);
      expect(none.headers.get("cache-control")).toBe("public, max-age=300");

      await writeFile(path.join(folder, "search.json"), JSON.stringify([{ slug: "security" }]));

      expect(await (await GET(asked)).json()).toEqual([{ slug: "security" }]);

      await mkdir(path.join(folder, "de"));
      await writeFile(path.join(folder, "de/search.json"), JSON.stringify([{ slug: "sicherheit" }]));

      const german = request("http://localhost:3000/api/docs/search?language=de", {});
      const unknown = request("http://localhost:3000/api/docs/search?language=../x", {});

      expect(await (await GET(german)).json()).toEqual([{ slug: "sicherheit" }]);
      expect(await (await GET(unknown)).json()).toEqual([{ slug: "security" }]);
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  });

  it("reads the documentation when it is asked, as the container image adds it after the build", async () => {
    expect((await import("../app/api/docs/search/route")).dynamic).toBe("force-dynamic");
  });
});

describe("proxy", () => {
  it("gives page and browser the same policy, with a nonce of its own for each request", () => {
    const answers = [1, 2].map(() => proxy(request("http://localhost:3000/", { host: "localhost:3000" })));
    const policies = answers.map((a) => a.headers.get("content-security-policy") ?? "");

    expect(answers[0]?.status).toBe(200);
    expect(policies[0]).toMatch(/'nonce-[^']+'/);
    expect(policies[0]).not.toBe(policies[1]);
    // What Next.js passes on to the page as the request's headers.
    expect(answers[0]?.headers.get("x-middleware-request-content-security-policy")).toBe(policies[0]);
  });

  it("refuses an unknown host name in words", async () => {
    const refused = proxy(request("http://evil.example/", { host: "evil.example" }));

    expect(refused.status).toBe(403);
    expect(refused.headers.get("content-type")).toBe("text/plain; charset=utf-8");
    expect(refused.headers.get("content-security-policy")).toBeNull();
    expect(await refused.text()).toContain("evil.example");
  });

  it("serves a host name the person running the UI allows", () => {
    vi.stubEnv("QUALIS_ALLOWED_HOSTS", "qualis.example");

    expect(proxy(request("http://qualis.example/", { host: "qualis.example" })).status).toBe(200);
  });

  it("refuses a change asked by another site", () => {
    const headers = { host: "localhost:3000", origin: "https://evil.example", "sec-fetch-site": "cross-site" };

    expect(proxy(request("http://localhost:3000/", headers, "POST")).status).toBe(403);
  });

  it("covers pages and API routes, not the files of the build", () => {
    const [pattern] = config.matcher;
    const covered = (url: string) => new RegExp(`^${pattern}$`).test(url);

    expect(["/", "/p/web-shop", "/api/health"].every(covered)).toBe(true);
    expect(["/_next/static/a.js", "/_next/image", "/favicon.ico"].some(covered)).toBe(false);
  });
});
