// Sign-in for Qualis UI. Without people, the UI is what it always was: a local tool that trusts whoever can reach it.
// As soon as one person is added (`qualis-ui add you@example.com`), every page needs a sign-in: by default a link
// sent by e-mail (magic link), optionally single sign-on. People are kept in a SQLite file in the data folder, next
// to their project roles, the CI tokens and the audit log.
//
//   QUALIS_AUTH                    unset: login when there is at least one person (the default). "off": never (the
//                                  UI trusts whoever reaches it). magic-link, oidc, github (comma-separated): always,
//                                  with these ways to sign in
//   QUALIS_PUBLIC_URL              the address people open, e.g. https://qualis.example.com (the links in the e-mails);
//                                  `qualis-ui start` sets it from --url, or from --address and --port
//   QUALIS_AUTH_SECRET             signs the session cookies; default: made once and kept in <data>/server.json
//   QUALIS_SMTP_URL                smtp(s)://user:password@host:port, to send the sign-in links; or
//   QUALIS_RESEND_API_KEY          a Resend API key. Without either, the link is printed in the server's terminal
//   QUALIS_MAIL_FROM               the sender (default: Qualis <qualis@<host of the public URL>>)
//   QUALIS_OIDC_ISSUER / QUALIS_OIDC_CLIENT_ID / QUALIS_OIDC_CLIENT_SECRET   single sign-on (Entra, Google, Okta, …)
//   QUALIS_OIDC_NAME               the label of its button (default "Single sign-on"); QUALIS_OIDC_SCOPES
//   QUALIS_GITHUB_CLIENT_ID / QUALIS_GITHUB_CLIENT_SECRET   sign-in with GitHub
//   QUALIS_ADMINS                  e-mail addresses that are always administrators (optional: the first person added
//                                  becomes one)
//   QUALIS_ALLOWED_EMAIL_DOMAINS   only these domains can sign in with single sign-on or GitHub (administrators always)
//   QUALIS_DEFAULT_ROLE            none (default), viewer or maintainer: everyone's role on every project
//   QUALIS_LOCAL_FOLDERS           off (default) or admin: whether administrators can import folders of the server
//   QUALIS_ALLOW_HTTP              1: accept an http public URL that is not localhost (a trusted network)
//   QUALIS_AUTH_DB                 the SQLite file (default <data>/qualis-auth.sqlite)
//   QUALIS_AUDIT_DAYS              days the audit log is kept (default 365)

import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

/** The environment variables (process.env, or a plain object in tests). */
export type Env = Record<string, string | undefined>;

export const PROJECT_ROLES = ["viewer", "maintainer"] as const;
export type ProjectRole = (typeof PROJECT_ROLES)[number];

export type SignInMethod = "magic-link" | "oidc" | "github";

export interface MailConfig {
  smtpUrl: string | null;
  resendKey: string | null;
  from: string;
}

export interface ServerConfig {
  mode: "server";
  /** Login always on (QUALIS_AUTH names the methods), not only when there are people. */
  forced: boolean;
  publicUrl: string;
  secret: string;
  methods: SignInMethod[];
  oidc: { issuer: string; clientId: string; clientSecret: string; name: string; scopes: string[] } | null;
  github: { clientId: string; clientSecret: string } | null;
  /** Null: the sign-in links are printed in the server's terminal. */
  mail: MailConfig | null;
  admins: string[];
  allowedDomains: string[];
  defaultRole: ProjectRole | null;
  localFolders: boolean;
  dataDir: string;
  database: string;
  auditDays: number;
}

/** "off": QUALIS_AUTH=off, the UI never asks for a login. */
export type AuthConfig = { mode: "off" } | ServerConfig;

export class AuthConfigError extends Error {
  constructor(readonly problems: string[]) {
    super(`Qualis sign-in is not configured correctly:\n  - ${problems.join("\n  - ")}`);
  }
}

const list = (value: string | undefined) =>
  (value ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);

const authSetting = (env: Env) => (env.QUALIS_AUTH ?? "").trim().toLowerCase();

/** QUALIS_AUTH=off: never a login, whoever was added. */
export function loginOff(env: Env = process.env): boolean {
  return ["off", "none"].includes(authSetting(env));
}

/** QUALIS_AUTH names sign-in methods: login always on. */
export function loginForced(env: Env = process.env): boolean {
  const auth = authSetting(env);
  return auth !== "" && !loginOff(env);
}

/** The data folder: QUALIS_DATA_DIR, by default ~/.qualis-ui (as lib/data.ts). */
export function dataDirOf(env: Env = process.env): string {
  return path.resolve(/*turbopackIgnore: true*/ env.QUALIS_DATA_DIR ?? path.join(os.homedir(), ".qualis-ui"));
}

/** The file that says how many people have an account (written by the server, read on every request). */
export function stateFile(dataDir: string): string {
  return path.join(dataDir, "auth-state.json");
}

let stateCache: { file: string; mtimeMs: number; users: number } | undefined;

/** How many people have an account, from <data>/auth-state.json (0 when there is none). Cheap: cached by mtime. */
export function peopleCount(dataDir: string): number {
  const file = stateFile(dataDir);
  let mtimeMs: number;
  try {
    mtimeMs = statSync(file).mtimeMs;
  } catch {
    return 0;
  }
  if (stateCache?.file === file && stateCache.mtimeMs === mtimeMs) return stateCache.users;
  let users = 0;
  try {
    users = Number((JSON.parse(readFileSync(file, "utf8")) as { users?: unknown }).users) || 0;
  } catch {
    // being written: count it as before
    return stateCache?.file === file ? stateCache.users : 1;
  }
  stateCache = { file, mtimeMs, users };
  return users;
}

export function writePeopleCount(dataDir: string, users: number): void {
  mkdirSync(dataDir, { recursive: true });
  const file = stateFile(dataDir);
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify({ users }) + "\n");
  // rename: readers never see half a file
  renameSync(tmp, file);
}

/** Whether this request needs a signed-in person. */
export function loginRequired(env: Env = process.env, dataDir = dataDirOf(env)): boolean {
  if (loginOff(env)) return false;
  return loginForced(env) || peopleCount(dataDir) > 0;
}

/** The secret that signs the cookies: QUALIS_AUTH_SECRET, or one made once and kept in <data>/server.json. */
function secretOf(env: Env, dataDir: string): string {
  const own = env.QUALIS_AUTH_SECRET ?? env.BETTER_AUTH_SECRET;
  if (own) return own;
  const file = path.join(dataDir, "server.json");
  try {
    const saved = JSON.parse(readFileSync(file, "utf8")) as { secret?: unknown };
    if (typeof saved.secret === "string" && saved.secret.length >= 32) return saved.secret;
  } catch {
    // first time
  }
  const secret = randomBytes(32).toString("base64url");
  mkdirSync(dataDir, { recursive: true });
  writeFileSync(file, JSON.stringify({ secret }, null, 2) + "\n", { mode: 0o600 });
  return secret;
}

/** Reads and checks the configuration; throws AuthConfigError listing every problem. */
export function readAuthConfig(env: Env = process.env, dataDir = dataDirOf(env)): AuthConfig {
  if (loginOff(env)) return { mode: "off" };
  const problems: string[] = [];
  const forced = loginForced(env);
  const methods: SignInMethod[] = [];
  if (forced) {
    for (const m of list(env.QUALIS_AUTH).map((m) => m.toLowerCase())) {
      if (m === "magic-link" || m === "oidc" || m === "github") {
        if (!methods.includes(m)) methods.push(m);
      } else problems.push(`QUALIS_AUTH: unknown sign-in method "${m}" (use magic-link, oidc and/or github, or off)`);
    }
  } else {
    methods.push("magic-link");
    if (env.QUALIS_OIDC_ISSUER) methods.push("oidc");
    if (env.QUALIS_GITHUB_CLIENT_ID) methods.push("github");
  }

  let publicUrl = (env.QUALIS_PUBLIC_URL ?? `http://localhost:${env.PORT ?? 3000}`).trim().replace(/\/+$/, "");
  try {
    const url = new URL(publicUrl);
    if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("protocol");
    if (url.protocol === "http:" && !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) && env.QUALIS_ALLOW_HTTP !== "1") {
      problems.push("QUALIS_PUBLIC_URL must use https (http only for localhost, or with QUALIS_ALLOW_HTTP=1 on a trusted network): session cookies would travel in clear text");
    }
    publicUrl = url.origin;
  } catch {
    problems.push(`QUALIS_PUBLIC_URL is not a valid http(s) address: "${publicUrl}"`);
  }

  const secret = secretOf(env, dataDir);
  if (secret.length < 32) problems.push("QUALIS_AUTH_SECRET must be at least 32 random characters (for example: openssl rand -base64 32)");

  let oidc: ServerConfig["oidc"] = null;
  if (methods.includes("oidc")) {
    const issuer = (env.QUALIS_OIDC_ISSUER ?? "").trim().replace(/\/+$/, "");
    const clientId = (env.QUALIS_OIDC_CLIENT_ID ?? "").trim();
    const clientSecret = env.QUALIS_OIDC_CLIENT_SECRET ?? "";
    if (!issuer) problems.push("QUALIS_OIDC_ISSUER is required for single sign-on (e.g. https://login.microsoftonline.com/<tenant>/v2.0)");
    else if (!/^https:\/\//.test(issuer) && !/^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(issuer + "/")) problems.push("QUALIS_OIDC_ISSUER must be an https address");
    // Accounts are linked by e-mail: an issuer shared by many tenants would let another tenant claim an address.
    if (/login\.microsoftonline\.com\/(common|organizations|consumers)(\/|$)/i.test(issuer)) {
      problems.push("QUALIS_OIDC_ISSUER must name your Entra tenant (https://login.microsoftonline.com/<tenant-id>/v2.0), not common, organizations or consumers");
    }
    if (!clientId) problems.push("QUALIS_OIDC_CLIENT_ID is required for single sign-on");
    if (!clientSecret) problems.push("QUALIS_OIDC_CLIENT_SECRET is required for single sign-on");
    const scopes = list((env.QUALIS_OIDC_SCOPES ?? "openid email profile").replace(/\s+/g, ","));
    if (!scopes.includes("openid")) scopes.unshift("openid");
    oidc = { issuer, clientId, clientSecret, name: (env.QUALIS_OIDC_NAME ?? "").trim() || "Single sign-on", scopes };
  }

  let github: ServerConfig["github"] = null;
  if (methods.includes("github")) {
    const clientId = (env.QUALIS_GITHUB_CLIENT_ID ?? "").trim();
    const clientSecret = env.QUALIS_GITHUB_CLIENT_SECRET ?? "";
    if (!clientId || !clientSecret) problems.push("QUALIS_GITHUB_CLIENT_ID and QUALIS_GITHUB_CLIENT_SECRET are required for sign-in with GitHub");
    github = { clientId, clientSecret };
  }

  const smtpUrl = env.QUALIS_SMTP_URL?.trim() || null;
  const resendKey = env.QUALIS_RESEND_API_KEY?.trim() || null;
  if (smtpUrl && !/^smtps?:\/\//.test(smtpUrl)) problems.push("QUALIS_SMTP_URL must look like smtp://user:password@host:587 or smtps://user:password@host:465");
  let host = "localhost";
  try {
    host = new URL(publicUrl).hostname;
  } catch {
    // reported above
  }
  const mail: MailConfig | null = smtpUrl || resendKey ? { smtpUrl, resendKey, from: env.QUALIS_MAIL_FROM?.trim() || `Qualis <qualis@${host.includes(".") && !/^\d/.test(host) ? host : "localhost"}>` } : null;

  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const admins = list(env.QUALIS_ADMINS).map((a) => a.toLowerCase());
  for (const a of admins) if (!email.test(a)) problems.push(`QUALIS_ADMINS: "${a}" is not an e-mail address`);

  const allowedDomains = list(env.QUALIS_ALLOWED_EMAIL_DOMAINS).map((d) => d.toLowerCase().replace(/^@/, ""));

  const role = (env.QUALIS_DEFAULT_ROLE ?? "none").trim().toLowerCase();
  let defaultRole: ProjectRole | null = null;
  if ((PROJECT_ROLES as readonly string[]).includes(role)) defaultRole = role as ProjectRole;
  else if (role !== "none" && role !== "") problems.push(`QUALIS_DEFAULT_ROLE must be none, viewer or maintainer, not "${role}"`);

  const folders = (env.QUALIS_LOCAL_FOLDERS ?? "off").trim().toLowerCase();
  if (!["off", "admin", ""].includes(folders)) problems.push(`QUALIS_LOCAL_FOLDERS must be off or admin, not "${folders}"`);

  const auditDays = Number(env.QUALIS_AUDIT_DAYS ?? 365);
  if (!Number.isFinite(auditDays) || auditDays < 1) problems.push("QUALIS_AUDIT_DAYS must be a number of days, 1 or more");

  if (!methods.length && !problems.length) problems.push("QUALIS_AUTH names no sign-in method");
  if (problems.length) throw new AuthConfigError(problems);
  return {
    mode: "server",
    forced,
    publicUrl,
    secret,
    methods,
    oidc,
    github,
    mail,
    admins,
    allowedDomains,
    defaultRole,
    localFolders: folders === "admin",
    dataDir: path.resolve(/*turbopackIgnore: true*/ dataDir),
    database: path.resolve(/*turbopackIgnore: true*/ env.QUALIS_AUTH_DB ?? path.join(dataDir, "qualis-auth.sqlite")),
    auditDays,
  };
}

/** Whether someone with this e-mail address may sign in with single sign-on or GitHub (administrators always may). */
export function emailAllowed(config: Pick<ServerConfig, "admins" | "allowedDomains">, email: string): boolean {
  const e = email.trim().toLowerCase();
  if (config.admins.includes(e)) return true;
  if (!config.allowedDomains.length) return true;
  const domain = e.slice(e.lastIndexOf("@") + 1);
  return config.allowedDomains.includes(domain);
}

/** A path after sign-in: only paths of this site (no scheme, no `//host`, no backslashes). */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return "/";
  return next;
}
