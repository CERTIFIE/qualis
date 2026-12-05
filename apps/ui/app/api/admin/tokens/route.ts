import { NextResponse, type NextRequest } from "next/server";
import { adminApi, audit } from "@/lib/auth/access";
import { projectScope } from "@/lib/auth/grants";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const ctx = await adminApi(request);
  if (ctx instanceof NextResponse) return ctx;
  return NextResponse.json(await ctx.q.tokens());
}

/** A CI token for `qualis upload`: uploads to one project (or `*`, any). The secret is in this answer only. */
export async function POST(request: NextRequest) {
  const ctx = await adminApi(request);
  if (ctx instanceof NextResponse) return ctx;
  const body = (await request.json().catch(() => ({}))) as { name?: unknown; project?: unknown; days?: unknown };
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 100) : "";
  const project = projectScope(body.project);
  if (!name || !project) return NextResponse.json({ status: "error", message: "name and project (a project key, or *) are required" }, { status: 400 });
  const days = typeof body.days === "number" && body.days > 0 ? Math.min(Math.round(body.days), 3650) : null;
  const created = await ctx.q.createToken({ name, project, createdBy: ctx.access.user?.email ?? "admin", days });
  await audit(ctx.access, "token.create", project, `${name}${days ? ` · ${days} days` : ""}`, request);
  return NextResponse.json({ status: "created", ...created });
}
