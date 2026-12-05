import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AuthConfigError, emailAllowed, loginRequired, peopleCount, readAuthConfig, safeNext, writePeopleCount, type ServerConfig } from "../lib/auth/config";
import { canUpload, canUploadSomewhere, canView, roleOn, visible, type Principal } from "../lib/auth/roles";
import { createQualisAuth, type QualisAuth } from "../lib/auth/server";

const SECRET = "s".repeat(16) + "3cr3t-f0r-t3sts-0nly-!!";
const base = {
  QUALIS_PUBLIC_URL: "https://qualis.example.com/",
  QUALIS_AUTH_SECRET: SECRET,
  QUALIS_ADMINS: "Admin@Example.com",
};

describe("sign-in configuration", () => {
  let dir: string;
  beforeAll(() => {
    dir = mkdtempSync(path.join(os.tmpdir(), "qualis-config-"));
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("needs a login only once someone has an account, or when QUALIS_AUTH asks for it", () => {
    expect(loginRequired({ QUALIS_DATA_DIR: dir })).toBe(false);
    writePeopleCount(dir, 1);
    expect(loginRequired({ QUALIS_DATA_DIR: dir })).toBe(true);
    expect(loginRequired({ QUALIS_DATA_DIR: dir, QUALIS_AUTH: "off" })).toBe(false);
    writePeopleCount(dir, 0);
    expect(loginRequired({ QUALIS_DATA_DIR: dir })).toBe(false);
    expect(loginRequired({ QUALIS_DATA_DIR: dir, QUALIS_AUTH: "oidc" })).toBe(true);
  });

  it("signs in with e-mail links by default, and makes and keeps its own secret", () => {
    const c = readAuthConfig({}, dir) as ServerConfig;
    expect(c).toMatchObject({ mode: "server", forced: false, methods: ["magic-link"], publicUrl: "http://localhost:3000", mail: null, admins: [] });
    expect(c.secret.length).toBeGreaterThanOrEqual(32);
    expect((readAuthConfig({}, dir) as ServerConfig).secret).toBe(c.secret);
    expect(readAuthConfig({ QUALIS_AUTH: "off" }, dir)).toEqual({ mode: "off" });
  });

  it("reads single sign-on and mail settings", () => {
    const c = readAuthConfig({ ...base, QUALIS_OIDC_ISSUER: "https://login.example.com/tenant/v2.0/", QUALIS_OIDC_CLIENT_ID: "id", QUALIS_OIDC_CLIENT_SECRET: "x", QUALIS_DEFAULT_ROLE: "viewer", QUALIS_SMTP_URL: "smtp://u:p@mail.example.com:587" }, "/data") as ServerConfig;
    expect(c.publicUrl).toBe("https://qualis.example.com");
    expect(c.methods).toEqual(["magic-link", "oidc"]);
    expect(c.oidc).toMatchObject({ issuer: "https://login.example.com/tenant/v2.0", scopes: ["openid", "email", "profile"], name: "Single sign-on" });
    expect(c.mail).toEqual({ smtpUrl: "smtp://u:p@mail.example.com:587", resendKey: null, from: "Qualis <qualis@qualis.example.com>" });
    expect(c.admins).toEqual(["admin@example.com"]);
    expect(c.defaultRole).toBe("viewer");
    expect(c.database).toBe(path.resolve("/data/qualis-auth.sqlite"));
  });

  it("lists every problem instead of starting without login", () => {
    let error: unknown;
    try {
      readAuthConfig({ QUALIS_AUTH: "oidc,saml", QUALIS_PUBLIC_URL: "http://qualis.example.com", QUALIS_AUTH_SECRET: "short", QUALIS_SMTP_URL: "mail.example.com" }, dir);
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(AuthConfigError);
    const problems = (error as AuthConfigError).problems.join("\n");
    for (const word of ["saml", "https", "QUALIS_AUTH_SECRET", "QUALIS_OIDC_ISSUER", "QUALIS_OIDC_CLIENT_ID", "QUALIS_SMTP_URL"]) expect(problems).toContain(word);
  });

  it("refuses a multi-tenant Entra issuer, whose users could claim any e-mail address", () => {
    expect(() => readAuthConfig({ ...base, QUALIS_AUTH: "oidc", QUALIS_OIDC_ISSUER: "https://login.microsoftonline.com/common/v2.0", QUALIS_OIDC_CLIENT_ID: "a", QUALIS_OIDC_CLIENT_SECRET: "b" }, dir)).toThrow(/tenant/);
  });

  it("allows http only for localhost, or on a trusted network with QUALIS_ALLOW_HTTP", () => {
    expect(() => readAuthConfig({ ...base, QUALIS_PUBLIC_URL: "http://192.168.1.10:3030" }, dir)).toThrow(/https/);
    expect(readAuthConfig({ ...base, QUALIS_PUBLIC_URL: "http://192.168.1.10:3030", QUALIS_ALLOW_HTTP: "1" }, dir).mode).toBe("server");
  });

  it("restricts single sign-on to the allowed e-mail domains, administrators always", () => {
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

describe("QUALIS_ADMINS", () => {
  it("gives the listed administrators access from the start, so a container needs no qualis-ui add", async () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "qualis-admins-"));
    try {
      const config = readAuthConfig({ ...base, QUALIS_ADMINS: "boss@example.com", QUALIS_AUTH_DB: path.join(dir, "auth.sqlite") }, dir) as ServerConfig;
      const q = await createQualisAuth(config, { send: async () => {} });
      expect(await q.users()).toMatchObject([{ email: "boss@example.com", admin: true }]);
      expect(peopleCount(dir)).toBe(1);
      await createQualisAuth(config, { send: async () => {} });
      expect(await q.users()).toHaveLength(1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("sign-in back end", () => {
  let dir: string;
  let q: QualisAuth;
  const sent: Array<{ to: string; url: string }> = [];
  const url = "https://qualis.example.com";
  const post = (p: string, body: unknown, headers: Record<string, string> = {}) =>
    q.auth.handler(new Request(`${url}/api/auth${p}`, { method: "POST", headers: { "content-type": "application/json", origin: url, ...headers }, body: JSON.stringify(body) }));
  const cookieOf = (res: Response) => res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");

  /** Asks for a link and follows it, as a browser would; returns the session cookie. */
  async function signIn(email: string): Promise<string> {
    sent.length = 0;
    expect((await post("/sign-in/magic-link", { email, callbackURL: "/" })).status).toBe(200);
    expect(sent).toHaveLength(1);
    const res = await q.auth.handler(new Request(sent[0]!.url, { headers: { origin: url } }));
    expect(res.status).toBe(302);
    return cookieOf(res);
  }

  beforeAll(async () => {
    dir = mkdtempSync(path.join(os.tmpdir(), "qualis-auth-"));
    const config = readAuthConfig({ ...base, QUALIS_ADMINS: "", QUALIS_ALLOWED_EMAIL_DOMAINS: "example.com", QUALIS_AUTH_DB: path.join(dir, "auth.sqlite") }, dir) as ServerConfig;
    q = await createQualisAuth(config, { send: async (m) => void sent.push(m) });
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("makes the first person added an administrator, and turns the login on", async () => {
    expect(peopleCount(dir)).toBe(0);
    const added = await q.addFromCli({ email: "Admin@Example.com" });
    expect(added).toMatchObject({ status: "created", email: "admin@example.com", admin: true });
    expect(peopleCount(dir)).toBe(1);
    const second = await q.addFromCli({ email: "dev@example.com", grant: { project: "app", role: "viewer" } });
    expect(second).toMatchObject({ admin: false, grants: [{ project: "app", role: "viewer" }] });
    expect(peopleCount(dir)).toBe(2);
  });

  it("signs in with a link sent by e-mail, only for people who have an account", async () => {
    const cookie = await signIn("admin@example.com");
    expect(cookie).toContain("qualis.session_token");
    const session = await q.auth.api.getSession({ headers: new Headers({ cookie }) });
    expect(await q.principalOf(session!.user as unknown as { id: string; email: string; name: string; role: string })).toMatchObject({ kind: "user", email: "admin@example.com", admin: true });
    sent.length = 0;
    // Same answer for an unknown address, but no e-mail and no account.
    expect((await post("/sign-in/magic-link", { email: "stranger@example.com", callbackURL: "/" })).status).toBe(200);
    expect(sent).toHaveLength(0);
    expect((await q.users()).some((u) => u.email === "stranger@example.com")).toBe(false);
    const log = await q.auditLog();
    expect(log.map((e) => e.action)).toEqual(expect.arrayContaining(["sign-in", "sign-in.link", "sign-in.refused", "user.create"]));
  });

  it("does not let anyone make themselves administrator", async () => {
    const cookie = await signIn("dev@example.com");
    expect((await post("/update-user", { name: "Dev", role: "admin" }, { cookie })).status).toBe(400);
    expect((await post("/update-user", { name: "Dev" }, { cookie })).status).toBe(200);
    expect((await q.users()).find((u) => u.email === "dev@example.com")).toMatchObject({ name: "Dev", admin: false });
  });

  it("adds people only from the allowed domains", async () => {
    await expect(q.createUser({ email: "dev@evil.com" })).rejects.toThrow(/cannot sign in/);
  });

  it("keeps the last administrator and the last person unless forced", async () => {
    expect(await q.removeFromCli("admin@example.com")).toMatchObject({ status: "last-admin" });
    expect(await q.removeFromCli("dev@example.com")).toMatchObject({ status: "removed", left: 1 });
    expect(await q.removeFromCli("admin@example.com")).toMatchObject({ status: "last-person" });
    expect(await q.removeFromCli("nobody@example.com")).toMatchObject({ status: "not-found" });
    expect(await q.removeFromCli("admin@example.com", true)).toMatchObject({ status: "removed", left: 0 });
    expect(peopleCount(dir)).toBe(0);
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
