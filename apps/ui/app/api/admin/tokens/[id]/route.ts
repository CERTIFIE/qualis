import { NextResponse, type NextRequest } from "next/server";
import { adminApi, audit } from "@/lib/auth/access";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Revokes a CI token: uploads with it are refused from now on. */
export async function DELETE(request: NextRequest, { params }: Ctx) {
  const ctx = await adminApi(request);
  if (ctx instanceof NextResponse) return ctx;
  const id = decodeURIComponent((await params).id);
  const token = (await ctx.q.tokens()).find((t) => t.id === id);
  if (!token || !(await ctx.q.deleteToken(id))) return NextResponse.json({ status: "not-found" }, { status: 404 });
  await audit(ctx.access, "token.revoke", token.project, token.name, request);
  return NextResponse.json({ status: "removed" });
}
