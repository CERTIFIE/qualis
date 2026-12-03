#!/usr/bin/env node
// `qualis-ui start`: the Qualis web UI of the npm package (@<owner>/qualis-ui). Not used in a checkout of the
// repository, where `pnpm ui` serves apps/ui; scripts/release/pack.mjs puts this file in the package next to
//   server/   the Next.js standalone server (server.js, .next, public)
//   docs/     the documentation pages shown under /docs
import { existsSync, mkdirSync, readFileSync, realpathSync } from "node:fs";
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
  qualis-ui start [dir]      Start the web UI and import dir (default: the current folder)

Options:
  -p, --port <n>             Port (default: 3000, or the next free one)
      --host <address>       Address to listen on (default: 127.0.0.1, only this computer)
      --data <dir>           Where the list of projects and uploaded analyses are kept (default: ~/.qualis-ui)
      --browse-root <dir>    Folder "Import project" can browse (default: the home folder)
      --no-import            Do not import dir
      --open                 Open the browser
  -V, --version              Print the version

The folder is imported as a project if it contains analyses (.qualis/report.json, written by qualis analyze), or as
a solution if it was analysed as one or has projects with analyses in its subfolders. Stop the UI with Ctrl+C.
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

const folder = path.resolve(positionals[0] ?? ".");
if (!existsSync(folder)) fail(`${folder} does not exist.`);
const home = os.homedir();
const dataDir = path.resolve(values.data ?? process.env.QUALIS_DATA_DIR ?? path.join(home, ".qualis-ui"));
// The UI imports only folders inside the browse root: a folder outside the home folder becomes the root itself.
const browseRoot = path.resolve(values["browse-root"] ?? process.env.QUALIS_BROWSE_ROOT ?? (inside(home, folder) ? home : folder));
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
let page = "/";
if (!values["no-import"]) page = await importFolder(local, folder);
console.log(`\nQualis UI ${version}: ${local}${page === "/" ? "" : page}`);
console.log(`  data: ${dataDir}`);
console.log(`  import from: ${browseRoot}`);
console.log("  stop: Ctrl+C\n");
if (values.open) openBrowser(`${local}${page}`);

/** Imports the folder as a project, or its subfolders as a solution; returns the page to open. */
async function importFolder(base, dir) {
  if (dir === home) {
    console.log(`\n${dir} is the home folder: nothing imported. Use "Import project" in the UI.`);
    return "/";
  }
  const post = async (url, body) => {
    const response = await fetch(`${base}${url}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    return response.json().catch(() => ({}));
  };
  try {
    // A folder analysed as a solution (qualis analyze --as solution) has .qualis/solution.json and no report of its
    // own: it is imported as a solution, like a folder whose projects are only in subfolders.
    const isSolution = existsSync(path.join(dir, ".qualis", "solution.json")) && !existsSync(path.join(dir, ".qualis", "report.json"));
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
      console.log(`\nImported ${solution.projects} project(s) of ${dir} as solution ${solution.name}`);
      return `/s/${encodeURIComponent(solution.id)}`;
    }
    console.log(`\nNo analyses in ${dir}: run "qualis analyze" there, or import a project from the UI.`);
  } catch (error) {
    console.warn(`\n${dir} could not be imported: ${error.message}`);
  }
  return "/";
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
