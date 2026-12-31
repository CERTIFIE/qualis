#!/usr/bin/env node
// `qualis-ui start`: the Qualis web UI of the npm package (@<owner>/qualis-ui). Not used in a checkout of the
// repository, where `pnpm ui` serves packages/ui; scripts/release/pack.mjs puts this folder in the package next to
//   server/   the Next.js standalone server (server.js, .next, public)
//   docs/     the documentation pages shown under /docs
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { openBrowser } from "./browser.mjs";
import { readCommandLine } from "./command-line.mjs";
import { addressOf, waitForServer } from "./network.mjs";
import { resolveSettings } from "./settings.mjs";
/** @import { StartOptions } from "./command-line.mjs" */

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const manifest = readFileSync(path.join(root, "package.json"), "utf8");
const { name, version } = /** @type {{ name: string, version: string }} */ (JSON.parse(manifest));

/**
 * Ends with the message of an error of the user, or of the server.
 *
 * @param {unknown} error
 * @returns {never}
 */
function fail(error) {
  process.stderr.write(`${name}: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(2);
}

/** @param {StartOptions} options */
async function start(options) {
  const { folders, browseRoot, host, port } = await resolveSettings(options, process.env, root).catch(fail);

  Object.assign(process.env, {
    NODE_ENV: "production",
    NEXT_TELEMETRY_DISABLED: "1",
    PORT: String(port),
    // Next.js reads HOSTNAME, which many shells set to the computer's name.
    HOSTNAME: host,
    QUALIS_FOLDERS: folders.join(path.delimiter),
    ...(browseRoot && { QUALIS_BROWSE_ROOT: browseRoot }),
    QUALIS_DOCS_DIR: path.join(root, "docs"),
  });

  // The standalone server changes the working directory and starts listening.
  await import(pathToFileURL(path.join(root, "server", "server.js")).href);

  const address = addressOf(host, port);
  const below = browseRoot ? `, and below ${browseRoot}` : "";

  await waitForServer(address).catch(fail);
  console.log(`\nQualis UI ${version}: ${address}`);
  console.log(`  projects of: ${folders.join(", ")}${below}`);
  console.log("  stop: Ctrl+C\n");

  if (options.open) {
    openBrowser(address);
  }
}

const command = readCommandLine(process.argv.slice(2), version);

if ("start" in command) {
  await start(command.start);
} else if ("output" in command) {
  process.stdout.write(command.output);
  process.exit(0);
} else {
  process.stderr.write(command.error);
  process.exit(2);
}
