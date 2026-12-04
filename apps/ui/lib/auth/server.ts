// The server-mode back end: Better Auth (sessions, OpenID Connect, GitHub, e-mail and password) on a SQLite file,
// plus Qualis' own tables in the same database: project roles, CI tokens and the audit log. Used only in server mode,
// and created once per process (see access.ts); tests create their own on a temporary file.

import { createHash, randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { APIError, betterAuth, type BetterAuthOptions, type BetterAuthPlugin } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";
import { getMigrations } from "better-auth/db/migration";
import { genericOAuth } from "better-auth/plugins";
import { emailAllowed, PROJECT_ROLES, type ProjectRole, type ServerConfig } from "./config";
import type { Grant, Principal } from "./roles";

export const COOKIE_PREFIX = "qualis";
const ADMIN = "admin";

/** Qualis' tables, created by the same migrations as Better Auth's own. */
const qualisTables = {
  id: "qualis",
  schema: {
    qualisGrant: {
      modelName: "qualis_grant",
      fields: {
        userId: { type: "string", required: true, references: { model: "user", field: "id", onDelete: "cascade" }, index: true },
        project: { type: "string", required: true },
        role: { type: "string", required: true },
        createdAt: { type: "date", required: true },
      },
    },
    qualisToken: {
      modelName: "qualis_token",
      fields: {
        name: { type: "string", required: true },
        hash: { type: "string", required: true, unique: true },
        project: { type: "string", required: true },
        createdBy: { type: "string", required: true },
        createdAt: { type: "date", required: true },
        lastUsedAt: { type: "date", required: false },
        expiresAt: { type: "date", required: false },
      },
    },
    qualisAudit: {
      modelName: "qualis_audit",
      fields: {
        at: { type: "date", required: true, index: true },
        actor: { type: "string", required: true },
        action: { type: "string", required: true },
        target: { type: "string", required: false },
        detail: { type: "string", required: false },
        ip: { type: "string", required: false },
      },
    },
  },
} satisfies BetterAuthPlugin;

export interface AuditEntry {
  id: string;
  at: Date;
  actor: string;
  action: string;
  target: string | null;
  detail: string | null;
  ip: string | null;
}

export interface TokenInfo {
  id: string;
  name: string;
  project: string;
  createdBy: string;
  createdAt: Date;
  lastUsedAt: Date | null;
  expiresAt: Date | null;
}

export interface UserInfo {
  id: string;
  email: string;
  name: string;
  admin: boolean;
  createdAt: Date;
  grants: Grant[];
  /** How the person signs in: "credential" (password), "oidc", "github". */
  providers: string[];
}

export const TOKEN_PREFIX = "qls_";
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

function buildOptions(config: ServerConfig, database: unknown, audit: (entry: Omit<AuditEntry, "id" | "at">) => Promise<void>): BetterAuthOptions {
  const plugins: BetterAuthPlugin[] = [qualisTables];
  if (config.oidc) {
    plugins.push(
      genericOAuth({
        config: [
          {
            providerId: "oidc",
            name: config.oidc.name,
            discoveryUrl: `${config.oidc.issuer}/.well-known/openid-configuration`,
            clientId: config.oidc.clientId,
            clientSecret: config.oidc.clientSecret,
            scopes: config.oidc.scopes,
            pkce: true,
          },
        ],
      }) as BetterAuthPlugin,
    );
  }
  return {
    appName: "Qualis",
    baseURL: config.publicUrl,
    basePath: "/api/auth",
    secret: config.secret,
    database: database as BetterAuthOptions["database"],
    trustedOrigins: [config.publicUrl],
    telemetry: { enabled: false },
    emailAndPassword: { enabled: config.methods.includes("password"), disableSignUp: true, minPasswordLength: 12 },
    ...(config.github && { socialProviders: { github: { clientId: config.github.clientId, clientSecret: config.github.clientSecret } } }),
    user: { additionalFields: { role: { type: "string", required: false, defaultValue: "user", input: false } } },
    account: { accountLinking: { enabled: true, trustedProviders: config.oidc ? ["oidc"] : [] } },
    advanced: { cookiePrefix: COOKIE_PREFIX },
    rateLimit: { enabled: true, window: 60, max: 100, customRules: { "/sign-in/email": { window: 60, max: 10 } } },
    plugins,
    databaseHooks: {
      user: {
        create: {
          // Only allowed e-mail domains get an account; administrators by QUALIS_ADMINS.
          before: async (user) => {
            const email = String(user.email ?? "").toLowerCase();
            if (!emailAllowed(config, email)) {
              await audit({ actor: email, action: "sign-in.refused", target: null, detail: "e-mail domain not allowed", ip: null });
              throw new APIError("FORBIDDEN", { message: "This e-mail address cannot sign in to Qualis." });
            }
            return { data: { ...user, email, role: config.admins.includes(email) ? ADMIN : "user" } };
          },
        },
      },
      session: {
        create: {
          after: async (session) => {
            await audit({ actor: session.userId, action: "sign-in", target: null, detail: session.userAgent ?? null, ip: session.ipAddress ?? null });
          },
        },
      },
    },
    hooks: {
      after: createAuthMiddleware(async (ctx) => {
        if (ctx.path === "/sign-in/email" && ctx.context.returned instanceof APIError) {
          const email = typeof ctx.body?.email === "string" ? ctx.body.email.toLowerCase().slice(0, 200) : "";
          await audit({ actor: email || "unknown", action: "sign-in.failed", target: null, detail: "wrong e-mail or password", ip: ctx.request?.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null });
        }
        if (ctx.path === "/sign-out") {
          const s = ctx.context.session;
          if (s) await audit({ actor: s.user.id, action: "sign-out", target: null, detail: null, ip: null });
        }
      }),
    },
  };
}

/** Creates the Better Auth instance and Qualis' tables, migrating the database. */
export async function createQualisAuth(config: ServerConfig) {
  if (config.database !== ":memory:") mkdirSync(path.dirname(config.database), { recursive: true });
  // Built into Node.js 22.13 and later: no native module to compile.
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(config.database);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");

  // The audit hook needs the adapter, which exists only once the instance does.
  let record: (entry: Omit<AuditEntry, "id" | "at">) => Promise<void> = async () => {};
  const options = buildOptions(config, db, (e) => record(e));
  const { runMigrations } = await getMigrations(options);
  await runMigrations();
  const auth = betterAuth(options);
  const ctx = await auth.$context;
  const adapter = ctx.adapter;

  /** Resolves user ids to e-mail addresses in the audit log (actors are written as ids by the session hook). */
  const emailOf = async (id: string): Promise<string> => {
    if (id.includes("@") || id.startsWith("token:")) return id;
    const user = await adapter.findOne<{ email: string }>({ model: "user", where: [{ field: "id", value: id }] });
    return user?.email ?? id;
  };

  record = async (entry) => {
    try {
      await adapter.create({ model: "qualisAudit", data: { ...entry, actor: await emailOf(entry.actor), at: new Date() } });
    } catch (error) {
      console.error("qualis: could not write the audit log:", (error as Error).message);
    }
  };

  const api = {
    auth,
    config,
    audit: record,

    async auditLog(limit = 200): Promise<AuditEntry[]> {
      return adapter.findMany<AuditEntry>({ model: "qualisAudit", sortBy: { field: "at", direction: "desc" }, limit });
    },

    /** Removes audit entries older than QUALIS_AUDIT_DAYS. */
    async pruneAudit(): Promise<void> {
      await adapter.deleteMany({ model: "qualisAudit", where: [{ field: "at", operator: "lt", value: new Date(Date.now() - config.auditDays * 86_400_000) }] });
    },

    async grantsOf(userId: string): Promise<Grant[]> {
      const rows = await adapter.findMany<{ project: string; role: string }>({ model: "qualisGrant", where: [{ field: "userId", value: userId }] });
      return rows.filter((r) => (PROJECT_ROLES as readonly string[]).includes(r.role)).map((r) => ({ project: r.project, role: r.role as ProjectRole }));
    },

    /** The principal of a signed-in person: administrator by role or by QUALIS_ADMINS, and their grants. */
    async principalOf(user: { id: string; email: string; name: string; role?: string | null }): Promise<Principal> {
      const email = user.email.toLowerCase();
      const grants = await this.grantsOf(user.id);
      if (config.defaultRole) grants.push({ project: "*", role: config.defaultRole });
      return { kind: "user", id: user.id, email, name: user.name, admin: user.role === ADMIN || config.admins.includes(email), grants };
    },

    async users(): Promise<UserInfo[]> {
      const users = await adapter.findMany<{ id: string; email: string; name: string; role?: string | null; createdAt: Date }>({ model: "user", sortBy: { field: "email", direction: "asc" } });
      const grants = await adapter.findMany<{ userId: string; project: string; role: string }>({ model: "qualisGrant" });
      const accounts = await adapter.findMany<{ userId: string; providerId: string }>({ model: "account" });
      return users.map((u) => ({
        id: u.id,
        email: u.email,
        name: u.name,
        admin: u.role === ADMIN || config.admins.includes(u.email.toLowerCase()),
        createdAt: u.createdAt,
        grants: grants.filter((g) => g.userId === u.id && (PROJECT_ROLES as readonly string[]).includes(g.role)).map((g) => ({ project: g.project, role: g.role as ProjectRole })),
        providers: [...new Set(accounts.filter((a) => a.userId === u.id).map((a) => a.providerId))],
      }));
    },

    /**
     * Adds a person before they first sign in, so that their roles can be set: with a password (e-mail and password
     * sign-in), or without one (they sign in with the identity provider, and the account is linked by e-mail).
     */
    async createUser(input: { email: string; name?: string; password?: string; admin?: boolean }): Promise<{ id: string }> {
      const email = input.email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new APIError("BAD_REQUEST", { message: "Not an e-mail address." });
      if (await ctx.internalAdapter.findUserByEmail(email)) throw new APIError("CONFLICT", { message: `${email} already has an account.` });
      if (input.password !== undefined) {
        if (!config.methods.includes("password")) throw new APIError("BAD_REQUEST", { message: "Password sign-in is not enabled (QUALIS_AUTH=password)." });
        if (input.password.length < 12) throw new APIError("BAD_REQUEST", { message: "The password must be at least 12 characters." });
      }
      const user = await ctx.internalAdapter.createUser({ email, name: input.name?.trim() || email.split("@")[0]!, emailVerified: input.password === undefined }, { method: "admin" });
      if (input.admin) await adapter.update({ model: "user", where: [{ field: "id", value: user.id }], update: { role: ADMIN } });
      if (input.password !== undefined) {
        await ctx.internalAdapter.linkAccount({ userId: user.id, providerId: "credential", accountId: user.id, password: await ctx.password.hash(input.password) });
      }
      return { id: user.id };
    },

    async setAdmin(userId: string, admin: boolean): Promise<boolean> {
      const user = await adapter.findOne({ model: "user", where: [{ field: "id", value: userId }] });
      if (!user) return false;
      await adapter.update({ model: "user", where: [{ field: "id", value: userId }], update: { role: admin ? ADMIN : "user" } });
      return true;
    },

    /** Deletes a person, their sessions and their roles. */
    async deleteUser(userId: string): Promise<boolean> {
      const user = await adapter.findOne({ model: "user", where: [{ field: "id", value: userId }] });
      if (!user) return false;
      await adapter.deleteMany({ model: "qualisGrant", where: [{ field: "userId", value: userId }] });
      await ctx.internalAdapter.deleteUser(userId);
      return true;
    },

    /** Replaces a person's project roles. */
    async setGrants(userId: string, grants: Grant[]): Promise<void> {
      await adapter.deleteMany({ model: "qualisGrant", where: [{ field: "userId", value: userId }] });
      const unique = new Map(grants.map((g) => [g.project, g]));
      for (const g of unique.values()) await adapter.create({ model: "qualisGrant", data: { userId, project: g.project, role: g.role, createdAt: new Date() } });
    },

    async tokens(): Promise<TokenInfo[]> {
      const rows = await adapter.findMany<TokenInfo & { hash: string }>({ model: "qualisToken", sortBy: { field: "createdAt", direction: "desc" } });
      return rows.map(({ hash: _hash, ...t }) => ({ ...t, lastUsedAt: t.lastUsedAt ?? null, expiresAt: t.expiresAt ?? null }));
    },

    /** A new CI token: the secret is returned once and only its SHA-256 is kept. */
    async createToken(input: { name: string; project: string; createdBy: string; days?: number | null }): Promise<{ id: string; token: string }> {
      const token = TOKEN_PREFIX + randomBytes(32).toString("base64url");
      const row = await adapter.create<Record<string, unknown>, { id: string }>({
        model: "qualisToken",
        data: { name: input.name, project: input.project, createdBy: input.createdBy, hash: hashToken(token), createdAt: new Date(), expiresAt: input.days ? new Date(Date.now() + input.days * 86_400_000) : null },
      });
      return { id: row.id, token };
    },

    async deleteToken(id: string): Promise<boolean> {
      const row = await adapter.findOne({ model: "qualisToken", where: [{ field: "id", value: id }] });
      if (!row) return false;
      await adapter.delete({ model: "qualisToken", where: [{ field: "id", value: id }] });
      return true;
    },

    /** The token principal of an `Authorization: Bearer qls_…` header, or null (unknown, malformed or expired). */
    async principalOfToken(token: string): Promise<Extract<Principal, { kind: "token" }> | null> {
      if (!token.startsWith(TOKEN_PREFIX) || token.length > 200) return null;
      const row = await adapter.findOne<{ id: string; name: string; project: string; expiresAt?: Date | null }>({ model: "qualisToken", where: [{ field: "hash", value: hashToken(token) }] });
      if (!row) return null;
      if (row.expiresAt && new Date(row.expiresAt).getTime() < Date.now()) return null;
      await adapter.update({ model: "qualisToken", where: [{ field: "id", value: row.id }], update: { lastUsedAt: new Date() } });
      return { kind: "token", id: row.id, name: row.name, project: row.project };
    },

    /** The first administrator's password account, from QUALIS_ADMIN_PASSWORD, when it does not exist yet. */
    async bootstrap(): Promise<void> {
      if (!config.adminPassword) return;
      const email = config.admins[0]!;
      const found = await ctx.internalAdapter.findUserByEmail(email, { includeAccounts: true });
      if (found?.accounts.some((a) => a.providerId === "credential")) return;
      if (found) {
        await ctx.internalAdapter.linkAccount({ userId: found.user.id, providerId: "credential", accountId: found.user.id, password: await ctx.password.hash(config.adminPassword) });
      } else {
        await this.createUser({ email, password: config.adminPassword, admin: true });
      }
      await record({ actor: "system", action: "user.bootstrap", target: email, detail: "QUALIS_ADMIN_PASSWORD", ip: null });
    },
  };
  await api.bootstrap();
  await api.pruneAudit();
  return api;
}

export type QualisAuth = Awaited<ReturnType<typeof createQualisAuth>>;
