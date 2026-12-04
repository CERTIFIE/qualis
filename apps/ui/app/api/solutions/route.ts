import { NextResponse, type NextRequest } from "next/server";
import { apiAccess, audit, forbidden } from "@/lib/auth/access";
import { store } from "@/lib/data";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const access = await apiAccess(request);
  if (access instanceof NextResponse) return access;
  const snapshot = await store().scan();
  const { solutions } = access.visible(snapshot.projects, snapshot.solutions);
  return NextResponse.json(solutions.map((s) => ({ id: s.id, name: s.name, folder: s.folder, projects: s.projects })));
}

/** New solution: a name and registered projects (which leave any other solution). */
export async function POST(request: NextRequest) {
  const access = await apiAccess(request);
  if (access instanceof NextResponse) return access;
  if (!access.admin) return forbidden("Only administrators organise solutions.");
  const body = (await request.json().catch(() => ({}))) as { name?: unknown; projects?: unknown };
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name) return NextResponse.json({ status: "error", message: "name is required" }, { status: 400 });
  const projects = Array.isArray(body.projects) ? body.projects.filter((k): k is string => typeof k === "string") : [];
  const created = await store().createSolution(name, projects);
  await audit(access, "solution.create", created.id, created.name, request);
  return NextResponse.json({ status: "created", id: created.id, name: created.name, projects: created.projects.length });
}
