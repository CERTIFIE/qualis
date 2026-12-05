// The sign-in back end: Better Auth (sessions, sign-in links by e-mail, OpenID Connect, GitHub) on a SQLite file,
// plus Qualis' own tables in the same database: project roles, CI tokens and the audit log. Used only in server mode,
// and created once per process (see access.ts); tests create their own on a temporary file.

import { createHash, randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { APIError, betterAuth, type BetterAuthOptions, type BetterAuthPlugin } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";
import { getMigrations } from "better-auth/db/migration";
import { genericOAuth, magicLink } from "better-auth/plugins";
import { emailAllowed, PROJECT_ROLES, writePeopleCount, type ProjectRole, type ServerConfig } from "./config";
import { sendSignInMail, type SignInMail } from "./mail";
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
  /** The single sign-on accounts linked to the person: "oidc", "github" (e-mail links need none). */
  providers: string[];
}

export const TOKEN_PREFIX = "qls_";
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

interface Hooks {
  audit: (entry: Omit<AuditEntry, "id" | "at">) => Promise<void>;
  /** Whether someone with this address has an account (only they get a sign-in link). */
  known: (email: string) => Promise<boolean>;
  send: (mail: SignInMail) => Promise<void>;
  changed: () => Promise<void>;
}

function buildOptions(config: ServerConfig, database: unknown, hooks: Hooks): BetterAuthOptions {
  const { audit } = hooks;
  const plugins: BetterAuthPlugin[] = [qualisTables];
  if (config.methods.includes("magic-link")) {
    plugins.push(
      magicLink({
        // Only people an administrator added get a link; the answer is the same for anyone else.
        disableSignUp: true,
        expiresIn: 15 * 60,
        sendMagicLink: async ({ email, url }) => {
          const address = email.toLowerCase();
          if (!(await hooks.known(address))) {
            await audit({ actor: address, action: "sign-in.refused", target: null, detail: "no account", ip: null });
            return;
          }
          try {
            await hooks.send({ to: address, url, site: new URL(config.publicUrl).host });
            await audit({ actor: address, action: "sign-in.link", target: null, detail: config.mail ? "sent by e-mail" : "printed in the server's terminal", ip: null });
          } catch (error) {
            await audit({ actor: address, action: "sign-in.link-failed", target: null, detail: (error as Error).message.slice(0, 200), ip: null });
            throw new APIError("INTERNAL_SERVER_ERROR", { message: "The sign-in e-mail could not be sent: check the mail settings of the server." });
          }
        },
      }) as BetterAuthPlugin,
    );
  }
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
    ...(config.github && { socialProviders: { github: { clientId: config.github.clientId, clientSecret: config.github.clientSecret } } }),
    user: { additionalFields: { role: { type: "string", required: false, defaultValue: "user", input: false } } },
    account: { accountLinking: { enabled: true, trustedProviders: config.oidc ? ["oidc"] : [] } },
    advanced: { cookiePrefix: COOKIE_PREFIX },
    rateLimit: { enabled: true, window: 60, max: 100, customRules: { "/sign-in/magic-link": { window: 60, max: 5 }, "/magic-link/verify": { window: 60, max: 20 } } },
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
          after: async () => hooks.changed(),
        },
        delete: { after: async () => hooks.changed() },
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
        if (ctx.path === "/magic-link/verify" && ctx.context.returned instanceof APIError) {
          await audit({ actor: "unknown", action: "sign-in.failed", target: null, detail: "invalid or expired sign-in link", ip: ctx.request?.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null });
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
export async function createQualisAuth(config: ServerConfig, options: { send?: (mail: SignInMail) => Promise<void> } = {}) {
  if (config.database !== ":memory:") mkdirSync(path.dirname(config.database), { recursive: true });
  // Built into Node.js 22.13 and later: no native module to compile.
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(config.database);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");

  // The audit hook needs the adapter, which exists only once the instance does.
  let record: (entry: Omit<AuditEntry, "id" | "at">) => Promise<void> = async () => {};
  let changed: () => Promise<void> = async () => {};
  let known: (email: string) => Promise<boolean> = async () => false;
  const authOptions = buildOptions(config, db, {
    audit: (e) => record(e),
    known: (e) => known(e),
    send: options.send ?? ((m) => sendSignInMail(config.mail, m)),
    changed: () => changed(),
  });
  const { runMigrations } = await getMigrations(authOptions);
  await runMigrations();
  const auth = betterAuth(authOptions);
  const ctx = await auth.$context;
  const adapter = ctx.adapter;

  /** Resolves user ids to e-mail addresses in the audit log (actors are written as ids by the session hook). */
  const emailOf = async (id: string): Promise<string> => {
    if (id.includes("@") || id.startsWith("token:")) return id;
    const user = await adapter.findOne<{ email: string }>({ model: "user", where: [{ field: "id", value: id }] });
    return user?.email ?? id;
  };

  known = async (email) => Boolean(await adapter.findOne({ model: "user", where: [{ field: "email", value: email }] }));
  // The proxy reads the number of people from a file: with none, the UI needs no login.
  changed = async () => writePeopleCount(config.dataDir, await adapter.count({ model: "user" }));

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
     * Adds a person: they sign in with a link sent to their address, or with single sign-on (linked by e-mail).
     */
    async createUser(input: { email: string; name?: string; admin?: boolean }): Promise<{ id: string }> {
      const email = input.email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new APIError("BAD_REQUEST", { message: "Not an e-mail address." });
      if (await ctx.internalAdapter.findUserByEmail(email)) throw new APIError("CONFLICT", { message: `${email} already has an account.` });
      const user = await ctx.internalAdapter.createUser({ email, name: input.name?.trim() || email.split("@")[0]!, emailVerified: true }, { method: "admin" });
      if (input.admin) await adapter.update({ model: "user", where: [{ field: "id", value: user.id }], update: { role: ADMIN } });
      return { id: user.id };
    },

    /**
     * `qualis-ui add`: adds a person, or updates one that exists (administrator, one more role). The first person
     * on a server without administrators becomes one.
     */
    async addFromCli(input: { email: string; name?: string; admin?: boolean; grant?: Grant | null }): Promise<{ status: "created" | "updated"; email: string; admin: boolean; grants: Grant[] }> {
      const email = input.email.trim().toLowerCase();
      const users = await this.users();
      const admin = Boolean(input.admin) || (!config.admins.length && !users.some((u) => u.admin));
      const existing = users.find((u) => u.email === email);
      let id: string;
      if (!existing) ({ id } = await this.createUser({ email, ...(input.name && { name: input.name }), admin }));
      else {
        id = existing.id;
        if (admin && !existing.admin) await this.setAdmin(id, true);
      }
      if (input.grant) {
        const current = await this.grantsOf(id);
        await this.setGrants(id, [...current.filter((g) => g.project !== input.grant!.project), input.grant]);
      }
      const after = (await this.users()).find((u) => u.id === id)!;
      await record({ actor: "qualis-ui add", action: existing ? "user.update" : "user.create", target: email, detail: [after.admin ? "admin" : null, ...after.grants.map((g) => `${g.project}:${g.role}`)].filter(Boolean).join(", ") || null, ip: null });
      return { status: existing ? "updated" : "created", email, admin: after.admin, grants: after.grants };
    },

    /**
     * `qualis-ui remove`: refuses to remove the last person (that turns the login off) or the last administrator,
     * unless `force`.
     */
    async removeFromCli(emailInput: string, force = false): Promise<{ status: "removed" | "not-found" | "last-person" | "last-admin"; left: number }> {
      const email = emailInput.trim().toLowerCase();
      const users = await this.users();
      const user = users.find((u) => u.email === email);
      if (!user) return { status: "not-found", left: users.length };
      if (!force && users.length === 1) return { status: "last-person", left: 1 };
      if (!force && user.admin && !config.admins.includes(email) && users.filter((u) => u.admin).length === 1) return { status: "last-admin", left: users.length };
      await this.deleteUser(user.id);
      await record({ actor: "qualis-ui remove", action: "user.delete", target: email, detail: force ? "--force" : null, ip: null });
      return { status: "removed", left: users.length - 1 };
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

  };
  // QUALIS_ADMINS have access from the start (a server without a terminal, such as a container, has no `qualis-ui add`).
  for (const email of config.admins) {
    if (!(await ctx.internalAdapter.findUserByEmail(email))) await api.createUser({ email, admin: true });
  }
  await changed();
  await api.pruneAudit();
  return api;
}

export type QualisAuth = Awaited<ReturnType<typeof createQualisAuth>>;
