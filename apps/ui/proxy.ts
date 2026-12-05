import { NextResponse, type NextRequest } from "next/server";
import { checkRequest } from "./lib/request-guard";

// Refuses requests for unknown host names (DNS rebinding) and cross-site requests that change data (CSRF):
// see lib/request-guard.ts.
export function proxy(request: NextRequest) {
  const refused = checkRequest(
    {
      method: request.method,
      host: request.headers.get("host"),
      origin: request.headers.get("origin"),
      secFetchSite: request.headers.get("sec-fetch-site"),
    },
    process.env.QUALIS_ALLOWED_HOSTS,
  );

  if (refused) {
    return new NextResponse(refused.message, { status: refused.status, headers: { "content-type": "text/plain; charset=utf-8" } });
  }

  return NextResponse.next();
}

export const config = {
  // Every page and API route; not the build's static files.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
