// The package.json files of the workspace (pnpm-workspace.yaml: packages/*, plugins/*, docs).
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

/**
 * The fields of a package.json the release reads or writes.
 *
 * @typedef {object} Manifest
 * @property {string} name
 * @property {string} version
 * @property {boolean} [private]
 * @property {string} [description]
 * @property {string} [license]
 * @property {string[]} [files]
 * @property {Record<string, string>} [dependencies]
 * @property {Record<string, string>} [optionalDependencies]
 * @property {Record<string, string>} [peerDependencies]
 * @property {{ type: string, url: string, directory: string }} [repository]
 * @property {string} [homepage]
 * @property {{ url: string }} [bugs]
 * @property {{ access: string }} [publishConfig]
 * @property {{ ui: string }} [qualis]
 */

/**
 * @param {string} file
 * @returns {Manifest}
 */
export function readManifest(file) {
  return /** @type {Manifest} */ (JSON.parse(readFileSync(file, "utf8")));
}

/**
 * @param {string} file
 * @param {object} manifest
 */
export function writeManifest(file, manifest) {
  writeFileSync(file, `${JSON.stringify(manifest, null, 2)}\n`);
}

/**
 * The folders of the packages and of the plugins, from the root.
 *
 * @param {string} root
 */
export function packageFolders(root) {
  return ["packages", "plugins"]
    .flatMap((dir) => readdirSync(path.join(root, dir)).map((name) => path.join(dir, name)))
    .filter((folder) => existsSync(path.join(root, folder, "package.json")));
}
