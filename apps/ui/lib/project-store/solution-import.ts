// Import as solution and "Look for new projects": project folders found below a folder, imported and grouped.
import { realpath } from "node:fs/promises";
import path from "node:path";
import { discoverProjects, membersOf, readSolutionIndex } from "../browse";
import type { Registry } from "../registry";
import type { ImportResult, SolutionImportResult } from "./types";
import { serverMessage, type ServerMessage } from "../../i18n/server-message";

/** What the solution operations need from the store. */
export interface SolutionImportContext {
  registry: Registry;
  importFolder(folder: string): Promise<ImportResult>;
  /** Re-reads every project after a change. */
  refresh(): Promise<unknown>;
}

async function isRoot(root: string, folder: string): Promise<boolean> {
  try {
    return (await realpath(root)) === (await realpath(folder));
  } catch {
    return false;
  }
}

/**
 * Imports the chosen project folders found below `folder` (or all of them) and groups them.
 * Folders already imported join the solution; a folder already imported as a solution gets the new projects.
 * Only folders that discovery finds are accepted, so `include` cannot reach anything else.
 */
export async function importSolution(ctx: SolutionImportContext, root: string, input: string, name: string, include?: string[]): Promise<SolutionImportResult> {
  if (await isRoot(root, input)) {
    return { status: "root" };
  }

  const folder = await realpath(input).catch(() => input);
  // A folder analysed as a solution says which projects it groups, and its name.
  const index = await readSolutionIndex(folder);
  const found = membersOf(await discoverProjects(root, folder), index);

  if (!found.length) {
    return { status: "none" };
  }

  const wanted = include ? new Set(await Promise.all(include.map((p) => realpath(p).catch(() => p)))) : null;
  const chosen = wanted ? found.filter((d) => wanted.has(d.path)) : found;
  const keys: string[] = [];
  const skipped: Array<{ path: string; reason: ServerMessage }> = [];

  for (const d of chosen) {
    const result = await ctx.importFolder(d.path);

    if (result.status === "imported" || result.status === "linked" || result.status === "already") {
      keys.push(result.key);
    } else {
      skipped.push({ path: d.path, reason: result.status === "conflict" ? serverMessage("keyInUse", { key: result.key, folder: result.folder }) : serverMessage("noQualisFolder") });
    }
  }

  const existing = await ctx.registry.solutionByFolder(folder);
  let id: string;
  let solutionName: string;

  if (existing) {
    await ctx.registry.addToSolution(existing.id, keys);
    id = existing.id;
    solutionName = existing.name;
  } else {
    const created = await ctx.registry.addSolution({ name: name.trim() || index?.name || path.basename(folder), folder, projects: keys });

    id = created.id;
    solutionName = created.name;
  }

  await ctx.refresh();

  return { status: existing ? "updated" : "imported", id, name: solutionName, projects: keys.length, skipped };
}

/** Adds a found folder to the solution: a known project only when it is in no solution yet. Returns whether it was added. */
async function addFound(ctx: SolutionImportContext, id: string, folder: string): Promise<boolean> {
  const registered = await ctx.registry.byFolder(folder);

  if (registered) {
    if (await ctx.registry.solutionOf(registered.key)) {
      return false;
    }

    await ctx.registry.addToSolution(id, [registered.key]);

    return true;
  }

  const result = await ctx.importFolder(folder);

  if (result.status !== "imported" && result.status !== "linked") {
    return false;
  }

  if (!(await ctx.registry.solutionOf(result.key))) {
    await ctx.registry.addToSolution(id, [result.key]);
  }

  return true;
}

/** "Look for new projects": imports project folders that appeared below the solution's folder. */
export async function rescanSolution(ctx: SolutionImportContext, root: string, id: string): Promise<{ status: "ok"; added: number } | { status: "manual" | "not-found" | "missing" }> {
  const solution = await ctx.registry.solution(id);

  if (!solution) {
    return { status: "not-found" };
  }

  if (!solution.folder) {
    return { status: "manual" };
  }

  const found = membersOf(await discoverProjects(root, solution.folder), await readSolutionIndex(solution.folder));

  if (!found.length) {
    return { status: "missing" };
  }

  let added = 0;

  for (const d of found) {
    if (await addFound(ctx, id, d.path)) {
      added++;
    }
  }

  await ctx.refresh();

  return { status: "ok", added };
}
