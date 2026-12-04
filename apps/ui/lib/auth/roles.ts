// Who may do what, as pure functions of a principal (tested in test/auth.test.ts).
//
//   viewer       sees the project: its analyses, issues, code and rules
//   maintainer   also adds analyses to it ("Read analysis", or `qualis upload` with a token of the project)
//   admin        everything: every project, solutions, removing projects, people, roles, tokens and the audit log
//
// A grant names a project key, or "*" for every project (the projects of tomorrow too). A CI token can only upload,
// to the project it was made for (or to any, with "*").

import type { ProjectRole } from "./config";

export interface Grant {
  project: string;
  role: ProjectRole;
}

export type Principal =
  | { kind: "local" }
  | { kind: "user"; id: string; email: string; name: string; admin: boolean; grants: Grant[] }
  | { kind: "token"; id: string; name: string; project: string };

const RANK: Record<ProjectRole, number> = { viewer: 1, maintainer: 2 };

/** The strongest role a principal has on a project, or null. */
export function roleOn(p: Principal, key: string): ProjectRole | "admin" | null {
  if (p.kind === "local") return "admin";
  if (p.kind === "token") return null;
  if (p.admin) return "admin";
  let best: ProjectRole | null = null;
  for (const g of p.grants) if ((g.project === "*" || g.project === key) && (!best || RANK[g.role] > RANK[best])) best = g.role;
  return best;
}

export function canView(p: Principal, key: string): boolean {
  return roleOn(p, key) !== null;
}

/** Adding an analysis to the project with this key (creating the project when it is not there yet). */
export function canUpload(p: Principal, key: string): boolean {
  if (p.kind === "token") return p.project === "*" || p.project === key;
  const role = roleOn(p, key);
  return role === "admin" || role === "maintainer";
}

/** Whether the "Read analysis" button makes sense: the principal can upload to at least one project. */
export function canUploadSomewhere(p: Principal): boolean {
  if (p.kind === "local") return true;
  if (p.kind === "token") return true;
  return p.admin || p.grants.some((g) => g.role === "maintainer");
}

export function isAdmin(p: Principal): boolean {
  return p.kind === "local" || (p.kind === "user" && p.admin);
}

/**
 * What a principal sees of the projects and solutions: the projects it may view, and the solutions with at least
 * one of them (listing only those). Administrators see everything, empty solutions included.
 */
export function visible<P extends { key: string; solution: { id: string; name: string } | null }, S extends { projects: string[] }>(
  p: Principal,
  projects: P[],
  solutions: S[],
): { projects: P[]; solutions: S[] } {
  if (isAdmin(p)) return { projects, solutions };
  const shown = projects.filter((x) => canView(p, x.key));
  const keys = new Set(shown.map((x) => x.key));
  return {
    projects: shown,
    solutions: solutions.filter((s) => s.projects.some((k) => keys.has(k))).map((s) => ({ ...s, projects: s.projects.filter((k) => keys.has(k)) })),
  };
}
