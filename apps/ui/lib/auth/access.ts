import "server-only";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { cache } from "react";
import { DATA_DIR } from "../data";
import { readAuthConfig, type AuthConfig } from "./config";
import { canUpload, canUploadSomewhere, canView, isAdmin, visible, type Principal } from "./roles";
import { createQualisAuth, type QualisAuth } from "./server";

// Who is asking, for pages (getAccess) and API routes (apiAccess). In local mode the answer is always "this
// computer", with every permission, as the UI always worked. In server mode it is the signed-in person (or, for
// uploads, a CI token), and every page and route checks what that person may see and change.

const globalAuth = globalThis as unknown as { __qualisAuthConfig?: AuthConfig; __qualisAuth?: Promise<QualisAuth> };

/** The configuration, read once; a wrong server-mode configuration throws on every request (fail closed). */
export function authConfig(): AuthConfig {
  globalAuth.__qualisAuthConfig ??= readAuthConfig(process.env, DATA_DIR);
  return globalAuth.__qualisAuthConfig;
}

export function serverMode(): boolean {
  return authConfig().mode === "server";
}

/** The server-mode back end, created (and its database migrated) on first use. */
export function qualisAuth(): Promise<QualisAuth> {
  const config = authConfig();
  if (config.mode !== "server") throw new Error("Qualis runs in local mode: there is no sign-in.");
  globalAuth.__qualisAuth ??= createQualisAuth(config).catch((error) => {
    globalAuth.__qualisAuth = undefined;
    throw error;
  });
  return globalAuth.__qualisAuth;
}

export interface Access {
  mode: "local" | "server";
  principal: Principal;
  user: { email: string; name: string } | null;
  admin: boolean;
  /** Import project / Import as solution: folders of the computer the UI runs on. */
  localFolders: boolean;
  /** "Read analysis" makes sense. */
  upload: boolean;
  canView(key: string): boolean;
  canUpload(key: string): boolean;
  visible: <P extends { key: string; solution: { id: string; name: string } | null }, S extends { projects: string[] }>(projects: P[], solutions: S[]) => { projects: P[]; solutions: S[] };
}

function accessOf(principal: Principal, localFolders: boolean): Access {
  const admin = isAdmin(principal);
  return {
    mode: principal.kind === "local" ? "local" : "server",
    principal,
    user: principal.kind === "user" ? { email: principal.email, name: principal.name } : null,
    admin,
    localFolders: principal.kind === "local" || (admin && localFolders),
    upload: canUploadSomewhere(principal),
    canView: (key) => canView(principal, key),
    canUpload: (key) => canUpload(principal, key),
    visible: (projects, solutions) => visible(principal, projects, solutions),
  };
}

const LOCAL: Access = accessOf({ kind: "local" }, true);

async function sessionPrincipal(h: Headers): Promise<Principal | null> {
  const q = await qualisAuth();
  const session = await q.auth.api.getSession({ headers: h });
  if (!session) return null;
  return q.principalOf(session.user as { id: string; email: string; name: string; role?: string | null });
}

/** For pages and layouts: the access of this request; null in server mode when nobody is signed in. */
export const getAccess = cache(async (): Promise<Access | null> => {
  const config = authConfig();
  if (config.mode === "local") return LOCAL;
  const principal = await sessionPrincipal(await headers());
  return principal ? accessOf(principal, config.localFolders) : null;
});

/** For pages: the access of the signed-in person, or a redirect to the sign-in page. */
export async function pageAccess(next = "/"): Promise<Access> {
  const access = await getAccess();
  if (!access) redirect(`/login?next=${encodeURIComponent(next)}`);
  return access;
}

/** For pages only administrators see. */
export async function adminPageAccess(next: string): Promise<Access> {
  const access = await pageAccess(next);
  // Local mode has no accounts to manage.
  if (!access.admin || access.mode === "local") notFound();
  return access;
}

/**
 * For API routes: the access of the request, or the response to send instead (401 without a session; with
 * `tokens`, an `Authorization: Bearer qls_…` CI token is accepted too).
 */
export async function apiAccess(request: Request, options: { tokens?: boolean } = {}): Promise<Access | NextResponse> {
  const config = authConfig();
  if (config.mode === "local") return LOCAL;
  const bearer = request.headers.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (bearer) {
    if (!options.tokens) return NextResponse.json({ status: "unauthorized", message: "This route does not accept tokens." }, { status: 401 });
    const token = await (await qualisAuth()).principalOfToken(bearer);
    if (!token) return NextResponse.json({ status: "unauthorized", message: "Unknown or expired token." }, { status: 401 });
    return accessOf(token, false);
  }
  const principal = await sessionPrincipal(request.headers);
  if (!principal) return NextResponse.json({ status: "unauthorized", message: "Sign in first." }, { status: 401 });
  return accessOf(principal, config.localFolders);
}

export function forbidden(message = "You do not have permission to do this."): NextResponse {
  return NextResponse.json({ status: "forbidden", message }, { status: 403 });
}

/** Writes an audit entry in server mode (local mode keeps no log: it has a single user). */
export async function audit(access: Access, action: string, target: string | null, detail: string | null = null, request?: Request): Promise<void> {
  if (access.mode === "local") return;
  const p = access.principal;
  const actor = p.kind === "user" ? p.email : p.kind === "token" ? `token:${p.name}` : "local";
  const ip = request?.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
  await (await qualisAuth()).audit({ actor, action, target, detail, ip });
}

/** For the administration routes: the administrator's access and the back end, or the response to send instead. */
export async function adminApi(request: Request): Promise<{ access: Access; q: QualisAuth } | NextResponse> {
  if (!serverMode()) return NextResponse.json({ status: "not-found", message: "Qualis runs in local mode: there are no accounts." }, { status: 404 });
  const access = await apiAccess(request);
  if (access instanceof NextResponse) return access;
  if (!access.admin) return forbidden("Only administrators manage access.");
  return { access, q: await qualisAuth() };
}

/** Better Auth's errors carry a status and a message meant for people. */
export function errorResponse(error: unknown): NextResponse {
  const e = error as { statusCode?: number; status?: number | string; message?: string; body?: { message?: string } };
  const status = typeof e.statusCode === "number" ? e.statusCode : 400;
  return NextResponse.json({ status: "error", message: e.body?.message ?? e.message ?? "Failed" }, { status: status >= 400 && status < 600 ? status : 400 });
}
