import { NextResponse, type NextRequest } from "next/server";
import { apiAccess, audit, forbidden } from "@/lib/auth/access";
import { store } from "@/lib/data";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ key: string }> };

/** Move to solution (`id`), to a new solution (`newName`), or out of its solution (`id: null`). */
export async function PUT(request: NextRequest, { params }: Ctx) {
  const access = await apiAccess(request);
  if (access instanceof NextResponse) return access;
  if (!access.admin) return forbidden("Only administrators organise solutions.");
  const key = decodeURIComponent((await params).key);
  const body = (await request.json().catch(() => ({}))) as { id?: unknown; newName?: unknown };
  const target = typeof body.newName === "string" && body.newName.trim() ? { newName: body.newName.trim() } : { id: typeof body.id === "string" ? body.id : null };
  const result = await store().moveProject(key, target);
  if (result.status === "ok") await audit(access, "project.move", key, result.id, request);
  return NextResponse.json(result, { status: result.status === "ok" ? 200 : 404 });
}
