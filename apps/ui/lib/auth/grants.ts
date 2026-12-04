import { PROJECT_ROLES, type ProjectRole } from "@/lib/auth/config";
import type { Grant } from "@/lib/auth/roles";
import { isSafeKey } from "@/lib/registry";

/** Project roles from a request body: `[{ project: "<key>" | "*", role: "viewer" | "maintainer" }]`, or null when malformed. */
export function parseGrants(value: unknown): Grant[] | null {
  if (!Array.isArray(value)) return null;
  const grants: Grant[] = [];
  for (const g of value as Array<{ project?: unknown; role?: unknown }>) {
    if (typeof g?.project !== "string" || typeof g.role !== "string") return null;
    if (g.project !== "*" && !isSafeKey(g.project)) return null;
    if (!(PROJECT_ROLES as readonly string[]).includes(g.role)) return null;
    grants.push({ project: g.project, role: g.role as ProjectRole });
  }
  return grants;
}

export function projectScope(value: unknown): string | null {
  return typeof value === "string" && (value === "*" || isSafeKey(value)) ? value : null;
}
