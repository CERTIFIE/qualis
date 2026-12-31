import { NextResponse, type NextRequest } from "next/server";
import { ContentSecurityPolicy } from "./lib/content-security-policy";
import { RequestGuard } from "./lib/request-guard";

// Refuses requests for unknown host names (DNS rebinding) and cross-site requests that change data (CSRF):
// see lib/request-guard.ts.
export function proxy(request: NextRequest) {
  const refused = RequestGuard.check(
    {
      method: request.method,
      host: request.headers.get("host"),
      origin: request.headers.get("origin"),
      secFetchSite: request.headers.get("sec-fetch-site"),
    },
    process.env.QUALIS_ALLOWED_HOSTS,
  );

  if (refused) {
    return new NextResponse(refused.message, {
      status: refused.status,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  // Next.js reads the policy of the request to give its scripts the nonce; the browser reads the response's.
  const policy = ContentSecurityPolicy.forNonce(ContentSecurityPolicy.nonce(), process.env.NODE_ENV === "development");
  const headers = new Headers(request.headers);

  headers.set("content-security-policy", policy);
  const response = NextResponse.next({ request: { headers } });

  response.headers.set("content-security-policy", policy);

  return response;
}

export const config = {
  // Every page and API route; not the build's static files.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
