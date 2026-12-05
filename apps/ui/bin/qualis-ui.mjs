#!/usr/bin/env node
// `qualis-ui start`: the Qualis web UI of the npm package (@<owner>/qualis-ui). Not used in a checkout of the
// repository, where `pnpm ui` serves apps/ui; scripts/release/pack.mjs puts this file in the package next to
//   server/   the Next.js standalone server (server.js, .next, public)
//   docs/     the documentation pages shown under /docs
import { randomBytes } from "node:crypto";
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
  qualis-ui add <email>      Give someone access. With at least one person, the UI asks for a sign-in: a link
                             sent to the person's e-mail. The first person added is an administrator
  qualis-ui users            List the people with access
  qualis-ui remove <email>   Take someone's access away

Options of start:
  -p, --port <n>             Port (default: 3000, or the next free one)
  -a, --address <address>    Address to listen on (default: 127.0.0.1, only this computer; 0.0.0.0: the
                             network). Also --host
      --url <url>            The address people open, e.g. https://qualis.example.com behind an HTTPS proxy: the
                             sign-in links point to it (default: http://<this computer>:<port>)
      --insecure             Listen on the network although nobody has been added, so without a sign-in
      --data <dir>           Where projects, analyses and people are kept (default: ~/.qualis-ui when installed
                             globally; a temporary folder when installed in a project)
      --browse-root <dir>    Folder "Import project" can browse (default: the home folder)
      --no-import            Do not import dir
      --open                 Open the browser

Options of add:
      --admin                Administrator: every project, people, roles, CI tokens and the audit log
      --role <role>          viewer (sees projects) or maintainer (also adds analyses)
      --project <key>        The project of --role (default: *, every project)
      --name <name>          Display name
Options of remove:
      --force                Also the last person (the UI then needs no sign-in again) or the last administrator
add, users and remove take --data like start.

Sign-in links are e-mailed with QUALIS_SMTP_URL (smtp://user:password@host:587) or QUALIS_RESEND_API_KEY, from
QUALIS_MAIL_FROM; without them the link is printed in the terminal of qualis-ui start. Single sign-on: set
QUALIS_OIDC_ISSUER, QUALIS_OIDC_CLIENT_ID and QUALIS_OIDC_CLIENT_SECRET (Entra ID, Google, Okta, Keycloak, ...).
Analyses can arrive from CI with "qualis upload" and a token created under Access in the UI.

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
if (command === "add" || command === "users" || command === "remove") {
  process.exit(await runPeople(command, rest));
} else if (command !== "start") {
  process.stderr.write(`Unknown command "${command}".\n\n${HELP}`);
  process.exit(2);
}

// Set by runStart, read by importFolder.
let cliKey = "";
let home = os.homedir();
let browseRoot = home;

if (command === "start") await runStart();

async function runStart() {
  let options;
  try {
    options = parseArgs({
      args: rest,
      allowPositionals: true,
      options: {
        port: { type: "string", short: "p" },
        address: { type: "string", short: "a" },
        host: { type: "string" },
        url: { type: "string" },
        insecure: { type: "boolean" },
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
  home = os.homedir();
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
  browseRoot = path.resolve(values["browse-root"] ?? process.env.QUALIS_BROWSE_ROOT ?? (inside(home, folder) && folder !== home ? home : path.dirname(folder)));
  const host = values.address ?? values.host ?? "127.0.0.1";
  const requested = values.port ?? process.env.PORT;
  if (requested !== undefined && !/^\d+$/.test(requested)) fail(`--port must be a number, not "${requested}".`);
  const port = requested !== undefined ? Number(requested) : await freePort(host, 3000, 20);
  if (requested !== undefined && !(await isFree(host, port))) fail(`Port ${port} is already in use: choose another with --port.`);

  // Nobody added means no sign-in: on the network that is everyone's UI, so it takes --insecure.
  const loopback = ["127.0.0.1", "localhost", "::1"].includes(host);
  const people = peopleCount(dataDir);
  const auth = (process.env.QUALIS_AUTH ?? "").trim().toLowerCase();
  const login = auth === "off" || auth === "none" ? false : auth !== "" || people > 0;
  if (!loopback && !login && !values.insecure) {
    fail(`Nobody has access yet, so on ${host} anyone on the network could use the UI without signing in.\n` + `Add yourself first:  qualis-ui add you@example.com${values.data ? ` --data ${values.data}` : ""}\n` + "or start anyway with --insecure.");
  }
  const shown = host === "0.0.0.0" || host === "::" ? lanAddress() : host.includes(":") ? `[${host}]` : host;
  const publicUrl = values.url ?? process.env.QUALIS_PUBLIC_URL ?? `http://${loopback ? "localhost" : shown}:${port}`;
  let url;
  try {
    url = new URL(publicUrl);
  } catch {
    fail(`--url is not an address: "${publicUrl}".`);
  }

  mkdirSync(dataDir, { recursive: true });
  cliKey = randomBytes(32).toString("base64url");
  Object.assign(process.env, {
    NODE_ENV: "production",
    NEXT_TELEMETRY_DISABLED: "1",
    PORT: String(port),
    // Next.js reads HOSTNAME, which many shells set to the computer's name.
    HOSTNAME: host,
    QUALIS_DATA_DIR: dataDir,
    QUALIS_BROWSE_ROOT: browseRoot,
    QUALIS_DOCS_DIR: path.join(root, "docs"),
    QUALIS_PUBLIC_URL: url.origin,
    // Lets this command import the folder once sign-in is on; random for each start, never written to disk.
    QUALIS_CLI_KEY: cliKey,
    // With sign-in on, administrators keep Import project (this computer's folders, under the browse root).
    QUALIS_LOCAL_FOLDERS: process.env.QUALIS_LOCAL_FOLDERS ?? "admin",
    ...(url.protocol === "http:" && !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) && { QUALIS_ALLOW_HTTP: "1" }),
  });

  // The standalone server changes the working directory and starts listening.
  await import(pathToFileURL(path.join(root, "server", "server.js")).href);

  const local = `http://${host === "0.0.0.0" ? "127.0.0.1" : host === "::" ? "[::1]" : host.includes(":") ? `[${host}]` : host}:${port}`;
  await waitForServer(local);
  let page = "/";
  if (!values["no-import"]) page = await importFolder(local, folder);
  console.log(`\nQualis UI ${version}: ${url.origin}${page === "/" ? "" : page}`);
  if (login) console.log(`  sign-in: on (${people} ${people === 1 ? "person" : "people"}; qualis-ui users). Links ${process.env.QUALIS_SMTP_URL || process.env.QUALIS_RESEND_API_KEY ? "are e-mailed" : "appear here, in this terminal"}`);
  else console.log("  sign-in: off (nobody added: qualis-ui add you@example.com turns it on)");
  if (process.env.QUALIS_ALLOW_HTTP && login) console.log("  warning: plain http: sign-in links and session cookies cross the network unencrypted. Use a trusted network, or an HTTPS proxy and --url https://…");
  if (!loopback && !login) console.log("  warning: --insecure: anyone who reaches this address uses the UI without signing in");
  console.log(`  data: ${persistent ? dataDir : "temporary (installed in this project: nothing is kept after Ctrl+C)"}`);
  console.log(`  import from: ${browseRoot}`);
  console.log("  stop: Ctrl+C\n");
  if (values.open) openBrowser(`${local}${page}`);
}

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
    const response = await fetch(`${base}${url}`, { method: "POST", headers: { "content-type": "application/json", "x-qualis-cli-key": cliKey }, body: JSON.stringify(body) });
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
    const projects = await (await fetch(`${base}/api/projects`, { headers: { "x-qualis-cli-key": cliKey } })).json();
    const real = realpathSync(dir);
    for (const p of projects) {
      if (!p.folder || p.solution || realpathSync(p.folder) !== real) continue;
      if (p.uploads > 0) {
        console.log(`Project ${p.name} was imported from this folder before it became a solution: remove it from its menu once you no longer need its analyses.`);
        continue;
      }
      await fetch(`${base}/api/projects/${encodeURIComponent(p.key)}`, { method: "DELETE", headers: { "x-qualis-cli-key": cliKey } });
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

async function waitForServer(base, output = () => "") {
  for (let i = 0; i < 300; i++) {
    if (/AuthConfigError|not configured correctly/.test(output())) fail(output().trim());
    try {
      const res = await fetch(`${base}/api/health`);
      if (res.ok) return;
      // A server-mode setting is missing or wrong: the server says which.
      if (res.status === 503) fail((await res.text()).trim());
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

// ------------------------------------------------------------------------------------------------ people

/** How many people have access, from <data>/auth-state.json, which the server keeps up to date (0: no sign-in). */
function peopleCount(dataDir) {
  try {
    return Number(JSON.parse(readFileSync(path.join(dataDir, "auth-state.json"), "utf8")).users) || 0;
  } catch {
    return 0;
  }
}

/** This computer's first network address (shown for 0.0.0.0), or localhost. */
function lanAddress() {
  for (const list of Object.values(os.networkInterfaces())) for (const a of list ?? []) if (a.family === "IPv4" && !a.internal) return a.address;
  return "localhost";
}

function describe(u) {
  return (u.admin ? "administrator" : u.grants.length ? u.grants.map((g) => `${g.role} of ${g.project === "*" ? "every project" : g.project}`).join(", ") : "no role yet (qualis-ui add <email> --role viewer)");
}

/**
 * `qualis-ui add`, `users` and `remove`: they start the server briefly on this computer, on a free port, ask it
 * through /api/cli/users with a key made for this run only, and stop it. Works while `qualis-ui start` runs too: both
 * use the same data folder, and the running UI sees the change at the next request.
 */
async function runPeople(command, args) {
  let parsed;
  try {
    parsed = parseArgs({
      args,
      allowPositionals: true,
      options: {
        data: { type: "string" },
        ...(command === "add" && { admin: { type: "boolean" }, role: { type: "string" }, project: { type: "string" }, name: { type: "string" } }),
        ...(command === "remove" && { force: { type: "boolean" } }),
      },
    });
  } catch (error) {
    process.stderr.write(`${error.message}\n\n${HELP}`);
    return 2;
  }
  const { values, positionals } = parsed;
  const email = positionals[0];
  if (command === "users" ? positionals.length > 0 : !email || positionals.length > 1) {
    fail(command === "add" ? "Usage: qualis-ui add <email> [--admin | --role viewer|maintainer [--project <key>]] [--name <name>]" : command === "remove" ? "Usage: qualis-ui remove <email> [--force]" : "Usage: qualis-ui users");
  }
  if (values.role && !["viewer", "maintainer"].includes(values.role)) fail(`--role must be viewer or maintainer, not "${values.role}".`);
  if (values.project && !values.role) fail("--project goes with --role.");
  if (values.admin && values.role) fail("--admin already sees every project: leave out --role.");
  if (!values.data && !process.env.QUALIS_DATA_DIR && projectOf(root)) {
    fail("qualis-ui is installed in a project, where start keeps nothing between runs: give both commands the same\n" + "folder, e.g.  qualis-ui add you@example.com --data ~/.qualis-ui  and  qualis-ui start --data ~/.qualis-ui");
  }
  const dataDir = path.resolve(values.data ?? process.env.QUALIS_DATA_DIR ?? path.join(os.homedir(), ".qualis-ui"));
  mkdirSync(dataDir, { recursive: true });

  const port = await freePort("127.0.0.1", 39100, 50);
  const local = `http://127.0.0.1:${port}`;
  const key = randomBytes(32).toString("base64url");
  const env = {
    ...process.env,
    NODE_ENV: "production",
    NEXT_TELEMETRY_DISABLED: "1",
    PORT: String(port),
    HOSTNAME: "127.0.0.1",
    QUALIS_DATA_DIR: dataDir,
    QUALIS_DOCS_DIR: path.join(root, "docs"),
    QUALIS_CLI_KEY: key,
    QUALIS_PUBLIC_URL: process.env.QUALIS_PUBLIC_URL ?? local,
  };
  const server = spawn(process.execPath, [path.join(root, "server", "server.js")], { env, stdio: ["ignore", "ignore", "pipe"] });
  let errors = "";
  server.stderr.on("data", (d) => (errors += d));
  const call = async (method, query = "", body) => {
    const res = await fetch(`${local}/api/cli/users${query}`, {
      method,
      headers: { "x-qualis-cli-key": key, ...(body && { "content-type": "application/json" }) },
      ...(body && { body: JSON.stringify(body) }),
    });
    const answer = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(answer.message ?? `the server answered ${res.status}`);
    return answer;
  };
  try {
    await waitForServer(local, () => errors);
    if (command === "users") {
      const users = await call("GET");
      if (!users.length) console.log("Nobody has access: the UI needs no sign-in. Add someone with  qualis-ui add <email>");
      for (const u of users) console.log(`${u.email}${u.name && u.name !== u.email.split("@")[0] ? ` (${u.name})` : ""}: ${describe(u)}`);
      return 0;
    }
    if (command === "add") {
      const before = peopleCount(dataDir);
      const answer = await call("POST", "", {
        email,
        ...(values.name && { name: values.name }),
        admin: Boolean(values.admin),
        ...(values.role && { role: values.role, project: values.project ?? "*" }),
      });
      console.log(`${answer.status === "created" ? "Added" : "Updated"} ${answer.email}: ${describe(answer)}.`);
      if (answer.status === "created") {
        console.log(`${answer.email} signs in with a link sent to that address${process.env.QUALIS_SMTP_URL || process.env.QUALIS_RESEND_API_KEY ? "" : " (with no QUALIS_SMTP_URL or QUALIS_RESEND_API_KEY, the link appears in the terminal of qualis-ui start)"}.`);
        if (before === 0) console.log("Sign-in is now on: the UI asks everyone to sign in.");
      }
      return 0;
    }
    const answer = await call("DELETE", `?email=${encodeURIComponent(email)}${values.force ? "&force=1" : ""}`);
    if (answer.status === "not-found") {
      process.stderr.write(`${name}: nobody with access is called ${email}.\n`);
      return 1;
    }
    if (answer.status === "last-person") {
      process.stderr.write(`${name}: ${email} is the last person with access: without them the UI needs no sign-in, so anyone who reaches it can use it.\nRun again with --force if that is what you want.\n`);
      return 1;
    }
    if (answer.status === "last-admin") {
      process.stderr.write(`${name}: ${email} is the last administrator: nobody could manage access from the UI.\nMake someone else administrator first (qualis-ui add <email> --admin), or run again with --force.\n`);
      return 1;
    }
    console.log(`Removed ${email}.${answer.left === 0 ? " Nobody has access now: the UI needs no sign-in." : ""}`);
    return 0;
  } catch (error) {
    process.stderr.write(`${name}: ${error.message}\n`);
    return 2;
  } finally {
    server.kill();
  }
}
