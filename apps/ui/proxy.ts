import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";
import { AuthConfigError, dataDirOf, loginRequired, readAuthConfig, type AuthConfig } from "./lib/auth/config";
import { checkRequest } from "./lib/request-guard";

// Every request passes here first.
// 1. Refuses requests for unknown host names (DNS rebinding) and cross-site requests that change data (CSRF): see
//    lib/request-guard.ts. Always.
// 2. Once someone has an account (or QUALIS_AUTH asks for it): sends whoever has no session to the sign-in page
//    (pages) or answers 401 (API). This is the quick check on the cookie; pages and routes then check the session
//    itself and the person's roles.

const PUBLIC = [/^\/login$/, /^\/api\/auth\//, /^\/api\/cli\//, /^\/api\/health$/, /^\/logo\.svg$/];
const DATA_DIR = dataDirOf();

let cached: AuthConfig | AuthConfigError | undefined;
function currentConfig(): AuthConfig | AuthConfigError {
  if (!cached) {
    try {
      cached = readAuthConfig(process.env, DATA_DIR);
    } catch (error) {
      if (!(error instanceof AuthConfigError)) throw error;
      cached = error;
    }
  }
  return cached;
}

const text = (status: number, message: string) => new NextResponse(message, { status, headers: { "content-type": "text/plain; charset=utf-8" } });

export function proxy(request: NextRequest) {
  const login = loginRequired(process.env, DATA_DIR);
  const auth = currentConfig();
  // Sign-in is needed but misconfigured: nothing is served, rather than served without login.
  if (login && auth instanceof AuthConfigError) {
    console.error(auth.message);
    return text(503, `${auth.message}\n`);
  }
  const publicHost = !(auth instanceof AuthConfigError) && auth.mode === "server" ? new URL(auth.publicUrl).host : undefined;
  const refused = checkRequest(
    {
      method: request.method,
      host: request.headers.get("host"),
      origin: request.headers.get("origin"),
      secFetchSite: request.headers.get("sec-fetch-site"),
    },
    [process.env.QUALIS_ALLOWED_HOSTS, publicHost].filter(Boolean).join(","),
  );
  if (refused) return text(refused.status, refused.message);
  if (!login || auth instanceof AuthConfigError || auth.mode !== "server") return NextResponse.next();

  const { pathname, search } = request.nextUrl;
  if (PUBLIC.some((p) => p.test(pathname))) return NextResponse.next();
  if (getSessionCookie(request, { cookiePrefix: "qualis" })) return NextResponse.next();
  if (pathname.startsWith("/api/")) {
    // CI uploads carry a token, and `qualis-ui start` imports its folder with its own key: the routes check them.
    if (pathname === "/api/uploads" && /^Bearer\s/i.test(request.headers.get("authorization") ?? "")) return NextResponse.next();
    if (request.headers.get("x-qualis-cli-key")) return NextResponse.next();
    return NextResponse.json({ status: "unauthorized", message: "Sign in first." }, { status: 401 });
  }
  const to = new URL("/login", auth.publicUrl);
  if (pathname !== "/") to.searchParams.set("next", pathname + search);
  return NextResponse.redirect(to);
}

export const config = {
  // Every page and API route; not the build's static files.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
