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
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const { values } = parseArgs({ options: { repo: { type: "string", default: process.env.GITHUB_REPOSITORY ?? "CERTIFIE/qualis" } } });
const [owner, repoName] = values.repo.split("/");
const scope = `@${owner.toLowerCase()}`;
const repoUrl = `https://github.com/${owner}/${repoName}`;

const OUT = path.join(root, "release");
const NPM = path.join(OUT, "npm");
const NPMJS = path.join(OUT, "npmjs");
const ASSETS = path.join(OUT, "assets");
const TMP = path.join(OUT, "tmp");

rmSync(OUT, { recursive: true, force: true });

for (const dir of [NPM, NPMJS, ASSETS, TMP]) {
  mkdirSync(dir, { recursive: true });
}

const run = (cmd, args, cwd = root) => execFileSync(cmd, args, { cwd, stdio: ["ignore", "pipe", "inherit"], encoding: "utf8" }).trim();
const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));
const version = readJson(path.join(root, "package.json")).version;

/** qualis -> @certifie/qualis, @qualis/core -> @certifie/qualis-core */
const scopedName = (name) => (name.startsWith("@qualis/") ? `${scope}/qualis-${name.slice("@qualis/".length)}` : `${scope}/${name}`);

// 1. npm packages ------------------------------------------------------------------------------------------------
const packages = [];

for (const dir of ["packages", "plugins"]) {
  for (const name of readdirSync(path.join(root, dir))) {
    const file = path.join(root, dir, name, "package.json");

    if (!existsSync(file)) {
      continue;
    }

    const json = readJson(file);

    if (!json.private) {
      packages.push({ dir: path.join(dir, name), name: json.name });
    }
  }
}

const ours = new Set(packages.map((p) => p.name));

for (const pkg of packages) {
  const work = path.join(TMP, pkg.name.replace(/[@/]/g, "_"));

  mkdirSync(work, { recursive: true });
  // pnpm pack replaces workspace:* with the exact version.
  run("pnpm", ["pack", "--pack-destination", work], path.join(root, pkg.dir));
  const tgz = readdirSync(work).find((f) => f.endsWith(".tgz"));

  run("tar", ["-xzf", tgz], work);
  const manifestFile = path.join(work, "package", "package.json");
  const manifest = readJson(manifestFile);

  manifest.name = scopedName(pkg.name);

  for (const field of ["dependencies", "optionalDependencies", "peerDependencies"]) {
    for (const [dep, range] of Object.entries(manifest[field] ?? {})) {
      if (ours.has(dep)) {
        manifest[field][dep] = `npm:${scopedName(dep)}@${range.replace(/^[\^~]/, "")}`;
      }
    }
  }

  manifest.repository = { type: "git", url: `git+${repoUrl}.git`, directory: pkg.dir };

  // `qualis ui` starts the web UI package under its published name.
  if (pkg.name === "qualis") {
    manifest.qualis = { ui: scopedName("@qualis/ui") };
  }

  manifest.homepage = `https://${owner.toLowerCase()}.github.io/${repoName}/`;
  manifest.bugs = { url: `${repoUrl}/issues` };
  // Scoped packages are private by default on npmjs: these are public (GitHub Packages ignores the field).
  manifest.publishConfig = { access: "public" };

  // Apache-2.0 section 4: every redistributed package carries the license and the attribution notices.
  for (const file of ["LICENSE", "NOTICE"]) {
    cpSync(path.join(root, file), path.join(work, "package", file));
  }

  if (Array.isArray(manifest.files)) {
    manifest.files = [...new Set([...manifest.files, "LICENSE", "NOTICE"])];
  }

  // The page of the package on npmjs shows its README.
  const readme = path.join(work, "package", "README.md");

  if (!existsSync(readme)) {
    writeFileSync(readme, packageReadme(pkg.name, manifest));
  }

  writeFileSync(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`);
  const packed = run("npm", ["pack", "--json", "--pack-destination", NPM, "./package"], work);
  const filename = JSON.parse(packed)[0].filename;

  cpSync(path.join(NPM, filename), path.join(ASSETS, filename));
  console.log(`npm    ${manifest.name}@${version}  ->  release/npm/${filename}`);

  if (pkg.name === "qualis") {
    // The same CLI under its own name, for npmjs only. Its dependencies stay the scoped packages.
    manifest.name = "qualis";
    writeFileSync(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`);
    const unscoped = JSON.parse(run("npm", ["pack", "--json", "--pack-destination", NPMJS, "./package"], work))[0].filename;

    console.log(`npm    qualis@${version}  ->  release/npmjs/${unscoped}`);
  }
}

// 1b. Web UI -------------------------------------------------------------------------------------------------------
// @<owner>/qualis-ui with the `qualis-ui` command: the Next.js standalone build of apps/ui (pnpm --filter @qualis/ui
// build), whose node_modules npm would not pack, so next, react and react-dom become its dependencies instead
// (everything else is bundled in the build). The documentation pages shown under /docs come from docs/site/app.
{
  const ui = path.join(root, "apps/ui");
  const standalone = path.join(ui, ".next/standalone/apps/ui");

  if (!existsSync(path.join(standalone, "server.js"))) {
    throw new Error("apps/ui is not built: run `pnpm --filter @qualis/ui build` first.");
  }

  const docs = path.join(root, "docs/site/app");

  if (!existsSync(path.join(docs, "nav.json"))) {
    throw new Error("docs/site/app is missing: run `pnpm --filter @qualis/docs build` first.");
  }

  const source = readJson(path.join(ui, "package.json"));
  const work = path.join(TMP, "ui", "package");
  const server = path.join(work, "server");

  mkdirSync(server, { recursive: true });
  cpSync(standalone, server, { recursive: true, filter: (src) => src !== path.join(standalone, "node_modules") && src !== path.join(standalone, "package.json") });
  cpSync(path.join(ui, ".next/static"), path.join(server, ".next/static"), { recursive: true });
  cpSync(path.join(ui, "public"), path.join(server, "public"), { recursive: true });
  cpSync(docs, path.join(work, "docs"), { recursive: true });
  cpSync(path.join(ui, "bin"), path.join(work, "bin"), { recursive: true });

  for (const file of ["LICENSE", "NOTICE"]) {
    cpSync(path.join(root, file), path.join(work, file));
  }

  const runtime = ["next", "react", "react-dom"];
  const manifest = {
    name: scopedName(source.name),
    version,
    description: source.description,
    license: source.license,
    type: "module",
    bin: { "qualis-ui": "./bin/qualis-ui.mjs" },
    files: ["bin", "server", "docs", "README.md", "LICENSE", "NOTICE"],
    engines: { node: ">=20.19" },
    dependencies: Object.fromEntries(runtime.map((dep) => [dep, source.dependencies[dep]])),
    repository: { type: "git", url: `git+${repoUrl}.git`, directory: "apps/ui" },
    homepage: `https://${owner.toLowerCase()}.github.io/${repoName}/`,
    bugs: { url: `${repoUrl}/issues` },
    publishConfig: { access: "public" },
  };

  writeFileSync(path.join(work, "package.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  writeFileSync(
    path.join(work, "README.md"),
    `# ${manifest.name}

${manifest.description}

\`\`\`bash
npm install --global ${manifest.name}
qualis-ui start
\`\`\`

\`qualis-ui start [dir]\` serves the UI on http://127.0.0.1:3000 (or the next free port) and imports \`dir\`, by default the
current folder, if it contains analyses written by \`qualis analyze\` (\`.qualis/report.json\`). Options: \`--port\`, \`--host\`,
\`--data\` (default \`~/.qualis-ui\`), \`--browse-root\`, \`--no-import\`, \`--open\`; \`qualis-ui --help\` lists them.

Without installing it: \`npx ${manifest.name} start\`. The UI is also published as a Docker image:
\`ghcr.io/${owner.toLowerCase()}/${repoName.toLowerCase()}-ui\`.

- Documentation: ${manifest.homepage}
- Source code: ${repoUrl} (\`apps/ui\`)
- License: Apache-2.0
`,
  );
  const filename = JSON.parse(run("npm", ["pack", "--json", "--pack-destination", NPM, "./package"], path.dirname(work)))[0].filename;

  cpSync(path.join(NPM, filename), path.join(ASSETS, filename));
  console.log(`npm    ${manifest.name}@${version}  ->  release/npm/${filename}`);
}

/** Short README of a package that has none: what it is and where the documentation is. */
function packageReadme(sourceName, manifest) {
  const site = `https://${owner.toLowerCase()}.github.io/${repoName}/`;
  const install =
    sourceName === "qualis"
      ? `\`\`\`bash\nnpm install --global ${scope}/qualis\nqualis analyze\n\`\`\`\n\nOr as a development dependency of a project: \`npm install --save-dev ${scope}/qualis\`, then \`npx qualis analyze\`.`
      : `This package is installed with the \`qualis\` command line (\`npm install --global ${scope}/qualis\`). To use it on its own, install it under its source name, so that the imports work unchanged:\n\n\`\`\`bash\nnpm install ${sourceName}@npm:${manifest.name}\n\`\`\``;

  return `# ${manifest.name}

${manifest.description ?? "Part of Qualis, open static code analysis."}

${install}

- Documentation: ${site}
- Source code: ${repoUrl} (\`${manifest.repository.directory}\`)
- License: Apache-2.0
`;
}

// 2. Standalone qualis command ------------------------------------------------------------------------------------
const bundleName = `qualis-${version}`;
const bundle = path.join(TMP, bundleName);

// A flat node_modules (no symlinks), so that the archive also works on Windows.
run("pnpm", ["--filter", "qualis", "deploy", "--prod", "--legacy", "--config.node-linker=hoisted", bundle]);
rmSync(path.join(bundle, "node_modules", ".bin"), { recursive: true, force: true });

for (const file of ["LICENSE", "NOTICE"]) {
  cpSync(path.join(root, file), path.join(bundle, file));
}

writeFileSync(
  path.join(bundle, "README.txt"),
  `Qualis ${version}: the qualis command with all its dependencies.

Requirements: Node.js 20.19 or later. Optional: .NET SDK 10 for the Roslyn rule pack.

Run it in place:        node ${bundleName}/dist/bin.js analyze path/to/project
Or install it globally: npm install --global ./${bundleName}

Documentation: https://${owner.toLowerCase()}.github.io/${repoName}/
Source code:   ${repoUrl}
`,
);
run("tar", ["-czf", path.join(ASSETS, `${bundleName}.tar.gz`), bundleName], TMP);
run("zip", ["-qr", "-y", path.join(ASSETS, `${bundleName}.zip`), bundleName], TMP);
console.log(`bundle release/assets/${bundleName}.tar.gz, .zip`);

// 3. Documentation site -------------------------------------------------------------------------------------------
const site = path.join(root, "docs", "site");

if (existsSync(path.join(site, "index.html"))) {
  // site/app holds the same pages as data for the web UI: not part of the static site.
  run("zip", ["-qr", path.join(ASSETS, `qualis-docs-${version}.zip`), ".", "-x", "app/*"], site);
  console.log(`docs   release/assets/qualis-docs-${version}.zip`);
} else {
  console.warn("docs/site not built: the documentation archive is skipped.");
}

// 4. Checksums ----------------------------------------------------------------------------------------------------
const sums = readdirSync(ASSETS)
  .sort()
  .map((f) => `${createHash("sha256").update(readFileSync(path.join(ASSETS, f))).digest("hex")}  ${f}`);

writeFileSync(path.join(ASSETS, "SHA256SUMS.txt"), `${sums.join("\n")}\n`);
rmSync(TMP, { recursive: true, force: true });
