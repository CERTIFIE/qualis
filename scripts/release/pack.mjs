// Builds the release artifacts into release/ (run after `pnpm build`, `pnpm --filter @qualis/docs build` and
// `pnpm --filter @qualis/ui build`):
//
//   release/npm/*.tgz           the publishable packages, scoped with the owner (@<owner>/qualis, @<owner>/qualis-core, ...),
//                               published both on GitHub Packages and on npmjs (registry.npmjs.org)
//                               (with @<owner>/qualis-ui, the web UI and its `qualis-ui start` command)
//   release/npmjs/*.tgz         the CLI also as the unscoped "qualis" package, published only on npmjs
//                               (GitHub Packages rejects unscoped names), so that `npm install --global qualis` works
//   release/assets/qualis-<version>.tar.gz|.zip   the qualis command with all its dependencies (no registry needed)
//   release/assets/qualis-docs-<version>.zip     the static documentation site
//   release/assets/*.tgz, SHA256SUMS.txt          copies of the npm tarballs and the checksums of every asset
//
// GitHub Packages only accepts npm packages scoped with the owner of the repository, so the @qualis/* packages are
// published as @<owner>/qualis-*. Their dependencies on each other become npm aliases
// ("@qualis/core": "npm:@<owner>/qualis-core@<version>"), so the code keeps importing @qualis/* unchanged.
// The tarballs name no registry: the pipeline chooses it when it publishes them.
//
//   node scripts/release/pack.mjs [--repo CERTIFIE/qualis]
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { archiveCommand, archiveDocs } from "./archives.mjs";
import { packPackages } from "./npm-packages.mjs";
import { Publisher } from "./publisher.mjs";
import { ReleaseFolder } from "./release-folder.mjs";
import { packUi } from "./ui-package.mjs";

const { values } = parseArgs({
  options: { repo: { type: "string", default: process.env.GITHUB_REPOSITORY ?? "CERTIFIE/qualis" } },
});

const publisher = new Publisher(values.repo);
const release = new ReleaseFolder(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."));

packPackages(release, publisher);
packUi(release, publisher);
archiveCommand(release, publisher);
archiveDocs(release);
release.close();
