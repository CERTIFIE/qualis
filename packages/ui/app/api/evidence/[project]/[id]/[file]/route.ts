import { NextResponse, type NextRequest } from "next/server";
import { EvidenceFolders } from "@/lib/projects/evidence-folders";
import { Workspace } from "@/lib/workspace";
import type { EvidenceFileContext } from "@/types/evidence-file-context";

export const dynamic = "force-dynamic";

/** What each file is served as; only the page opens in the browser, the others are downloaded. */
const TYPES: Readonly<Record<string, string>> = {
  html: "text/html; charset=utf-8",
  pdf: "application/pdf",
  json: "application/json",
};

/** A file of a compliance evidence; proxy.ts gives it a policy that runs no script. */
export async function GET(_request: NextRequest, { params }: EvidenceFileContext) {
  const { project: key, id, file } = await params;
  const project = await Workspace.store().project(key);
  const content = project && (await EvidenceFolders.file(project.folder, id, file));
  const extension = file.slice(file.lastIndexOf(".") + 1);

  const name = encodeURIComponent([key, id, file].join("-"));

  if (!content) {
    return new NextResponse("Not found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
  }

  return new NextResponse(new Uint8Array(content), {
    headers: {
      "content-type": TYPES[extension] ?? "application/octet-stream",
      "cache-control": "no-store",
      ...(extension !== "html" && {
        "content-disposition": `attachment; filename*=UTF-8''${name}`,
      }),
    },
  });
}
