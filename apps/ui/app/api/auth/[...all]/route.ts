import { NextResponse } from "next/server";
import { qualisAuth, serverMode } from "@/lib/auth/access";

export const dynamic = "force-dynamic";

/** Better Auth's routes (sign-in, OAuth callbacks, sign-out, session): only in server mode. */
async function handle(request: Request): Promise<Response> {
  if (!serverMode()) return NextResponse.json({ status: "not-found", message: "Qualis runs in local mode: there is no sign-in." }, { status: 404 });
  return (await qualisAuth()).auth.handler(request);
}

export const GET = handle;
export const POST = handle;
