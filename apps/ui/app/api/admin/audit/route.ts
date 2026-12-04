import { NextResponse, type NextRequest } from "next/server";
import { adminApi } from "@/lib/auth/access";

export const dynamic = "force-dynamic";

/** The audit log, newest first (`?limit=`, at most 5000). */
export async function GET(request: NextRequest) {
  const ctx = await adminApi(request);
  if (ctx instanceof NextResponse) return ctx;
  const limit = Math.min(Math.max(Number(request.nextUrl.searchParams.get("limit") ?? 500) || 500, 1), 5000);
  return NextResponse.json(await ctx.q.auditLog(limit));
}
