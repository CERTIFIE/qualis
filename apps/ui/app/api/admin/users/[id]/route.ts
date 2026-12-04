import { NextResponse, type NextRequest } from "next/server";
import { adminApi, audit } from "@/lib/auth/access";
import { parseGrants } from "@/lib/auth/grants";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

async function emailOf(q: { users(): Promise<Array<{ id: string; email: string }>> }, id: string) {
  return (await q.users()).find((u) => u.id === id)?.email ?? null;
}

/** Changes a person: administrator or not (`admin`), and/or their project roles (`grants`, replaced). */
export async function PATCH(request: NextRequest, { params }: Ctx) {
  const ctx = await adminApi(request);
  if (ctx instanceof NextResponse) return ctx;
  const id = decodeURIComponent((await params).id);
  const email = await emailOf(ctx.q, id);
  if (!email) return NextResponse.json({ status: "not-found" }, { status: 404 });
  const body = (await request.json().catch(() => ({}))) as { admin?: unknown; grants?: unknown };
  if (typeof body.admin === "boolean") {
    if (!body.admin && ctx.q.config.admins.includes(email)) {
      return NextResponse.json({ status: "error", message: `${email} is an administrator by QUALIS_ADMINS: remove it there.` }, { status: 409 });
    }
    if (!body.admin && ctx.access.user?.email === email) return NextResponse.json({ status: "error", message: "You cannot remove your own administrator role." }, { status: 409 });
    await ctx.q.setAdmin(id, body.admin);
    await audit(ctx.access, body.admin ? "user.admin" : "user.not-admin", email, null, request);
  }
  if (body.grants !== undefined) {
    const grants = parseGrants(body.grants);
    if (!grants) return NextResponse.json({ status: "error", message: "grants: a list of { project, role } with role viewer or maintainer" }, { status: 400 });
    await ctx.q.setGrants(id, grants);
    await audit(ctx.access, "user.roles", email, grants.map((g) => `${g.project}:${g.role}`).join(", ") || "none", request);
  }
  return NextResponse.json({ status: "ok" });
}

/** Deletes a person's account, sessions and roles (they can sign in again with the identity provider, without roles). */
export async function DELETE(request: NextRequest, { params }: Ctx) {
  const ctx = await adminApi(request);
  if (ctx instanceof NextResponse) return ctx;
  const id = decodeURIComponent((await params).id);
  const email = await emailOf(ctx.q, id);
  if (!email) return NextResponse.json({ status: "not-found" }, { status: 404 });
  if (ctx.access.user?.email === email) return NextResponse.json({ status: "error", message: "You cannot delete your own account." }, { status: 409 });
  await ctx.q.deleteUser(id);
  await audit(ctx.access, "user.delete", email, null, request);
  return NextResponse.json({ status: "removed" });
}
