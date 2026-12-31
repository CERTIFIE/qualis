import { existsSync, realpathSync } from "node:fs";
import path from "node:path";

/**
 * Folders with a node_modules that are not a project: the npx and pnpm dlx caches, the global folders of pnpm
 * (global/<n>) and yarn (yarn/global). A global npm install (<prefix>/lib) has no package.json.
 *
 * @param {string} folder
 */
const isShared = (folder) => /[\\/](?:_npx|dlx)(?:[\\/]|$)|[\\/]global[\\/]\d+$|[\\/]yarn[\\/]global$/.test(folder);

/**
 * The project folder whose node_modules contains this package (a local install), or null (global, npx cache).
 *
 * @param {string} packageRoot
 */
export function projectOf(packageRoot) {
  const real = realpathSync(packageRoot);
  // The first node_modules: pnpm keeps the real files in <project>/node_modules/.pnpm/.../node_modules.
  const at = real.indexOf(`${path.sep}node_modules${path.sep}`);
  const owner = real.slice(0, Math.max(at, 0));

  return owner && !isShared(owner) && existsSync(path.join(owner, "package.json")) ? owner : null;
}
