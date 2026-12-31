import { NextResponse } from "next/server";
import { Workspace } from "@/lib/workspace";

export const dynamic = "force-dynamic";

/** Liveness and a summary of the projects found, for container health checks. */
export async function GET() {
  const snapshot = await Workspace.store().scan();

  return NextResponse.json({
    status: "ok",
    folders: Workspace.FOLDERS,
    browseRoot: Workspace.ROOT,
    projects: snapshot.projects.length,
    analyses: snapshot.projects.reduce((a, p) => a + p.analyses.length, 0),
  });
}
