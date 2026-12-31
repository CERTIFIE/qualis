import { Languages } from "@qualis/i18n";
import { NextResponse, type NextRequest } from "next/server";
import { DocsData } from "@/lib/docs-data";

// Read at every request: the container image adds the documentation (QUALIS_DOCS_DIR) after the UI is built.
export const dynamic = "force-dynamic";

/** The search index of the documentation (pages and rules) in a language, for the header search on /docs pages. */
export async function GET(request: NextRequest) {
  const language = Languages.byCode(request.nextUrl.searchParams.get("language") ?? undefined);

  return NextResponse.json(await DocsData.search(language), { headers: { "cache-control": "public, max-age=300" } });
}
