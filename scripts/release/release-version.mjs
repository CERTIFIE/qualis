// The version of a release: from the tag, or from the root package.json when it is not a release.
import path from "node:path";
import { packageFolders, readManifest, writeManifest } from "./workspace.mjs";

const SEMVER = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;

/** @param {string} tag */
export function versionOfTag(tag) {
  if (!tag.startsWith("v") || !SEMVER.test(tag.slice(1))) {
    throw new Error(
      `Tag "${tag}" is not a release tag: use vMAJOR.MINOR.PATCH, or vMAJOR.MINOR.PATCH-beta.N for a prerelease.`,
    );
  }

  return tag.slice(1);
}

/** @param {string} root */
export function versionOfCheckout(root) {
  const { version } = readManifest(path.join(root, "package.json"));

  if (!SEMVER.test(version)) {
    throw new Error(`package.json: version "${version}" is not MAJOR.MINOR.PATCH.`);
  }

  return version;
}

/**
 * The outputs of the step in GitHub Actions. A prerelease goes to the beta channel, the other versions to the stable
 * one.
 *
 * @param {string} version
 */
export function actionsOutputs(version) {
  const prerelease = SEMVER.exec(version)?.[4] !== undefined;
  const channel = prerelease ? "beta" : "stable";

  return `version=${version}\ntag=v${version}\nchannel=${channel}\nprerelease=${prerelease}\n`;
}

/**
 * Writes the version in every package.json of the workspace and in the root one; returns how many they are.
 *
 * @param {string} root
 * @param {string} version
 */
export function applyVersion(root, version) {
  const files = ["", "docs", ...packageFolders(root)].map((folder) => path.join(root, folder, "package.json"));

  for (const file of files) {
    writeManifest(file, { ...readManifest(file), version });
  }

  return files.length;
}
