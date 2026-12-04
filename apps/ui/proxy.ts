import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";
import { AuthConfigError, readAuthConfig, type AuthConfig } from "./lib/auth/config";
import { checkRequest } from "./lib/request-guard";

// Every request passes here first.
// 1. Refuses requests for unknown host names (DNS rebinding) and cross-site requests that change data (CSRF): see
//    lib/request-guard.ts. In local mode and in server mode alike.
// 2. Server mode only: sends whoever has no session to the sign-in page (pages) or answers 401 (API). This is the
//    quick check on the cookie; pages and routes then check the session itself and the person's roles.

const PUBLIC = [/^\/login$/, /^\/api\/auth\//, /^\/api\/health$/, /^\/logo\.svg$/];

let cached: AuthConfig | AuthConfigError | undefined;
function currentConfig(): AuthConfig | AuthConfigError {
  if (!cached) {
    try {
      cached = readAuthConfig(process.env);
    } catch (error) {
      if (!(error instanceof AuthConfigError)) throw error;
      cached = error;
    }
  }
  return cached;
}

const text = (status: number, message: string) => new NextResponse(message, { status, headers: { "content-type": "text/plain; charset=utf-8" } });

export function proxy(request: NextRequest) {
  const auth = currentConfig();
  // A server whose sign-in is misconfigured serves nothing, rather than serving without login.
  if (auth instanceof AuthConfigError) {
    console.error(auth.message);
    return text(503, `${auth.message}\n`);
  }
  const allowedHosts = [process.env.QUALIS_ALLOWED_HOSTS, auth.mode === "server" ? new URL(auth.publicUrl).host : undefined].filter(Boolean).join(",");
  const refused = checkRequest(
    {
      method: request.method,
      host: request.headers.get("host"),
      origin: request.headers.get("origin"),
      secFetchSite: request.headers.get("sec-fetch-site"),
    },
    allowedHosts,
  );
  if (refused) return text(refused.status, refused.message);
  if (auth.mode === "local") return NextResponse.next();

  const { pathname, search } = request.nextUrl;
  if (PUBLIC.some((p) => p.test(pathname))) return NextResponse.next();
  if (getSessionCookie(request, { cookiePrefix: "qualis" })) return NextResponse.next();
  if (pathname.startsWith("/api/")) {
    // CI uploads carry a token instead of a session; the route checks it.
    if (pathname === "/api/uploads" && /^Bearer\s/i.test(request.headers.get("authorization") ?? "")) return NextResponse.next();
    return NextResponse.json({ status: "unauthorized", message: "Sign in first." }, { status: 401 });
  }
  const login = new URL("/login", auth.publicUrl);
  if (pathname !== "/") login.searchParams.set("next", pathname + search);
  return NextResponse.redirect(login);
}

export const config = {
  // Every page and API route; not the build's static files.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
