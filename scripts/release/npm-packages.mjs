import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { packageReadme } from "./readmes.mjs";
import { packageFolders, readManifest, writeManifest } from "./workspace.mjs";
/** @import { Publisher } from "./publisher.mjs" */
/** @import { ReleaseFolder } from "./release-folder.mjs" */
/** @import { Manifest } from "./workspace.mjs" */

/** @typedef {{ directory: string, name: string }} SourcePackage */

/**
 * The dependencies with ours as npm aliases of their published names, at the exact version.
 *
 * @param {Record<string, string>} dependencies
 * @param {Set<string>} ours
 * @param {Publisher} publisher
 */
function aliased(dependencies, ours, publisher) {
  return Object.fromEntries(
    Object.entries(dependencies).map(([name, range]) => [
      name,
      ours.has(name) ? `npm:${publisher.scopedName(name)}@${range.replace(/^[\^~]/, "")}` : range,
    ]),
  );
}

/**
 * Turns the package.json written by pnpm into the published one.
 *
 * @param {Manifest} manifest
 * @param {SourcePackage} pkg
 * @param {Set<string>} ours
 * @param {Publisher} publisher
 */
function publishedManifest(manifest, pkg, ours, publisher) {
  const { repository, ...links } = publisher.manifestFields(pkg.directory);

  manifest.name = publisher.scopedName(pkg.name);

  for (const field of /** @type {const} */ (["dependencies", "optionalDependencies", "peerDependencies"])) {
    const dependencies = manifest[field];

    if (dependencies) {
      manifest[field] = aliased(dependencies, ours, publisher);
    }
  }

  manifest.repository = repository;

  // `qualis ui` starts the web UI package under its published name.
  if (pkg.name === "qualis") {
    manifest.qualis = { ui: publisher.scopedName("@qualis/ui") };
  }

  Object.assign(manifest, links);

  if (Array.isArray(manifest.files)) {
    manifest.files = [...new Set([...manifest.files, "LICENSE", "NOTICE"])];
  }

  return manifest;
}

/**
 * Extracts what pnpm packs into the `package` folder of `work`: it replaces workspace:* with the exact version.
 *
 * @param {ReleaseFolder} release
 * @param {string} directory
 * @param {string} work
 */
function pnpmPack(release, directory, work) {
  mkdirSync(work, { recursive: true });
  release.run("pnpm", ["pack", "--pack-destination", work], path.join(release.root, directory));
  const tarball = readdirSync(work).find((file) => file.endsWith(".tgz"));

  if (tarball === undefined) {
    throw new Error(`pnpm pack made no package of ${directory}.`);
  }

  release.run("tar", ["-xzf", tarball], work);
}

/**
 * @param {ReleaseFolder} release
 * @param {SourcePackage} pkg
 * @param {Set<string>} ours
 * @param {Publisher} publisher
 */
function packPackage(release, pkg, ours, publisher) {
  const work = path.join(release.tmp, pkg.name.replace(/[@/]/g, "_"));
  const folder = path.join(work, "package");
  const manifestFile = path.join(folder, "package.json");
  const readme = path.join(folder, "README.md");

  pnpmPack(release, pkg.directory, work);
  release.addLicense(folder);
  const manifest = publishedManifest(readManifest(manifestFile), pkg, ours, publisher);
  const { name, description } = manifest;

  if (!existsSync(readme)) {
    writeFileSync(
      readme,
      packageReadme({ sourceName: pkg.name, name, description, directory: pkg.directory }, publisher),
    );
  }

  writeManifest(manifestFile, manifest);
  console.log(`npm    ${name}@${release.version}  ->  release/npm/${release.packScoped(work)}`);

  if (pkg.name === "qualis") {
    // The same CLI under its own name, for npmjs only. Its dependencies stay the scoped packages.
    writeManifest(manifestFile, { ...manifest, name: "qualis" });
    console.log(`npm    qualis@${release.version}  ->  release/npmjs/${release.npmPack(work, release.npmjs)}`);
  }
}

/**
 * Packs every public package of the workspace.
 *
 * @param {ReleaseFolder} release
 * @param {Publisher} publisher
 */
export function packPackages(release, publisher) {
  const packages = packageFolders(release.root)
    .map((directory) => ({ directory, manifest: readManifest(path.join(release.root, directory, "package.json")) }))
    .filter(({ manifest }) => !manifest.private)
    .map(({ directory, manifest }) => ({ directory, name: manifest.name }));
  const ours = new Set(packages.map(({ name }) => name));

  for (const pkg of packages) {
    packPackage(release, pkg, ours, publisher);
  }
}
