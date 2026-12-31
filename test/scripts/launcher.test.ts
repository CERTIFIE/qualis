import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer, type Server } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readCommandLine } from "../../packages/ui/bin/command-line.mjs";
import { projectOf } from "../../packages/ui/bin/installation.mjs";
import { addressOf } from "../../packages/ui/bin/network.mjs";
import { resolveSettings } from "../../packages/ui/bin/settings.mjs";

const BIN = fileURLToPath(new URL("../../packages/ui/bin", import.meta.url));

/** Stands for the Next.js server: it answers with the environment and the folder it was started with. */
const SERVER = `import { createServer } from "node:http";
const { PORT, HOSTNAME, NODE_ENV, QUALIS_FOLDERS, QUALIS_BROWSE_ROOT, QUALIS_DOCS_DIR } = process.env;
createServer((_, response) => response.end(JSON.stringify({
  PORT, HOSTNAME, NODE_ENV, QUALIS_FOLDERS, QUALIS_BROWSE_ROOT, QUALIS_DOCS_DIR
}))).listen(Number(PORT), HOSTNAME);
`;

let tmp: string;
let running: ChildProcess[];

beforeEach(() => {
  tmp = realpathSync(mkdtempSync(path.join(tmpdir(), "qualis-launcher-")));
  running = [];
});

afterEach(() => {
  for (const child of running) {
    child.kill("SIGKILL");
  }

  rmSync(tmp, { recursive: true, force: true });
});

/** Puts the package in a folder, as npm would; returns the program. */
function install(folder: string): string {
  const root = path.join(tmp, folder);

  mkdirSync(path.join(root, "server"), { recursive: true });
  cpSync(BIN, path.join(root, "bin"), { recursive: true });
  writeFileSync(path.join(root, "package.json"), '{ "name": "@acme/qualis-ui", "version": "1.2.3", "type": "module" }');
  writeFileSync(path.join(root, "server/server.js"), SERVER);

  return path.join(root, "bin/qualis-ui.mjs");
}

function folder(name: string): string {
  mkdirSync(path.join(tmp, name), { recursive: true });

  return path.join(tmp, name);
}

/** The environment without the variables that change what the launcher does. */
function environment(more: Record<string, string> = {}): NodeJS.ProcessEnv {
  return { ...process.env, PORT: undefined, QUALIS_BROWSE_ROOT: undefined, ...more };
}

/** Runs the program until it ends. */
function run(...args: string[]) {
  const { status, stdout, stderr } = spawnSync(process.execPath, [install("ui"), ...args], {
    cwd: tmp,
    env: environment(),
    encoding: "utf8",
  });

  return { status, stdout, stderr };
}

/** Starts the UI; resolves with its address and what it printed once it is ready. */
function start(program: string, args: string[], env: Record<string, string> = {}, cwd = tmp) {
  const child = spawn(process.execPath, [program, "start", ...args], { cwd, env: environment(env) });

  running.push(child);

  return new Promise<{ url: string; output: string }>((resolve, reject) => {
    let output = "";

    child.stdout.on("data", (data: Buffer) => {
      output += data.toString();
      const url = /Qualis UI 1\.2\.3: (\S+)/.exec(output)?.[1];

      if (url && output.includes("stop: Ctrl+C\n\n")) {
        resolve({ url, output });
      }
    });

    child.stderr.on("data", (data: Buffer) => (output += data.toString()));
    child.once("exit", (code) => reject(new Error(`ended with ${code}: ${output}`)));
  });
}

const environmentOf = async (url: string): Promise<unknown> => (await fetch(url)).json();

/** A port that something listens on. */
function busyPort(): Promise<{ port: number; server: Server }> {
  const server = createServer();

  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();

      resolve({ port: typeof address === "object" && address ? address.port : 0, server });
    });
  });
}

/** A port nothing listens on. */
async function freePort(): Promise<string> {
  const { port, server } = await busyPort();

  await new Promise((resolve) => server.close(resolve));

  return String(port);
}

describe("qualis-ui without starting", () => {
  it("prints its version and its help", () => {
    expect(run("--version")).toEqual({ status: 0, stdout: "1.2.3\n", stderr: "" });
    expect(run("-V").stdout).toBe("1.2.3\n");

    const help = run();

    expect(help).toMatchObject({ status: 0, stderr: "" });
    expect(help.stdout).toMatch(/^qualis-ui 1\.2\.3 – the Qualis web UI\n\nUsage:\n {2}qualis-ui start \[dir\.\.\.\]/);

    for (const word of ["help", "--help", "-h"]) {
      expect(run(word)).toEqual(help);
    }
  });

  it("explains a command or an option it does not know", () => {
    const unknown = run("serve");

    expect(unknown).toMatchObject({ status: 2, stdout: "" });
    expect(unknown.stderr).toMatch(/^Unknown command "serve"\.\n\nqualis-ui 1\.2\.3/);

    const option = run("start", "--colour");

    expect(option.status).toBe(2);
    expect(option.stderr).toMatch(/^Unknown option '--colour'.*\n\nqualis-ui 1\.2\.3/s);
  });

  it("refuses a folder that does not exist and a port that is not a number or is in use", async () => {
    expect(run("start", "nowhere")).toEqual({
      status: 2,
      stdout: "",
      stderr: `@acme/qualis-ui: ${path.join(tmp, "nowhere")} does not exist.\n`,
    });

    expect(run("start", "--port", "x").stderr).toBe('@acme/qualis-ui: --port must be a number, not "x".\n');

    const { port, server } = await busyPort();

    expect(run("start", "--port", String(port))).toEqual({
      status: 2,
      stdout: "",
      stderr: `@acme/qualis-ui: Port ${port} is already in use: choose another with --port.\n`,
    });

    server.close();
  });
});

describe("qualis-ui start", () => {
  it("serves the folders given, on this computer only", async () => {
    const [one, two, below] = [folder("one"), folder("two"), folder("below")];
    const port = await freePort();
    const { url, output } = await start(install("ui"), ["one", two, "--port", port, "--browse-root", "below"]);

    expect(url).toBe(`http://127.0.0.1:${port}`);
    expect(output).toContain(`  projects of: ${one}, ${two}, and below ${below}\n  stop: Ctrl+C\n`);

    expect(await environmentOf(url)).toEqual({
      PORT: port,
      HOSTNAME: "127.0.0.1",
      NODE_ENV: "production",
      QUALIS_FOLDERS: [one, two].join(path.delimiter),
      QUALIS_BROWSE_ROOT: below,
      QUALIS_DOCS_DIR: path.join(tmp, "ui/docs"),
    });
  });

  it("reads the port and the folder to browse from the environment", async () => {
    const port = await freePort();
    const { url } = await start(install("ui"), [], { PORT: port, QUALIS_BROWSE_ROOT: folder("below") });

    expect(await environmentOf(url)).toMatchObject({
      PORT: port,
      QUALIS_FOLDERS: tmp,
      QUALIS_BROWSE_ROOT: path.join(tmp, "below"),
    });
  });

  it("takes the first free port from 3000", async () => {
    const { url } = await start(install("ui"), []);

    expect(Number(new URL(url).port)).toBeGreaterThanOrEqual(3000);
    expect(Number(new URL(url).port)).toBeLessThan(3020);
  });

  it("shows an address that a browser can open when it listens on every one", async () => {
    const port = await freePort();

    expect((await start(install("ui"), ["--host", "0.0.0.0", "-p", port])).url).toBe(`http://localhost:${port}`);
  });

  it("shows the project it is installed in, but not the folder of a global install", async () => {
    const elsewhere = folder("elsewhere");
    const startIn = async (place: string) => {
      const { url } = await start(install(place), ["--port", await freePort()], {}, elsewhere);

      return environmentOf(url);
    };

    folder("project");
    writeFileSync(path.join(tmp, "project/package.json"), "{}");

    expect(await startIn("project/node_modules/@acme/qualis-ui")).toMatchObject({
      QUALIS_FOLDERS: path.join(tmp, "project"),
    });

    folder("cache/_npx/1");
    writeFileSync(path.join(tmp, "cache/_npx/1/package.json"), "{}");
    expect(await startIn("cache/_npx/1/node_modules/@acme/qualis-ui")).toMatchObject({ QUALIS_FOLDERS: elsewhere });
    expect(await startIn("lib/node_modules/@acme/qualis-ui")).toMatchObject({ QUALIS_FOLDERS: elsewhere });
  });

  it.skipIf(process.platform === "win32")("opens the browser when asked", async () => {
    const opened = path.join(tmp, "opened");

    for (const name of ["open", "xdg-open"]) {
      writeFileSync(path.join(folder("programs"), name), `#!/bin/sh\nprintf %s "$1" > "${opened}"\n`);
      chmodSync(path.join(tmp, "programs", name), 0o755);
    }

    const PATH = [path.join(tmp, "programs"), process.env.PATH].join(path.delimiter);
    const { url } = await start(install("ui"), ["--open", "--port", await freePort()], { PATH });

    await expect.poll(() => existsSync(opened) && readFileSync(opened, "utf8"), { timeout: 5000 }).toBe(url);
  });
});

describe("the parts of the launcher", () => {
  it("read the command line", () => {
    const start = { folders: ["a", "b"], port: "80", host: "::1", browseRoot: "c", open: true };
    const args = ["start", "a", "b", "-p", "80", "--host", "::1", "--browse-root", "c", "--open"];

    expect(readCommandLine(args, "1.0.0")).toEqual({ start });
    expect(readCommandLine(["start"], "1.0.0")).toEqual({ start: { folders: [], open: false } });
    expect(readCommandLine(["-V"], "1.0.0")).toEqual({ output: "1.0.0\n" });
    expect(readCommandLine([], "1.0.0")).toEqual(readCommandLine(["help"], "1.0.0"));
    expect(JSON.stringify(readCommandLine(["start", "--port"], "1.0.0"))).toMatch(/^{"error":".*--port/);
    expect(JSON.stringify(readCommandLine(["stop"], "1.0.0"))).toMatch(/^{"error":"Unknown command/);
  });

  it("find the project the package is installed in, also below the store of pnpm", () => {
    const inProject = (place: string) => {
      const owner = folder(place);

      writeFileSync(path.join(owner, "package.json"), "{}");

      return projectOf(folder(`${place}/node_modules/.pnpm/ui@1/node_modules/@acme/qualis-ui`));
    };

    expect(inProject("project")).toBe(path.join(tmp, "project"));

    for (const shared of ["_npx/12", "pnpm/dlx/12", "pnpm/global/5", "yarn/global"]) {
      expect(inProject(shared)).toBeNull();
    }

    expect(projectOf(folder("lib/node_modules/@acme/qualis-ui"))).toBeNull();
    expect(projectOf(folder("alone"))).toBeNull();
  });

  it("choose what the server starts with", async () => {
    const port = Number(await freePort());
    const options = { folders: [tmp], open: false };

    expect(await resolveSettings(options, { PORT: String(port), QUALIS_BROWSE_ROOT: tmp }, tmp)).toEqual({
      folders: [tmp],
      browseRoot: tmp,
      host: "127.0.0.1",
      port,
    });

    expect((await resolveSettings({ ...options, folders: [] }, {}, tmp)).folders).toEqual([process.cwd()]);
    await expect(resolveSettings({ ...options, folders: ["/none"] }, {}, tmp)).rejects.toThrow("does not exist");
    await expect(resolveSettings({ ...options, port: "-1" }, {}, tmp)).rejects.toThrow("must be a number");
  });

  it("write the address of a server", () => {
    expect(addressOf("127.0.0.1", 1)).toBe("http://127.0.0.1:1");
    expect(addressOf("::1", 1)).toBe("http://[::1]:1");
    expect(addressOf("::", 1)).toBe("http://localhost:1");
  });
});
