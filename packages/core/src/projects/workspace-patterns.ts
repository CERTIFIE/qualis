import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { ProjectFolders } from "./project-folders.js";

/** The workspace patterns a root declares: `workspaces` in package.json and pnpm-workspace.yaml. */
export class WorkspacePatterns {
  /** Workspace patterns declared by the root, or null. */
  static of(rootDir: string): string[] | null {
    const patterns: string[] = [];
    const ws = ProjectFolders.readJson(path.join(rootDir, "package.json"))?.["workspaces"];
    const list = WorkspacePatterns.listOf(ws);

    if (Array.isArray(list)) {
      patterns.push(...list.filter((p): p is string => typeof p === "string"));
    }

    const pnpm = path.join(rootDir, "pnpm-workspace.yaml");

    if (existsSync(pnpm)) {
      patterns.push(...WorkspacePatterns.parsePnpm(readFileSync(pnpm, "utf8")));
    }

    return patterns.length > 0 ? [...new Set(patterns)] : null;
  }

  /** `packages:` of a pnpm-workspace.yaml (the list form, which is what pnpm documents). */
  static parsePnpm(yaml: string): string[] {
    const out: string[] = [];
    let inPackages = false;

    for (const raw of yaml.split(/\r?\n/)) {
      const line = WorkspacePatterns.withoutComment(raw);

      if (/^packages\s*:/.test(line)) {
        const inline = /^packages\s*:\s*\[(.*)\]\s*$/.exec(line)?.[1];

        // The flow form lists the patterns on the line itself.
        inPackages = inline === undefined;
        out.push(...WorkspacePatterns.flowItems(inline));
        continue;
      }

      const item = inPackages ? WorkspacePatterns.listItem(line) : "";

      if (item) {
        out.push(item.replace(/^['"]|['"]$/g, ""));
      } else if (/^\S/.test(line)) {
        inPackages = false;
      }
    }

    return out;
  }

  /** The list of `workspaces`: the array itself, or its `packages`. */
  private static listOf(ws: unknown): unknown {
    if (Array.isArray(ws)) {
      return ws;
    }

    return ws && typeof ws === "object" ? (ws as { packages?: unknown }).packages : undefined;
  }

  private static flowItems(inline: string | undefined): string[] {
    return (inline ?? "")
      .split(",")
      .map((s) => s.trim().replace(/^['"]|['"]$/g, ""))
      .filter(Boolean);
  }

  /** The text of an indented `- item` line; empty for any other line. */
  private static listItem(line: string): string {
    return /^\s/.test(line) && line.trimStart().startsWith("-") ? line.trimStart().slice(1).trim() : "";
  }

  /** A YAML line without its comment: a `#` after a space starts one (a `#` inside a word does not). */
  private static withoutComment(line: string): string {
    for (let i = 1; i < line.length; i++) {
      if (line[i] === "#" && /\s/.test(line[i - 1] ?? "")) {
        return line.slice(0, i).trimEnd();
      }
    }

    return line;
  }
}
