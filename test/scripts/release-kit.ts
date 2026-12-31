import { FakeCheckout } from "./script-kit.js";

/**
 * `pnpm pack` archives the current folder; `pnpm deploy` writes the command with its dependencies and, as the real one,
 * changes the installation it runs in. It fails when `DEPLOY_FAILS` is set.
 */
const PNPM = `
if [ "$1" = pack ]; then
  mkdir "$3/copy" && cp -R . "$3/copy/package" && tar -czf "$3/packed.tgz" -C "$3/copy" package && rm -r "$3/copy"
else
  for bundle; do :; done
  echo "$*" > "$DEPLOYED"
  mv node_modules/.bin/tsc node_modules/.bin/.ignored_tsc
  echo other > node_modules/.bin/tsc
  echo production > node_modules/.pnpm-workspace-state-v1.json
  mkdir -p packages/cli/release/tmp/node_modules/.bin
  [ -z "$DEPLOY_FAILS" ] || exit 1
  mkdir -p "$bundle/node_modules/.bin" "$bundle/dist"
  echo bin > "$bundle/dist/bin.js"
  echo link > "$bundle/node_modules/.bin/tsc"
fi`;

/** `npm pack --json --pack-destination <dir> ./package`, with the file name npm gives. */
const NPM = `
name=$(sed -n 's/^  "name": "\\(.*\\)",$/\\1/p' package/package.json | sed 's/^@//; s|/|-|')
version=$(sed -n 's/^  "version": "\\(.*\\)",$/\\1/p' package/package.json)
tar -czf "$4/$name-$version.tgz" package
echo "[{\\"filename\\": \\"$name-$version.tgz\\"}]"`;

/** A checkout of version 1.2.3 that is built and ready to be packed. */
export function createReleaseCheckout(): FakeCheckout {
  const checkout = new FakeCheckout("scripts/release");

  checkout.command("pnpm", PNPM);
  checkout.command("npm", NPM);
  checkout.write("package.json", { name: "root", version: "1.2.3" });
  checkout.write("node_modules/.bin/tsc", "the compiler");
  checkout.write("node_modules/.pnpm-workspace-state-v1.json", "development");
  checkout.write("LICENSE", "the license");
  checkout.write("NOTICE", "the notice");

  checkout.write("packages/cli/package.json", {
    name: "qualis",
    version: "1.2.3",
    description: "The command.",
    files: ["dist", "LICENSE"],
    dependencies: { "@qualis/core": "^1.2.3", yaml: "^2.0.0" },
    optionalDependencies: { "@qualis/demo": "1.2.3" },
  });

  checkout.write("packages/core/package.json", { name: "@qualis/core", version: "1.2.3" });
  checkout.write("packages/core/README.md", "The README of core.");
  checkout.write("packages/notes/README.md", "no manifest here");

  checkout.write("plugins/demo/package.json", {
    name: "@qualis/demo",
    version: "1.2.3",
    peerDependencies: { "@qualis/core": "~1.2.3" },
  });

  checkout.write("packages/ui/package.json", {
    name: "@qualis/ui",
    private: true,
    version: "1.2.3",
    description: "The web UI.",
    license: "Apache-2.0",
    dependencies: { next: "16.0.0", react: "19.0.0", "react-dom": "19.0.1", shiki: "3.0.0" },
  });

  checkout.write("packages/ui/.next/standalone/packages/ui/server.js", "server");
  checkout.write("packages/ui/.next/standalone/packages/ui/package.json", {});
  checkout.write("packages/ui/.next/standalone/packages/ui/node_modules/next/index.js", "next");
  checkout.write("packages/ui/.next/static/chunk.js", "chunk");
  checkout.write("packages/ui/public/icon.svg", "icon");
  checkout.write("packages/ui/bin/qualis-ui.mjs", "bin");
  checkout.write("docs/site/index.html", "index");
  checkout.write("docs/site/data/nav.json", "nav");
  checkout.write("release/old.txt", "from an earlier run");

  return checkout;
}
