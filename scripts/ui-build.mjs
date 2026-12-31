// Whether the web UI must be built before `pnpm ui` serves it.
import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
/** @import { Dirent } from "node:fs" */

/**
 * Dependencies and build output, which are not sources.
 *
 * @param {string} name
 */
function isGenerated(name) {
  return ["node_modules", ".next", "dist"].includes(name) || name.startsWith(".turbo");
}

/**
 * @param {string} dir
 * @param {Dirent} entry
 * @returns {number}
 */
function changedAt(dir, entry) {
  const file = path.join(dir, entry.name);

  if (entry.isDirectory()) {
    return newest(file);
  }

  return entry.isFile() ? statSync(file).mtimeMs : 0;
}

/**
 * The newest modification time of the files under `dir` (dependencies and build output left out).
 *
 * @param {string} dir
 * @returns {number}
 */
function newest(dir) {
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => !isGenerated(entry.name))
    .reduce((latest, entry) => Math.max(latest, changedAt(dir, entry)), 0);
}

/**
 * Why the UI must be built: never built, or built before its sources (the report schema, the languages and the documentation components too) last changed.
 *
 * @param {string} root
 */
export function staleBuild(root) {
  const buildId = path.join(root, "packages/ui/.next/BUILD_ID");

  if (!existsSync(buildId)) {
    return "first run";
  }

  const built = statSync(buildId).mtimeMs;
  // The components of the documentation (docs/components, with its types and helpers) are bundled with the UI.
  const sources = [
    "packages/ui",
    "packages/schema/src",
    "packages/schema/schemas",
    "packages/i18n/src",
    "docs/types",
    "docs/lib",
    "docs/components",
    "docs/dictionaries",
  ];
  const changed = Math.max(
    ...sources
      .map((dir) => path.join(root, dir))
      .filter((dir) => existsSync(dir))
      .map(newest),
  );

  // An old build keeps serving old code, without the protections added since (host and origin checks).
  return changed > built ? "the sources changed since the last build" : null;
}
