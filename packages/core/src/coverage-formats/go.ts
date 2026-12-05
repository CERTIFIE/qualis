// Parser of Go cover profile coverage reports.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { mergeLine } from "./model.js";
import type { LineCoverage } from "./model.js";

/**
 * Parses a Go coverage profile (`go test -coverprofile`). Each block `file.go:l1.c1,l2.c2 statements count`
 * marks its lines with its count; a line is covered when any block on it ran. Blocks without statements are
 * skipped. File names are import paths (`example.com/mod/pkg/file.go`), resolved with the project's go.mod files.
 */
export function parseGoCover(content: string): Map<string, Map<number, LineCoverage>> {
  const files = new Map<string, Map<number, LineCoverage>>();
  let sawMode = false;

  for (const raw of content.split(/\r?\n/)) {
    const line = raw.trim();

    if (!line) {
      continue;
    }

    if (line.startsWith("mode:")) {
      sawMode = true;
      continue;
    }

    const m = /^(.+):(\d+)\.\d+,(\d+)\.\d+ (\d+) (\d+)$/.exec(line);

    if (!m) {
      continue;
    }

    const [, file, start, end, statements, count] = m;

    if (Number(statements) === 0) {
      continue;
    }

    const lines = files.get(file!) ?? new Map<number, LineCoverage>();

    files.set(file!, lines);
    const first = Number(start);
    const last = Math.max(first, Number(end));

    for (let n = first; n <= last; n++) {
      mergeLine(lines, n, { hits: Number(count) || 0, conditions: 0, coveredConditions: 0 });
    }
  }

  if (!sawMode) {
    throw new Error("not a Go coverage profile (missing mode: line)");
  }

  return files;
}

/**
 * Maps a Go import path to a project file using the go.mod files found above the analyzed `.go` files.
 * GOPATH-less local packages are written `_/absolute/path/file.go`.
 */
export function createGoResolver(baseDir: string, projectFiles: Set<string>) {
  let modules: { path: string; dir: string }[] | null = null;
  const load = () => {
    const found = new Map<string, string>();
    const seen = new Set<string>();

    for (const file of projectFiles) {
      if (!file.endsWith(".go")) {
        continue;
      }

      let dir = path.posix.dirname(file);

      for (;;) {
        if (seen.has(dir)) {
          break;
        }

        seen.add(dir);
        const goMod = path.join(baseDir, dir, "go.mod");

        if (existsSync(goMod)) {
          const m = /^\s*module\s+("?)([^\s"]+)\1/m.exec(readFileSync(goMod, "utf8"));

          if (m) {
            found.set(m[2]!, dir === "." ? "" : dir);
          }

          break;
        }

        if (dir === ".") {
          break;
        }

        dir = path.posix.dirname(dir);
      }
    }

    return [...found].map(([p, dir]) => ({ path: p, dir })).sort((a, b) => b.path.length - a.path.length);
  };

  return (reported: string): string | null => {
    if (reported.startsWith("_/") || /^_[a-zA-Z]:[\\/]/.test(reported)) {
      return null;
    }

    modules ??= load();

    for (const mod of modules) {
      if (!reported.startsWith(`${mod.path}/`)) {
        continue;
      }

      const rest = reported.slice(mod.path.length + 1);
      const file = mod.dir ? `${mod.dir}/${rest}` : rest;

      if (projectFiles.has(file)) {
        return file;
      }
    }

    return null;
  };
}
