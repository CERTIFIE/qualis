import { spawn } from "node:child_process";

/** @type {Partial<Record<NodeJS.Platform, string[]>>} */
const OPENERS = { darwin: ["open"], win32: ["cmd", "/c", "start", ""] };

/**
 * Opens an address in the user's browser; nothing happens when there is none.
 *
 * @param {string} url
 */
export function openBrowser(url) {
  const [command = "xdg-open", ...args] = OPENERS[process.platform] ?? [];

  spawn(command, [...args, url], { stdio: "ignore", detached: true })
    .on("error", () => {
      // No browser to open: the address is on the terminal.
    })
    .unref();
}
