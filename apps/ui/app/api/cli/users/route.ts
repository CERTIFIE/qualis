import { NextResponse, type NextRequest } from "next/server";
import { cliKeyValid, errorResponse, qualisAuth } from "@/lib/auth/access";
import { PROJECT_ROLES, type ProjectRole } from "@/lib/auth/config";
import { isSafeKey } from "@/lib/registry";

export const dynamic = "force-dynamic";

// The routes of `qualis-ui add`, `users` and `remove`: only with the key the command gave the server it started
// (QUALIS_CLI_KEY, random for each start and never written to disk), so nobody else can call them.

const notFound = () => NextResponse.json({ status: "not-found" }, { status: 404 });

/** `qualis-ui users`: the people with an account and their roles. */
export async function GET(request: NextRequest) {
  if (!cliKeyValid(request)) return notFound();
  const users = await (await qualisAuth()).users();
  return NextResponse.json(users.map((u) => ({ email: u.email, name: u.name, admin: u.admin, grants: u.grants, createdAt: u.createdAt })));
}

/** `qualis-ui add <email>`. */
export async function POST(request: NextRequest) {
  if (!cliKeyValid(request)) return notFound();
  const body = (await request.json().catch(() => ({}))) as { email?: unknown; name?: unknown; admin?: unknown; role?: unknown; project?: unknown };
  if (typeof body.email !== "string") return NextResponse.json({ status: "error", message: "email is required" }, { status: 400 });
  const project = typeof body.project === "string" ? body.project : "*";
  if (project !== "*" && !isSafeKey(project)) return NextResponse.json({ status: "error", message: `"${project}" is not a project key` }, { status: 400 });
  if (body.role !== undefined && !(PROJECT_ROLES as readonly unknown[]).includes(body.role)) return NextResponse.json({ status: "error", message: "role must be viewer or maintainer" }, { status: 400 });
  try {
    const result = await (await qualisAuth()).addFromCli({
      email: body.email,
      ...(typeof body.name === "string" && { name: body.name }),
      admin: body.admin === true,
      grant: typeof body.role === "string" ? { project, role: body.role as ProjectRole } : null,
    });
    return NextResponse.json(result);
  } catch (error) {
    return errorResponse(error);
  }
}

/** `qualis-ui remove <email>` (?email=…&force=1). */
export async function DELETE(request: NextRequest) {
  if (!cliKeyValid(request)) return notFound();
  const email = request.nextUrl.searchParams.get("email");
  if (!email) return NextResponse.json({ status: "error", message: "email is required" }, { status: 400 });
  return NextResponse.json(await (await qualisAuth()).removeFromCli(email, request.nextUrl.searchParams.get("force") === "1"));
}
