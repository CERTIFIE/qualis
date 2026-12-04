#!/usr/bin/env node
// `qualis-ui start`: the Qualis web UI of the npm package (@<owner>/qualis-ui). Not used in a checkout of the
// repository, where `pnpm ui` serves apps/ui; scripts/release/pack.mjs puts this file in the package next to
//   server/   the Next.js standalone server (server.js, .next, public)
//   docs/     the documentation pages shown under /docs
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync } from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { name, version } = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));

const HELP = `qualis-ui ${version} – the Qualis web UI

Usage:
  qualis-ui start [dir]      Start the web UI and import dir (default: the project qualis-ui is installed in,
                             otherwise the current folder)

Options:
  -p, --port <n>             Port (default: 3000, or the next free one)
      --host <address>       Address to listen on (default: 127.0.0.1, only this computer)
      --data <dir>           Where the list of projects and uploaded analyses are kept (default: ~/.qualis-ui
                             when installed globally; a temporary folder when installed in a project)
      --browse-root <dir>    Folder "Import project" can browse (default: the home folder)
      --no-import            Do not import dir
      --open                 Open the browser

Server mode (sign-in, project roles, CI uploads): set QUALIS_AUTH and the variables in
docs/site "Server mode"; without them the UI has no login and serves only this computer.
  -V, --version              Print the version

The folder is imported as a project if it contains analyses (.qualis/report.json, written by qualis analyze), or as
a solution if it was last analysed as one or has projects with analyses in its subfolders. Installed in a project,
the UI forgets everything when it stops, so the next start shows the project as it is then. Stop it with Ctrl+C.
`;

const [command, ...rest] = process.argv.slice(2);
if (command === "--version" || command === "-V") {
  console.log(version);
  process.exit(0);
}
if (command === undefined || command === "help" || command === "--help" || command === "-h") {
  process.stdout.write(HELP);
  process.exit(0);
}
if (command !== "start") {
  process.stderr.write(`Unknown command "${command}".\n\n${HELP}`);
  process.exit(2);
}

let options;
try {
  options = parseArgs({
    args: rest,
    allowPositionals: true,
    options: {
      port: { type: "string", short: "p" },
      host: { type: "string" },
      data: { type: "string" },
      "browse-root": { type: "string" },
      "no-import": { type: "boolean" },
      open: { type: "boolean" },
    },
  });
} catch (error) {
  process.stderr.write(`${error.message}\n\n${HELP}`);
  process.exit(2);
}
const { values, positionals } = options;

// Installed in a project (npm install --save-dev, then npx qualis-ui start): the UI shows that project as it is now.
// Its data lives in a temporary folder removed on exit, so every start imports the project's .qualis afresh and
// nothing is left behind. Installed globally (or run from the npx cache): the UI remembers the
// imported projects in ~/.qualis-ui and browses the home folder. --data and --browse-root override both.
const project = projectOf(root);
const folder = path.resolve(positionals[0] ?? project ?? ".");
if (!existsSync(folder)) fail(`${folder} does not exist.`);
const home = os.homedir();
const persistent = Boolean(values.data ?? process.env.QUALIS_DATA_DIR) || !project;
const dataDir = persistent
  ? path.resolve(values.data ?? process.env.QUALIS_DATA_DIR ?? path.join(home, ".qualis-ui"))
  : mkdtempSync(path.join(os.tmpdir(), "qualis-ui-"));
if (!persistent) {
  const cleanup = () => rmSync(dataDir, { recursive: true, force: true });
  process.on("exit", cleanup);
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(signal, () => process.exit(0));
}
// The UI imports only folders inside the browse root, and never the root itself as a solution: the home folder, or
// the folder's parent when it is outside it.
const browseRoot = path.resolve(values["browse-root"] ?? process.env.QUALIS_BROWSE_ROOT ?? (inside(home, folder) && folder !== home ? home : path.dirname(folder)));
const host = values.host ?? "127.0.0.1";
const requested = values.port ?? process.env.PORT;
if (requested !== undefined && !/^\d+$/.test(requested)) fail(`--port must be a number, not "${requested}".`);
const port = requested !== undefined ? Number(requested) : await freePort(host, 3000, 20);
if (requested !== undefined && !(await isFree(host, port))) fail(`Port ${port} is already in use: choose another with --port.`);

mkdirSync(dataDir, { recursive: true });
Object.assign(process.env, {
  NODE_ENV: "production",
  NEXT_TELEMETRY_DISABLED: "1",
  PORT: String(port),
  // Next.js reads HOSTNAME, which many shells set to the computer's name.
  HOSTNAME: host,
  QUALIS_DATA_DIR: dataDir,
  QUALIS_BROWSE_ROOT: browseRoot,
  QUALIS_DOCS_DIR: path.join(root, "docs"),
});

// The standalone server changes the working directory and starts listening.
await import(pathToFileURL(path.join(root, "server", "server.js")).href);

const local = `http://${host === "0.0.0.0" || host === "::" ? "localhost" : host.includes(":") ? `[${host}]` : host}:${port}`;
await waitForServer(local);
// Server mode (QUALIS_AUTH set): people sign in and analyses arrive with `qualis upload`; nothing is imported.
const serverMode = !["", "none", "off"].includes((process.env.QUALIS_AUTH ?? "").trim().toLowerCase());
let page = "/";
if (!values["no-import"] && !serverMode) page = await importFolder(local, folder);
console.log(`\nQualis UI ${version}: ${local}${page === "/" ? "" : page}`);
if (serverMode) console.log(`  server mode: sign-in required (${process.env.QUALIS_AUTH}), open ${process.env.QUALIS_PUBLIC_URL ?? local}`);
console.log(`  data: ${persistent ? dataDir : "temporary (installed in this project: nothing is kept after Ctrl+C)"}`);
console.log(`  import from: ${browseRoot}`);
console.log("  stop: Ctrl+C\n");
if (values.open) openBrowser(`${local}${page}`);

/**
 * Imports the folder as it was last analysed: as a project, or as a solution when its .qualis/solution.json is newer
 * than its own report.json (or it has none, and its projects are in subfolders). Returns the page to open.
 */
async function importFolder(base, dir) {
  if (dir === home && browseRoot === home) {
    console.log(`\n${dir} is the home folder: nothing imported. Use "Import project" in the UI.`);
    return "/";
  }
  const post = async (url, body) => {
    const response = await fetch(`${base}${url}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    return response.json().catch(() => ({}));
  };
  try {
    const isSolution = analysedAsSolution(dir);
    const project = isSolution ? { status: "solution" } : await post("/api/projects", { path: dir });
    if (project.status === "imported" || project.status === "linked" || project.status === "already") {
      if (project.status !== "already") console.log(`\nImported project ${project.name} from ${dir}`);
      return `/p/${encodeURIComponent(project.key)}`;
    }
    if (project.status === "conflict") {
      console.log(`\n${dir} has the analyses of project ${project.key}, already imported from ${project.folder}.`);
      return "/";
    }
    const solution = await post("/api/solutions/import", { path: dir });
    if (solution.status === "imported" || solution.status === "updated") {
      if (solution.status === "imported") console.log(`\nImported ${solution.projects} project(s) of ${dir} as solution ${solution.name}`);
      if (isSolution) await forgetRootProject(base, dir);
      return `/s/${encodeURIComponent(solution.id)}`;
    }
    console.log(`\nNo analyses in ${dir}: run "qualis analyze" there, or import a project from the UI.`);
  } catch (error) {
    console.warn(`\n${dir} could not be imported: ${error.message}`);
  }
  return "/";
}

/** The folder was analysed as a solution after (or instead of) as one project: its solution.json is the newer file. */
function analysedAsSolution(dir) {
  const time = (file) => {
    try {
      return statSync(path.join(dir, ".qualis", file)).mtimeMs;
    } catch {
      return null;
    }
  };
  const solution = time("solution.json");
  const report = time("report.json");
  return solution !== null && (report === null || solution >= report);
}

/**
 * A folder imported earlier as one project and now analysed as a solution: the old project only shows the
 * single-project analyses, so it is removed from the UI (its files are not touched). Kept when it has uploaded
 * analyses, which removing it would delete.
 */
async function forgetRootProject(base, dir) {
  try {
    const projects = await (await fetch(`${base}/api/projects`)).json();
    const real = realpathSync(dir);
    for (const p of projects) {
      if (!p.folder || p.solution || realpathSync(p.folder) !== real) continue;
      if (p.uploads > 0) {
        console.log(`Project ${p.name} was imported from this folder before it became a solution: remove it from its menu once you no longer need its analyses.`);
        continue;
      }
      await fetch(`${base}/api/projects/${encodeURIComponent(p.key)}`, { method: "DELETE" });
      console.log(`Removed project ${p.name} from the UI: this folder is now analysed as a solution.`);
    }
  } catch {
    // only tidying up
  }
}

/** The project folder whose node_modules contains this package (a local install), or null (global, npx cache). */
function projectOf(packageRoot) {
  const real = realpathSync(packageRoot);
  // The first node_modules: pnpm keeps the real files in <project>/node_modules/.pnpm/.../node_modules.
  const at = real.indexOf(`${path.sep}node_modules${path.sep}`);
  if (at < 0) return null;
  const owner = real.slice(0, at);
  // Not a project: the npx and pnpm dlx caches, the global folders of pnpm (global/<n>) and yarn (yarn/global), and a
  // global npm install (<prefix>/lib, which has no package.json).
  if (/[\\/](_npx|dlx)[\\/]/.test(real) || /[\\/]global[\\/]\d+$/.test(owner) || /[\\/]yarn[\\/]global$/.test(owner)) return null;
  return existsSync(path.join(owner, "package.json")) ? owner : null;
}

async function waitForServer(base) {
  for (let i = 0; i < 300; i++) {
    try {
      if ((await fetch(`${base}/api/health`)).ok) return;
    } catch {
      // not listening yet
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  fail(`The server did not answer on ${base}.`);
}

function isFree(hostname, candidate) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once("error", () => resolve(false));
    server.listen(candidate, hostname, () => server.close(() => resolve(true)));
  });
}

async function freePort(hostname, first, tries) {
  for (let candidate = first; candidate < first + tries; candidate++) if (await isFree(hostname, candidate)) return candidate;
  fail(`Ports ${first}-${first + tries - 1} are in use: choose one with --port.`);
}

function inside(parent, child) {
  const real = (p) => {
    try {
      return realpathSync(p);
    } catch {
      return p;
    }
  };
  const relative = path.relative(real(parent), real(child));
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

function openBrowser(url) {
  const [cmd, args] =
    process.platform === "darwin" ? ["open", [url]] : process.platform === "win32" ? ["cmd", ["/c", "start", "", url]] : ["xdg-open", [url]];
  spawn(cmd, args, { stdio: "ignore", detached: true }).on("error", () => {}).unref();
}

function fail(message) {
  process.stderr.write(`${name}: ${message}\n`);
  process.exit(2);
}
