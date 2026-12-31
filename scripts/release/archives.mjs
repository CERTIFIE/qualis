import { existsSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { bundleReadme } from "./readmes.mjs";
import { untouched } from "./untouched.mjs";
/** @import { Publisher } from "./publisher.mjs" */
/** @import { ReleaseFolder } from "./release-folder.mjs" */

/**
 * Archives the qualis command with all its dependencies: no registry is needed to install it.
 *
 * @param {ReleaseFolder} release
 * @param {Publisher} publisher
 */
export function archiveCommand(release, publisher) {
  const name = `qualis-${release.version}`;
  const bundle = path.join(release.tmp, name);

  // A flat node_modules (no symlinks), so that the archive also works on Windows.
  // pnpm also relinks the commands of this checkout, notes that it is installed for production, and writes links next
  // to the package.
  const changed = ["node_modules/.bin", "node_modules/.pnpm-workspace-state-v1.json", "packages/cli/release"];

  untouched(
    changed.map((file) => path.join(release.root, file)),
    path.join(release.tmp, "installation"),
    () =>
      release.run("pnpm", [
        "--filter",
        "qualis",
        "deploy",
        "--prod",
        "--legacy",
        "--config.node-linker=hoisted",
        bundle,
      ]),
  );

  rmSync(path.join(bundle, "node_modules", ".bin"), { recursive: true, force: true });
  release.addLicense(bundle);
  writeFileSync(path.join(bundle, "README.txt"), bundleReadme(name, release.version, publisher));
  release.run("tar", ["-czf", path.join(release.assets, `${name}.tar.gz`), name], release.tmp);
  release.run("zip", ["-qr", "-y", path.join(release.assets, `${name}.zip`), name], release.tmp);
  console.log(`bundle release/assets/${name}.tar.gz, .zip`);
}

/**
 * Archives the static documentation site.
 *
 * @param {ReleaseFolder} release
 */
export function archiveDocs(release) {
  const site = path.join(release.root, "docs", "site");
  const archive = `qualis-docs-${release.version}.zip`;

  if (!existsSync(path.join(site, "index.html"))) {
    console.warn("docs/site not built: the documentation archive is skipped.");

    return;
  }

  // site/data holds the same pages as data for the web UI: not part of the static site.
  release.run("zip", ["-qr", path.join(release.assets, archive), ".", "-x", "data/*"], site);
  console.log(`docs   release/assets/${archive}`);
}
