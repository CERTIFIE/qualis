import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AuthConfigError, emailAllowed, readAuthConfig, safeNext, type ServerConfig } from "../lib/auth/config";
import { canUpload, canUploadSomewhere, canView, roleOn, visible, type Principal } from "../lib/auth/roles";
import { createQualisAuth, type QualisAuth } from "../lib/auth/server";

const SECRET = "s".repeat(16) + "3cr3t-f0r-t3sts-0nly-!!";
const base = {
  QUALIS_AUTH: "password",
  QUALIS_PUBLIC_URL: "https://qualis.example.com/",
  QUALIS_AUTH_SECRET: SECRET,
  QUALIS_ADMINS: "Admin@Example.com",
};

describe("server mode configuration", () => {
  it("is local mode without QUALIS_AUTH, as before", () => {
    expect(readAuthConfig({})).toEqual({ mode: "local" });
    expect(readAuthConfig({ QUALIS_AUTH: "none" })).toEqual({ mode: "local" });
  });

  it("reads a complete configuration", () => {
    const c = readAuthConfig({ ...base, QUALIS_AUTH: "oidc,password", QUALIS_OIDC_ISSUER: "https://login.example.com/tenant/v2.0/", QUALIS_OIDC_CLIENT_ID: "id", QUALIS_OIDC_CLIENT_SECRET: "x", QUALIS_DEFAULT_ROLE: "viewer" }, "/data") as ServerConfig;
    expect(c.mode).toBe("server");
    expect(c.publicUrl).toBe("https://qualis.example.com");
    expect(c.methods).toEqual(["oidc", "password"]);
    expect(c.oidc).toMatchObject({ issuer: "https://login.example.com/tenant/v2.0", scopes: ["openid", "email", "profile"], name: "Single sign-on" });
    expect(c.admins).toEqual(["admin@example.com"]);
    expect(c.defaultRole).toBe("viewer");
    expect(c.localFolders).toBe(false);
    expect(c.database).toBe(path.resolve("/data/qualis-auth.sqlite"));
  });

  it("lists every problem instead of starting without login", () => {
    let error: unknown;
    try {
      readAuthConfig({ QUALIS_AUTH: "oidc,saml", QUALIS_PUBLIC_URL: "http://qualis.example.com", QUALIS_AUTH_SECRET: "short" });
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(AuthConfigError);
    const problems = (error as AuthConfigError).problems.join("\n");
    for (const word of ["saml", "https", "QUALIS_AUTH_SECRET", "QUALIS_OIDC_ISSUER", "QUALIS_OIDC_CLIENT_ID", "QUALIS_ADMINS"]) expect(problems).toContain(word);
  });

  it("refuses a multi-tenant Entra issuer, whose users could claim any e-mail address", () => {
    expect(() => readAuthConfig({ ...base, QUALIS_AUTH: "oidc", QUALIS_OIDC_ISSUER: "https://login.microsoftonline.com/common/v2.0", QUALIS_OIDC_CLIENT_ID: "a", QUALIS_OIDC_CLIENT_SECRET: "b" })).toThrow(/tenant/);
  });

  it("allows http only for localhost", () => {
    expect(readAuthConfig({ ...base, QUALIS_PUBLIC_URL: "http://localhost:3000" }).mode).toBe("server");
  });

  it("restricts sign-in to the allowed e-mail domains, administrators always", () => {
    const c = { admins: ["boss@other.org"], allowedDomains: ["example.com"] };
    expect(emailAllowed(c, "dev@Example.com")).toBe(true);
    expect(emailAllowed(c, "dev@evil.com")).toBe(false);
    expect(emailAllowed(c, "dev@example.com.evil.com")).toBe(false);
    expect(emailAllowed(c, "boss@other.org")).toBe(true);
    expect(emailAllowed({ admins: [], allowedDomains: [] }, "anyone@anywhere.io")).toBe(true);
  });

  it("only goes back to pages of this site after sign-in", () => {
    expect(safeNext("/p/app?a=1")).toBe("/p/app?a=1");
    for (const bad of ["https://evil.com", "//evil.com", "/\\evil.com", "", null, "javascript:alert(1)"]) expect(safeNext(bad)).toBe("/");
  });
});

describe("roles", () => {
  const viewer: Principal = { kind: "user", id: "1", email: "v@x.io", name: "v", admin: false, grants: [{ project: "app", role: "viewer" }] };
  const maint: Principal = { kind: "user", id: "2", email: "m@x.io", name: "m", admin: false, grants: [{ project: "*", role: "viewer" }, { project: "api", role: "maintainer" }] };
  const admin: Principal = { kind: "user", id: "3", email: "a@x.io", name: "a", admin: true, grants: [] };
  const token: Principal = { kind: "token", id: "t", name: "ci", project: "api" };

  it("gives each principal its strongest role", () => {
    expect(roleOn(viewer, "app")).toBe("viewer");
    expect(roleOn(viewer, "api")).toBeNull();
    expect(roleOn(maint, "app")).toBe("viewer");
    expect(roleOn(maint, "api")).toBe("maintainer");
    expect(roleOn(admin, "any")).toBe("admin");
    expect(roleOn({ kind: "local" }, "any")).toBe("admin");
  });

  it("lets maintainers, administrators and the project's tokens upload", () => {
    expect(canUpload(viewer, "app")).toBe(false);
    expect(canUpload(maint, "api")).toBe(true);
    expect(canUpload(maint, "app")).toBe(false);
    expect(canUpload(admin, "new")).toBe(true);
    expect(canUpload(token, "api")).toBe(true);
    expect(canUpload(token, "app")).toBe(false);
    expect(canView(token, "api")).toBe(false);
    expect(canUploadSomewhere(viewer)).toBe(false);
    expect(canUploadSomewhere(maint)).toBe(true);
  });

  it("shows only the projects one may view, and their solutions", () => {
    const projects = [
      { key: "app", solution: { id: "s1", name: "S1" } },
      { key: "api", solution: { id: "s1", name: "S1" } },
      { key: "web", solution: { id: "s2", name: "S2" } },
    ];
    const solutions = [
      { id: "s1", projects: ["app", "api"] },
      { id: "s2", projects: ["web"] },
      { id: "s3", projects: [] },
    ];
    const v = visible(viewer, projects, solutions);
    expect(v.projects.map((p) => p.key)).toEqual(["app"]);
    expect(v.solutions).toEqual([{ id: "s1", projects: ["app"] }]);
    expect(visible(admin, projects, solutions).solutions).toHaveLength(3);
    expect(visible(maint, projects, solutions).projects).toHaveLength(3);
  });
});

describe("server mode back end", () => {
  let dir: string;
  let q: QualisAuth;
  const url = "https://qualis.example.com";
  const post = (p: string, body: unknown, headers: Record<string, string> = {}) =>
    q.auth.handler(new Request(`${url}/api/auth${p}`, { method: "POST", headers: { "content-type": "application/json", origin: url, ...headers }, body: JSON.stringify(body) }));

  beforeAll(async () => {
    dir = mkdtempSync(path.join(os.tmpdir(), "qualis-auth-"));
    const config = readAuthConfig(
      { ...base, QUALIS_ADMIN_PASSWORD: "first-admin-password", QUALIS_ALLOWED_EMAIL_DOMAINS: "example.com", QUALIS_AUTH_DB: path.join(dir, "auth.sqlite") },
      dir,
    ) as ServerConfig;
    q = await createQualisAuth(config);
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("creates the first administrator from QUALIS_ADMIN_PASSWORD, and signs in", async () => {
    const res = await post("/sign-in/email", { email: "admin@example.com", password: "first-admin-password" });
    expect(res.status).toBe(200);
    const cookie = res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
    expect(cookie).toContain("qualis.session_token");
    const session = await q.auth.api.getSession({ headers: new Headers({ cookie }) });
    const principal = await q.principalOf(session!.user as unknown as { id: string; email: string; name: string; role: string });
    expect(principal).toMatchObject({ kind: "user", email: "admin@example.com", admin: true });
  });

  it("refuses self sign-up and wrong passwords, and logs both sign-ins", async () => {
    expect((await post("/sign-up/email", { email: "dev@example.com", password: "a-long-password", name: "dev" })).status).toBe(400);
    expect((await post("/sign-in/email", { email: "admin@example.com", password: "wrong-password!" })).status).toBe(401);
    const log = await q.auditLog();
    expect(log.map((e) => e.action)).toEqual(expect.arrayContaining(["sign-in", "sign-in.failed", "user.bootstrap"]));
    expect(log.find((e) => e.action === "sign-in")?.actor).toBe("admin@example.com");
  });

  it("adds people with project roles, only from the allowed domains", async () => {
    await expect(q.createUser({ email: "dev@evil.com", password: "a-long-password" })).rejects.toThrow(/cannot sign in/);
    const { id } = await q.createUser({ email: "Dev@Example.com", password: "a-long-password" });
    await q.setGrants(id, [{ project: "app", role: "maintainer" }]);
    const users = await q.users();
    const dev = users.find((u) => u.id === id)!;
    expect(dev).toMatchObject({ email: "dev@example.com", admin: false, grants: [{ project: "app", role: "maintainer" }], providers: ["credential"] });
    const res = await post("/sign-in/email", { email: "dev@example.com", password: "a-long-password" });
    expect(res.status).toBe(200);
    // Nobody makes themselves administrator through Better Auth's own routes.
    const cookie = res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
    expect((await post("/update-user", { name: "Dev", role: "admin" }, { cookie })).status).toBe(400);
    expect((await post("/update-user", { name: "Dev" }, { cookie })).status).toBe(200);
    expect((await q.users()).find((u) => u.id === id)).toMatchObject({ name: "Dev", admin: false });
    await q.deleteUser(id);
    expect((await q.users()).some((u) => u.id === id)).toBe(false);
  });

  it("verifies CI tokens by their hash, per project, until they expire", async () => {
    const { id, token } = await q.createToken({ name: "ci", project: "app", createdBy: "admin@example.com" });
    expect(token).toMatch(/^qls_/);
    expect(await q.principalOfToken(token)).toEqual({ kind: "token", id, name: "ci", project: "app" });
    expect(await q.principalOfToken(token + "x")).toBeNull();
    expect(await q.principalOfToken("Bearer nothing")).toBeNull();
    expect((await q.tokens())[0]).not.toHaveProperty("hash");
    expect((await q.tokens())[0]!.lastUsedAt).not.toBeNull();
    const expired = await q.createToken({ name: "old", project: "*", createdBy: "admin@example.com", days: -1 });
    expect(await q.principalOfToken(expired.token)).toBeNull();
    await q.deleteToken(id);
    expect(await q.principalOfToken(token)).toBeNull();
  });
});
