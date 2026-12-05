import { realpath } from "node:fs/promises";
import { NextResponse, type NextRequest } from "next/server";
import { apiAccess, audit, forbidden } from "@/lib/auth/access";
import { resolveInRoot } from "@/lib/browse";
import { BROWSE_ROOT, store } from "@/lib/data";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const access = await apiAccess(request);
  if (access instanceof NextResponse) return access;
  const snapshot = await store().scan();
  const { projects } = access.visible(snapshot.projects, snapshot.solutions);
  return NextResponse.json(projects.map((p) => ({ key: p.key, name: p.name, folder: p.folder, analyses: p.analyses.length, uploads: p.uploads, solution: p.solution })));
}

/** Import project: registers a folder inside QUALIS_BROWSE_ROOT (or links it to the uploaded project with its key). */
export async function POST(request: NextRequest) {
  const access = await apiAccess(request);
  if (access instanceof NextResponse) return access;
  if (!access.localFolders) return forbidden("Importing folders of the server is turned off (QUALIS_LOCAL_FOLDERS).");
  const body = (await request.json().catch(() => ({}))) as { path?: unknown };
  if (typeof body.path !== "string") return NextResponse.json({ status: "error", message: "path is required" }, { status: 400 });
  const resolved = await resolveInRoot(await realpath(BROWSE_ROOT), body.path);
  if (!resolved.ok) return NextResponse.json({ status: resolved.reason }, { status: 400 });
  const result = await store().importFolder(resolved.path);
  if (result.status === "imported" || result.status === "linked") await audit(access, "project.import", result.key, resolved.path, request);
  return NextResponse.json(result, { status: result.status === "no-qualis" || result.status === "conflict" ? 409 : 200 });
}
