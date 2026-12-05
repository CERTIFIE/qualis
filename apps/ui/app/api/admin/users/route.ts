import { NextResponse, type NextRequest } from "next/server";
import { adminApi, audit, errorResponse } from "@/lib/auth/access";
import { parseGrants } from "@/lib/auth/grants";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const ctx = await adminApi(request);
  if (ctx instanceof NextResponse) return ctx;
  return NextResponse.json(await ctx.q.users());
}

/** Adds a person: they sign in with a link sent to their address, or with single sign-on. */
export async function POST(request: NextRequest) {
  const ctx = await adminApi(request);
  if (ctx instanceof NextResponse) return ctx;
  const body = (await request.json().catch(() => ({}))) as { email?: unknown; name?: unknown; admin?: unknown; grants?: unknown };
  if (typeof body.email !== "string") return NextResponse.json({ status: "error", message: "email is required" }, { status: 400 });
  const grants = body.grants === undefined ? [] : parseGrants(body.grants);
  if (!grants) return NextResponse.json({ status: "error", message: "grants: a list of { project, role } with role viewer or maintainer" }, { status: 400 });
  try {
    const { id } = await ctx.q.createUser({
      email: body.email,
      ...(typeof body.name === "string" && { name: body.name }),
      admin: body.admin === true,
    });
    if (grants.length) await ctx.q.setGrants(id, grants);
    await audit(ctx.access, "user.create", body.email.toLowerCase(), [body.admin === true ? "admin" : null, ...grants.map((g) => `${g.project}:${g.role}`)].filter(Boolean).join(", ") || null, request);
    return NextResponse.json({ status: "created", id });
  } catch (error) {
    return errorResponse(error);
  }
}
