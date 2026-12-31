// Computes the release version for the CI and, with --apply, writes it into every workspace package.json.
//
//   node scripts/release/version.mjs --tag v0.2.0                -> 0.2.0          (stable: npm tag "latest")
//   node scripts/release/version.mjs --tag v0.2.0-beta.1         -> 0.2.0-beta.1   (prerelease: npm tag "beta")
//   node scripts/release/version.mjs                             -> version of the root package.json (not a release)
//   node scripts/release/version.mjs --tag v0.2.0 --apply
//
// Releases are made by pushing a tag vX.Y.Z (or vX.Y.Z-<prerelease>): the tag is the version, package.json does
// not need to be changed. Prints the version on stdout; in GitHub Actions it also writes version, tag, channel and
// prerelease to $GITHUB_OUTPUT.
import { appendFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { actionsOutputs, applyVersion, versionOfCheckout, versionOfTag } from "./release-version.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const { values } = parseArgs({
  options: {
    tag: { type: "string" },
    apply: { type: "boolean", default: false },
  },
});

const version = values.tag === undefined ? versionOfCheckout(root) : versionOfTag(values.tag);

if (values.apply) {
  const count = applyVersion(root, version);

  console.error(`Version ${version} written to ${count} package.json files.`);
}

console.log(version);

if (process.env.GITHUB_OUTPUT) {
  appendFileSync(process.env.GITHUB_OUTPUT, actionsOutputs(version));
}
