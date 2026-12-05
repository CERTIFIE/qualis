// `pnpm ui` from a checkout of the repository: serves the web UI. Projects and uploaded analyses are kept in
// <repo>/.qualis-ui (QUALIS_DATA_DIR); "Import project" browses the home directory (QUALIS_BROWSE_ROOT).
// `pnpm ui --dev` runs the development server instead. Builds the UI the first time and whenever its sources are newer
// than the build.
import { spawnSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ui = path.join(root, "apps/ui");
const dev = process.argv.includes("--dev");
const dataDir = process.env.QUALIS_DATA_DIR ?? path.join(root, ".qualis-ui");
const browseRoot = process.env.QUALIS_BROWSE_ROOT ?? os.homedir();
const port = process.env.PORT ?? "3000";
const host = process.env.QUALIS_HOST ?? "127.0.0.1";
const pnpm = process.platform === "win32" ? "pnpm.cmd" : "pnpm";
const run = (args, cwd = root) => spawnSync(pnpm, args, { cwd, stdio: "inherit" }).status ?? 1;

/** The newest modification time of the files under `dir` (dependencies and build output left out). */
function newest(dir) {
  let latest = 0;

  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".next" || entry.name === "dist" || entry.name.startsWith(".turbo")) {
      continue;
    }

    const file = path.join(dir, entry.name);

    latest = Math.max(latest, entry.isDirectory() ? newest(file) : entry.isFile() ? statSync(file).mtimeMs : 0);
  }

  return latest;
}

/** Why the UI must be built: never built, or built before its sources (or the report schema) last changed. */
function staleBuild() {
  const buildId = path.join(ui, ".next", "BUILD_ID");

  if (!existsSync(buildId)) {
    return "first run";
  }

  const built = statSync(buildId).mtimeMs;
  const changed = Math.max(newest(ui), newest(path.join(root, "packages/schema/src")), newest(path.join(root, "packages/schema/schemas")));

  // An old build keeps serving old code, without the protections added since (host and origin checks).
  return changed > built ? "the sources changed since the last build" : null;
}

if (dev) {
  if (run(["exec", "tsc", "-b", "packages/schema"]) !== 0) {
    process.exit(1);
  }
} else {
  const reason = staleBuild();

  if (reason) {
    console.log(`Building the web UI (${reason})…`);

    if (run(["ui:build"]) !== 0) {
      process.exit(1);
    }
  }
}

// The documentation under /docs: the pages pnpm docs:build writes in docs/site/app.
if (!existsSync(path.join(root, "docs/site/app/nav.json"))) {
  console.log("Building the documentation (first run)…");

  if (run(["docs:build"]) !== 0) {
    console.warn("The documentation could not be built: /docs explains how to build it.");
  }
}

mkdirSync(dataDir, { recursive: true });
console.log(`Qualis web UI: http://${host === "0.0.0.0" ? "localhost" : host}:${port}  (data: ${dataDir}, import from: ${browseRoot})`);
// Only this computer can reach the UI (it has no login); QUALIS_HOST=0.0.0.0 serves it on the network.
const server = spawn(pnpm, ["exec", "next", dev ? "dev" : "start", "-H", host, "-p", port], {
  cwd: ui,
  stdio: "inherit",
  env: { ...process.env, QUALIS_DATA_DIR: dataDir, QUALIS_BROWSE_ROOT: browseRoot },
});

server.on("exit", (code) => process.exit(code ?? 0));
