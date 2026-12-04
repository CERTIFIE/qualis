import { NextResponse, type NextRequest } from "next/server";
import { apiAccess, audit, forbidden } from "@/lib/auth/access";
import { store } from "@/lib/data";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ key: string }> };

/** Re-reads the project's .qualis folder and uploads now. */
export async function POST(request: NextRequest, { params }: Ctx) {
  const access = await apiAccess(request);
  if (access instanceof NextResponse) return access;
  const key = decodeURIComponent((await params).key);
  if (!access.canView(key)) return NextResponse.json({ status: "not-found" }, { status: 404 });
  const s = store();
  await s.scan(true);
  const project = await s.project(key);
  if (!project) return NextResponse.json({ status: "not-found" }, { status: 404 });
  return NextResponse.json({ status: "ok", analyses: project.analyses.length });
}

/** Remove from Qualis: forgets the project and deletes Qualis' uploaded copies; the project folder is not touched. */
export async function DELETE(request: NextRequest, { params }: Ctx) {
  const access = await apiAccess(request);
  if (access instanceof NextResponse) return access;
  const key = decodeURIComponent((await params).key);
  if (!access.admin) return access.canView(key) ? forbidden("Only administrators remove projects.") : NextResponse.json({ status: "not-found" }, { status: 404 });
  const removed = await store().remove(key);
  if (removed) await audit(access, "project.remove", key, null, request);
  return NextResponse.json({ status: removed ? "removed" : "not-found" }, { status: removed ? 200 : 404 });
}
