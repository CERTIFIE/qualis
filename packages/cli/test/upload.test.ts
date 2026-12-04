import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { main } from "../src/cli.js";
import { ciBranch, uploadReport } from "../src/upload.js";

const root = mkdtempSync(path.join(tmpdir(), "qualis-upload-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));
afterEach(() => vi.restoreAllMocks());

const fixture = JSON.parse(readFileSync(path.join(import.meta.dirname, "../../../apps/ui/test/fixtures/report.json"), "utf8"));
const withoutBranch = { ...fixture, analysis: { ...fixture.analysis, vcs: { ...(fixture.analysis.vcs ?? {}), branch: null } } };
const file = path.join(root, "report.json");
writeFileSync(file, JSON.stringify(withoutBranch));

function fakeServer(status: number, answer: unknown) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(answer), { status, headers: { "content-type": "application/json" } });
  }) as unknown as typeof globalThis.fetch;
  return { calls, fetch };
}

describe("qualis upload", () => {
  it("sends the report with the token, adding the CI branch when the report has none", async () => {
    const server = fakeServer(200, { status: "adds", key: fixture.project.key, name: fixture.project.name, analyses: 3 });
    const result = await uploadReport(file, { url: "https://q.example.com/", token: "qls_x", branch: "feature/login", dryRun: false, fetch: server.fetch });
    expect(result.ok).toBe(true);
    expect(result.line).toContain("added to");
    expect(result.line).toContain("feature/login");
    expect(server.calls[0]!.url).toBe("https://q.example.com/api/uploads");
    expect((server.calls[0]!.init.headers as Record<string, string>).authorization).toBe("Bearer qls_x");
    expect(JSON.parse(String(server.calls[0]!.init.body)).analysis.vcs.branch).toBe("feature/login");
  });

  it("keeps the branch the report has, and checks only with --dry-run", async () => {
    const own = path.join(root, "own.json");
    writeFileSync(own, JSON.stringify({ ...fixture, analysis: { ...fixture.analysis, vcs: { branch: "main" } } }));
    const server = fakeServer(200, { status: "creates", key: "k", name: "n" });
    const result = await uploadReport(own, { url: "https://q.example.com", token: "t", branch: "other", dryRun: true, fetch: server.fetch });
    expect(result.line).toContain("would create");
    expect(server.calls[0]!.url).toBe("https://q.example.com/api/uploads?dryRun=1");
    expect(JSON.parse(String(server.calls[0]!.init.body)).analysis.vcs.branch).toBe("main");
  });

  it("explains a refused token or project", async () => {
    expect((await uploadReport(file, { url: "https://q", token: "t", branch: null, dryRun: false, fetch: fakeServer(401, { message: "Unknown or expired token." }).fetch })).line).toContain("QUALIS_TOKEN");
    const forbidden = await uploadReport(file, { url: "https://q", token: "t", branch: null, dryRun: false, fetch: fakeServer(403, { status: "forbidden", message: "the token is for another project" }).fetch });
    expect(forbidden).toEqual({ ok: false, line: expect.stringContaining("another project") });
  });

  it("needs a server and a token", async () => {
    vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    const env = { ...process.env };
    delete process.env["QUALIS_URL"];
    delete process.env["QUALIS_TOKEN"];
    expect(await main(["upload", file])).toBe(2);
    expect(await main(["upload", file, "--url", "https://q.example.com"])).toBe(2);
    Object.assign(process.env, env);
  });

  it("reads the branch of the CI run", () => {
    expect(ciBranch({ GITHUB_HEAD_REF: "feat", GITHUB_REF_NAME: "12/merge" })).toBe("feat");
    expect(ciBranch({ GITHUB_REF_NAME: "main" })).toBe("main");
    expect(ciBranch({ BUILD_SOURCEBRANCHNAME: "refs/heads/dev" })).toBe("dev");
    expect(ciBranch({})).toBeNull();
  });
});
