// Server mode: the same UI, with sign-in, per-project roles and an audit log, for a shared installation (a server,
// a container, a cloud service). Without configuration the UI is what it always was: a local tool on 127.0.0.1 that
// trusts whoever can reach it. Server mode starts when QUALIS_AUTH names at least one way to sign in; everything it
// needs is read here from the environment, and checked once, so that a half-configured server refuses to start
// serving instead of serving without login.
//
//   QUALIS_AUTH                    oidc, github, password (comma-separated): the ways to sign in. Unset or "none": local mode
//   QUALIS_PUBLIC_URL              https://qualis.example.com, the address people open (sign-in callbacks, cookies)
//   QUALIS_AUTH_SECRET             at least 32 random characters: signs the session cookies (openssl rand -base64 32)
//   QUALIS_OIDC_ISSUER             the OpenID Connect issuer (Entra, Google, Okta, Keycloak, Auth0, Authentik, …)
//   QUALIS_OIDC_CLIENT_ID / QUALIS_OIDC_CLIENT_SECRET
//   QUALIS_OIDC_NAME               the label of the sign-in button (default "Single sign-on")
//   QUALIS_OIDC_SCOPES             default "openid email profile"
//   QUALIS_GITHUB_CLIENT_ID / QUALIS_GITHUB_CLIENT_SECRET   a GitHub OAuth app
//   QUALIS_ADMINS                  e-mail addresses of the administrators (comma-separated)
//   QUALIS_ADMIN_PASSWORD          with "password": creates the first administrator's account at start-up when missing
//   QUALIS_ALLOWED_EMAIL_DOMAINS   only people with these e-mail domains can sign in (comma-separated; default: anyone
//                                  the identity provider lets through, administrators always)
//   QUALIS_DEFAULT_ROLE            none (default), viewer or maintainer: the role every signed-in person has on every project
//   QUALIS_LOCAL_FOLDERS           off (default) or admin: whether administrators can import folders of the server's disk
//   QUALIS_AUTH_DB                 the SQLite file of accounts, roles, tokens and the audit log (default <data>/qualis-auth.sqlite)
//   QUALIS_AUDIT_DAYS              days the audit log is kept (default 365)

import path from "node:path";

/** The environment variables (process.env, or a plain object in tests). */
export type Env = Record<string, string | undefined>;

export const PROJECT_ROLES = ["viewer", "maintainer"] as const;
export type ProjectRole = (typeof PROJECT_ROLES)[number];

export type SignInMethod = "oidc" | "github" | "password";

export interface ServerConfig {
  mode: "server";
  publicUrl: string;
  secret: string;
  methods: SignInMethod[];
  oidc: { issuer: string; clientId: string; clientSecret: string; name: string; scopes: string[] } | null;
  github: { clientId: string; clientSecret: string } | null;
  admins: string[];
  adminPassword: string | null;
  allowedDomains: string[];
  defaultRole: ProjectRole | null;
  localFolders: boolean;
  database: string;
  auditDays: number;
}

export type AuthConfig = { mode: "local" } | ServerConfig;

export class AuthConfigError extends Error {
  constructor(readonly problems: string[]) {
    super(`Qualis server mode is not configured correctly:\n  - ${problems.join("\n  - ")}`);
  }
}

const list = (value: string | undefined) =>
  (value ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);

/** Whether QUALIS_AUTH asks for server mode at all (cheap: no validation). */
export function serverModeRequested(env: Env = process.env): boolean {
  const auth = (env.QUALIS_AUTH ?? "").trim().toLowerCase();
  return auth !== "" && auth !== "none" && auth !== "off";
}

/** Reads and checks the configuration; throws AuthConfigError listing every problem. */
export function readAuthConfig(env: Env = process.env, dataDir = env.QUALIS_DATA_DIR ?? "."): AuthConfig {
  if (!serverModeRequested(env)) return { mode: "local" };
  const problems: string[] = [];
  const methods: SignInMethod[] = [];
  for (const m of list(env.QUALIS_AUTH).map((m) => m.toLowerCase())) {
    if (m === "oidc" || m === "github" || m === "password") {
      if (!methods.includes(m)) methods.push(m);
    } else problems.push(`QUALIS_AUTH: unknown sign-in method "${m}" (use oidc, github and/or password)`);
  }

  let publicUrl = (env.QUALIS_PUBLIC_URL ?? "").trim().replace(/\/+$/, "");
  if (!publicUrl) problems.push("QUALIS_PUBLIC_URL is required: the address people open, e.g. https://qualis.example.com");
  else {
    try {
      const url = new URL(publicUrl);
      if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("protocol");
      if (url.protocol === "http:" && !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
        problems.push("QUALIS_PUBLIC_URL must use https (http is accepted only for localhost): session cookies would travel in clear text");
      }
      publicUrl = url.origin;
    } catch {
      problems.push(`QUALIS_PUBLIC_URL is not a valid http(s) address: "${publicUrl}"`);
    }
  }

  const secret = env.QUALIS_AUTH_SECRET ?? env.BETTER_AUTH_SECRET ?? "";
  if (secret.length < 32) problems.push("QUALIS_AUTH_SECRET must be at least 32 random characters (for example: openssl rand -base64 32)");

  let oidc: ServerConfig["oidc"] = null;
  if (methods.includes("oidc")) {
    const issuer = (env.QUALIS_OIDC_ISSUER ?? "").trim().replace(/\/+$/, "");
    const clientId = (env.QUALIS_OIDC_CLIENT_ID ?? "").trim();
    const clientSecret = env.QUALIS_OIDC_CLIENT_SECRET ?? "";
    if (!issuer) problems.push("QUALIS_OIDC_ISSUER is required with QUALIS_AUTH=oidc (e.g. https://login.microsoftonline.com/<tenant>/v2.0)");
    else if (!/^https:\/\//.test(issuer) && !/^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(issuer + "/")) problems.push("QUALIS_OIDC_ISSUER must be an https address");
    // Accounts are linked by e-mail: an issuer shared by many tenants would let another tenant claim an address.
    if (/login\.microsoftonline\.com\/(common|organizations|consumers)(\/|$)/i.test(issuer)) {
      problems.push("QUALIS_OIDC_ISSUER must name your Entra tenant (https://login.microsoftonline.com/<tenant-id>/v2.0), not common, organizations or consumers");
    }
    if (!clientId) problems.push("QUALIS_OIDC_CLIENT_ID is required with QUALIS_AUTH=oidc");
    if (!clientSecret) problems.push("QUALIS_OIDC_CLIENT_SECRET is required with QUALIS_AUTH=oidc");
    const scopes = list((env.QUALIS_OIDC_SCOPES ?? "openid email profile").replace(/\s+/g, ","));
    if (!scopes.includes("openid")) scopes.unshift("openid");
    oidc = { issuer, clientId, clientSecret, name: (env.QUALIS_OIDC_NAME ?? "").trim() || "Single sign-on", scopes };
  }

  let github: ServerConfig["github"] = null;
  if (methods.includes("github")) {
    const clientId = (env.QUALIS_GITHUB_CLIENT_ID ?? "").trim();
    const clientSecret = env.QUALIS_GITHUB_CLIENT_SECRET ?? "";
    if (!clientId || !clientSecret) problems.push("QUALIS_GITHUB_CLIENT_ID and QUALIS_GITHUB_CLIENT_SECRET are required with QUALIS_AUTH=github");
    github = { clientId, clientSecret };
  }

  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const admins = list(env.QUALIS_ADMINS).map((a) => a.toLowerCase());
  for (const a of admins) if (!email.test(a)) problems.push(`QUALIS_ADMINS: "${a}" is not an e-mail address`);
  if (!admins.length) problems.push("QUALIS_ADMINS is required: the e-mail address of at least one administrator");

  const adminPassword = env.QUALIS_ADMIN_PASSWORD ? env.QUALIS_ADMIN_PASSWORD : null;
  if (adminPassword !== null) {
    if (!methods.includes("password")) problems.push("QUALIS_ADMIN_PASSWORD is used only with QUALIS_AUTH=password");
    if (adminPassword.length < 12) problems.push("QUALIS_ADMIN_PASSWORD must be at least 12 characters");
  }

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
    publicUrl,
    secret,
    methods,
    oidc,
    github,
    admins,
    adminPassword,
    allowedDomains,
    defaultRole,
    localFolders: folders === "admin",
    database: path.resolve(/*turbopackIgnore: true*/ env.QUALIS_AUTH_DB ?? path.join(dataDir, "qualis-auth.sqlite")),
    auditDays,
  };
}

/** Whether someone with this e-mail address may sign in (administrators always may). */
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
