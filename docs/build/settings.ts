// Where the documentation is built and what it links to: version, channel, repository and release addresses.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const DOCS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const OUT = path.join(DOCS, "site");
export const APP = path.join(OUT, "app");
export const CONTENT = path.join(DOCS, "content");
/** The version of the documentation: the one of docs/package.json, released with Qualis. */

async function docsVersion(): Promise<string> {
  const manifest: unknown = JSON.parse(await readFile(path.join(DOCS, "package.json"), "utf8"));
  const version: unknown =
    typeof manifest === "object" && manifest !== null ? Reflect.get(manifest, "version") : undefined;

  if (typeof version !== "string") {
    throw new TypeError("docs/package.json has no version");
  }

  return version;
}

export const VERSION = await docsVersion();

// Where the code and the downloads live. The release pipeline sets these; a local build links the main repository.
export const REPOSITORY = process.env.QUALIS_REPOSITORY ?? process.env.GITHUB_REPOSITORY ?? "CERTIFIE/qualis";
const [owner = "", name = ""] = REPOSITORY.split("/");

export const REPO_OWNER = owner;
export const REPO_NAME = name;
export const REPO_URL = `https://github.com/${REPOSITORY}`;
/** stable (tag vX.Y.Z), beta (tag vX.Y.Z-beta.N), or dev for a build that is not a release. */
export const CHANNEL = process.env.QUALIS_CHANNEL ?? "dev";
/** Commit or branch the "source" links point to. */
export const SOURCE_REF = process.env.QUALIS_SOURCE_REF ?? process.env.GITHUB_SHA ?? "main";
export const RELEASE_TAG = `v${VERSION}`;
export const RELEASE_URL = CHANNEL === "dev" ? `${REPO_URL}/releases` : `${REPO_URL}/releases/tag/${RELEASE_TAG}`;
export const DOWNLOAD_URL = `${REPO_URL}/releases/download/${RELEASE_TAG}`;
export const NPM_SCOPE = `@${REPO_OWNER.toLowerCase()}`;
export const SITE_URL = `https://${REPO_OWNER.toLowerCase()}.github.io/${REPO_NAME}/`;
export const sourceUrl = (file: string): string => `${REPO_URL}/blob/${SOURCE_REF}/${file}`;
export const treeUrl = (dir: string): string => `${REPO_URL}/tree/${SOURCE_REF}/${dir}`;
