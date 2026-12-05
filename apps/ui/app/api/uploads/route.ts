import { NextResponse, type NextRequest } from "next/server";
import { apiAccess, audit, forbidden } from "@/lib/auth/access";
import { MAX_UPLOAD_BYTES, store } from "@/lib/data";

export const dynamic = "force-dynamic";

/**
 * Read analysis: the body is a report.json. With ?dryRun=1 nothing is saved and the response says what would happen
 * (creates a project, adds to one, already present, invalid); without it the analysis is stored in the data folder.
 * In server mode the caller is a maintainer of the report's project (or an administrator), signed in or with a CI
 * token of the project (`Authorization: Bearer qls_…`, see `qualis upload`).
 */
export async function POST(request: NextRequest) {
  const access = await apiAccess(request, { tokens: true });
  if (access instanceof NextResponse) return access;
  if (!access.upload) return forbidden("You cannot add analyses: ask an administrator for the maintainer role of the project.");
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_UPLOAD_BYTES) return tooLarge();
  const buffer = Buffer.from(await request.arrayBuffer());
  if (buffer.length > MAX_UPLOAD_BYTES) return tooLarge();
  const text = buffer.toString("utf8").replace(/^﻿/, "");
  const s = store();
  const preview = await s.preview(text);
  // Validation outcomes (including "invalid") are answers, not errors: the dialog shows them.
  if (preview.status === "invalid") return NextResponse.json(preview);
  if (!access.canUpload(preview.key)) {
    await audit(access, "analysis.refused", preview.key, null, request);
    return forbidden(`You cannot add analyses to project ${preview.key}${access.principal.kind === "token" ? ": the token is for another project" : ""}.`);
  }
  if (request.nextUrl.searchParams.get("dryRun") === "1" || preview.status === "duplicate") return NextResponse.json(preview);
  const result = await s.upload(text);
  if (result.status !== "invalid" && result.status !== "duplicate") await audit(access, "analysis.upload", result.key, [result.branch, result.finishedAt].filter(Boolean).join(" · "), request);
  return NextResponse.json(result);
}

function tooLarge() {
  return NextResponse.json({ status: "invalid", errors: [`The file is larger than ${Math.round(MAX_UPLOAD_BYTES / 1024 / 1024)} MB.`] }, { status: 413 });
}
