import { parseArgs } from "node:util";

/** @typedef {{ folders: string[], port?: string, host?: string, browseRoot?: string, open: boolean }} StartOptions */
/** @typedef {{ start: StartOptions } | { output: string } | { error: string }} CommandLine */

/**
 * The help of the command.
 *
 * @param {string} version
 */
const help = (version) => `qualis-ui ${version} – the Qualis web UI

Usage:
  qualis-ui start [dir...]   Start the web UI on the projects of these folders (default: the project qualis-ui is
                             installed in, otherwise the current folder)

Options:
  -p, --port <n>             Port (default: 3000, or the next free one)
      --host <address>       Address to listen on (default: 127.0.0.1, only this computer)
      --browse-root <dir>    Also show every project below this folder
      --open                 Open the browser
  -V, --version              Print the version

The UI reads the analyses that qualis analyze writes in .qualis/ and changes nothing: a folder and the projects
below it are shown, a folder analysed as a solution is shown as a solution, and a new analysis appears by itself.
Stop it with Ctrl+C.
`;

/**
 * The options of `qualis-ui start`.
 *
 * @param {string[]} args
 * @returns {StartOptions}
 */
function startOptions(args) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      port: { type: "string", short: "p" },
      host: { type: "string" },
      "browse-root": { type: "string" },
      open: { type: "boolean" },
    },
  });

  return {
    folders: positionals,
    port: values.port,
    host: values.host,
    browseRoot: values["browse-root"],
    open: values.open ?? false,
  };
}

/**
 * What the arguments ask for: to start, to print a text, or something that cannot be done.
 *
 * @param {string[]} args
 * @param {string} version
 * @returns {CommandLine}
 */
export function readCommandLine([command, ...rest], version) {
  switch (command) {
    case "--version":
    case "-V":
      return { output: `${version}\n` };
    case undefined:
    case "help":
    case "--help":
    case "-h":
      return { output: help(version) };
    case "start":
      try {
        return { start: startOptions(rest) };
      } catch (error) {
        return { error: `${error instanceof Error ? error.message : String(error)}\n\n${help(version)}` };
      }

    default:
      return { error: `Unknown command "${command}".\n\n${help(version)}` };
  }
}
