import { existsSync } from "node:fs";
import path from "node:path";
import { projectOf } from "./installation.mjs";
import { freePort, isFree } from "./network.mjs";
/** @import { StartOptions } from "./command-line.mjs" */

const FIRST_PORT = 3000;
const PORTS_TRIED = 20;

/**
 * The port asked for, which must be free, or the first free one.
 *
 * @param {string} host
 * @param {string | undefined} requested
 */
async function portFor(host, requested) {
  if (requested === undefined) {
    return freePort(host, FIRST_PORT, PORTS_TRIED);
  }

  if (!/^\d+$/.test(requested)) {
    throw new Error(`--port must be a number, not "${requested}".`);
  }

  const port = Number(requested);

  if (!(await isFree(host, port))) {
    throw new Error(`Port ${port} is already in use: choose another with --port.`);
  }

  return port;
}

/**
 * What the server is started with: the options, else the environment, else the defaults. Throws, with a message for
 * the user, when it cannot be started so.
 *
 * @param {StartOptions} options
 * @param {NodeJS.ProcessEnv} env
 * @param {string} packageRoot
 */
export async function resolveSettings(options, env, packageRoot) {
  // Installed in a project (npm install --save-dev, then npx qualis-ui start), the UI shows that project; installed
  // globally (or run from the npx cache), the current folder.
  const named = options.folders.length > 0 ? options.folders : [projectOf(packageRoot) ?? "."];
  const folders = named.map((folder) => path.resolve(folder));
  const missing = folders.find((folder) => !existsSync(folder));

  if (missing !== undefined) {
    throw new Error(`${missing} does not exist.`);
  }

  const browseRoot = options.browseRoot ?? env.QUALIS_BROWSE_ROOT;
  const host = options.host ?? "127.0.0.1";

  return {
    folders,
    browseRoot: browseRoot ? path.resolve(browseRoot) : null,
    host,
    port: await portFor(host, options.port ?? env.PORT),
  };
}
