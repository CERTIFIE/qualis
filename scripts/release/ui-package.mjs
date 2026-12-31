import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { uiReadme } from "./readmes.mjs";
import { readManifest, writeManifest } from "./workspace.mjs";
/** @import { Publisher } from "./publisher.mjs" */
/** @import { ReleaseFolder } from "./release-folder.mjs" */

const RUNTIME = ["next", "react", "react-dom"];

// The Next.js standalone build of packages/ui (pnpm --filter @qualis/ui build) has node_modules that npm would not pack,
// so next, react and react-dom become dependencies of the package instead: everything else is bundled in the build.
// The documentation pages shown under /docs come from docs/site/data.

/**
 * Packs the web UI with its `qualis-ui` command.
 *
 * @param {ReleaseFolder} release
 * @param {Publisher} publisher
 */
export function packUi(release, publisher) {
  const ui = path.join(release.root, "packages/ui");
  const standalone = path.join(ui, ".next/standalone/packages/ui");
  const docs = path.join(release.root, "docs/site/data");

  if (!existsSync(path.join(standalone, "server.js"))) {
    throw new Error("packages/ui is not built: run `pnpm --filter @qualis/ui build` first.");
  }

  if (!existsSync(path.join(docs, "nav.json"))) {
    throw new Error("docs/site/data is missing: run `pnpm --filter @qualis/docs build` first.");
  }

  const source = readManifest(path.join(ui, "package.json"));
  const name = publisher.scopedName(source.name);
  const work = path.join(release.tmp, "ui", "package");
  const server = path.join(work, "server");

  mkdirSync(server, { recursive: true });

  cpSync(standalone, server, {
    recursive: true,
    filter: (src) => src !== path.join(standalone, "node_modules") && src !== path.join(standalone, "package.json"),
  });

  cpSync(path.join(ui, ".next/static"), path.join(server, ".next/static"), { recursive: true });
  cpSync(path.join(ui, "public"), path.join(server, "public"), { recursive: true });
  cpSync(docs, path.join(work, "docs"), { recursive: true });
  cpSync(path.join(ui, "bin"), path.join(work, "bin"), { recursive: true });
  release.addLicense(work);

  writeManifest(path.join(work, "package.json"), {
    name,
    version: release.version,
    description: source.description,
    license: source.license,
    type: "module",
    bin: { "qualis-ui": "./bin/qualis-ui.mjs" },
    files: ["bin", "server", "docs", "README.md", "LICENSE", "NOTICE"],
    engines: { node: ">=20.19" },
    dependencies: Object.fromEntries(RUNTIME.map((dependency) => [dependency, source.dependencies?.[dependency]])),
    ...publisher.manifestFields("packages/ui"),
  });

  writeFileSync(path.join(work, "README.md"), uiReadme(name, source.description, publisher));
  console.log(`npm    ${name}@${release.version}  ->  release/npm/${release.packScoped(path.dirname(work))}`);
}
