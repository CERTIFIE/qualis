import { NextResponse, type NextRequest } from "next/server";
import { apiAccess } from "@/lib/auth/access";
import { docsSearch } from "@/lib/docs";

export const dynamic = "force-dynamic";

/** The search index of the documentation (pages and rules), for the header search on /docs pages. */
export async function GET(request: NextRequest) {
  const access = await apiAccess(request);
  if (access instanceof NextResponse) return access;
  return NextResponse.json(await docsSearch(), { headers: { "cache-control": access.mode === "local" ? "public, max-age=300" : "private, max-age=300" } });
}
