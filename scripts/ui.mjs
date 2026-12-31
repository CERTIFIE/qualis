// `pnpm ui [folder...]` from a checkout of the repository: serves the web UI on the projects of these folders (default:
// the checkout itself), and below QUALIS_BROWSE_ROOT when it is set. The UI reads the .qualis folders and writes
// nothing. `pnpm ui --dev` runs the development server instead. Builds the UI the first time and whenever its sources are newer
// than the build.
import { spawnSync, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { staleBuild } from "./ui-build.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dev = process.argv.includes("--dev");
const named = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));
const folders = (named.length > 0 ? named : [root]).map((folder) => path.resolve(folder));
const port = process.env.PORT ?? "3000";
const host = process.env.QUALIS_HOST ?? "127.0.0.1";
const pnpm = process.platform === "win32" ? "pnpm.cmd" : "pnpm";

/**
 * Runs pnpm in the checkout; says whether it succeeded.
 *
 * @param {string[]} args
 */
function run(...args) {
  return spawnSync(pnpm, args, { cwd: root, stdio: "inherit" }).status === 0;
}

/** Builds what the server needs; says whether it is there. */
function prepare() {
  if (dev) {
    return run("exec", "tsc", "-b", "packages/schema", "packages/i18n");
  }

  const reason = staleBuild(root);

  if (reason === null) {
    return true;
  }

  console.log(`Building the web UI (${reason})…`);

  return run("ui:build");
}

/** The documentation under /docs: the pages pnpm docs:build writes in docs/site/data. */
function prepareDocs() {
  if (existsSync(path.join(root, "docs/site/data/nav.json"))) {
    return;
  }

  console.log("Building the documentation (first run)…");

  if (!run("docs:build")) {
    console.warn("The documentation could not be built: /docs explains how to build it.");
  }
}

/** Serves the UI; the process ends with the server. */
function serve() {
  const browseRoot = process.env.QUALIS_BROWSE_ROOT;
  const below = browseRoot ? `, and below ${browseRoot}` : "";
  const shownHost = host === "0.0.0.0" ? "localhost" : host;

  console.log(`Qualis web UI: http://${shownHost}:${port}  (projects of: ${folders.join(", ")}${below})`);

  // Only this computer can reach the UI (it has no login); QUALIS_HOST=0.0.0.0 serves it on the network.
  const server = spawn(pnpm, ["exec", "next", dev ? "dev" : "start", "-H", host, "-p", port], {
    cwd: path.join(root, "packages/ui"),
    stdio: "inherit",
    env: { ...process.env, QUALIS_FOLDERS: folders.join(path.delimiter) },
  });

  server.on("exit", (code) => process.exit(code ?? 0));
}

if (!prepare()) {
  process.exit(1);
}

prepareDocs();
serve();
