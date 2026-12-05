import { NextResponse, type NextRequest } from "next/server";
import { createTranslator } from "next-intl";
import { LOCALE_COOKIE, resolveLocale } from "./i18n/locales";
import { messages } from "./i18n/messages";
import { translateMessage } from "./i18n/server-message";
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
    const locale = resolveLocale(request.cookies.get(LOCALE_COOKIE)?.value, request.headers.get("accept-language"));
    const t = createTranslator({ locale, messages: messages[locale], namespace: "server" });
    const text = translateMessage(t, refused.message);

    return new NextResponse(text, { status: refused.status, headers: { "content-type": "text/plain; charset=utf-8" } });
  }

  return NextResponse.next();
}

export const config = {
  // Every page and API route; not the build's static files.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
