import net from "node:net";
import { setTimeout as wait } from "node:timers/promises";

/**
 * @param {string} host
 * @param {number} port
 * @returns {Promise<boolean>}
 */
export function isFree(host, port) {
  return new Promise((resolve) => {
    const server = net.createServer();

    server.once("error", () => resolve(false));
    server.listen(port, host, () => server.close(() => resolve(true)));
  });
}

/**
 * The first free port of a range.
 *
 * @param {string} host
 * @param {number} first
 * @param {number} tries
 */
export async function freePort(host, first, tries) {
  for (let port = first; port < first + tries; port++) {
    if (await isFree(host, port)) {
      return port;
    }
  }

  throw new Error(`Ports ${first}-${first + tries - 1} are in use: choose one with --port.`);
}

/**
 * The address to open for a server that listens on `host`: "every address" is not one.
 *
 * @param {string} host
 * @param {number} port
 */
export function addressOf(host, port) {
  if (host === "0.0.0.0" || host === "::") {
    return `http://localhost:${port}`;
  }

  // An IPv6 address goes in brackets.
  return host.includes(":") ? `http://[${host}]:${port}` : `http://${host}:${port}`;
}

/** @param {string} address */
async function answers(address) {
  try {
    return (await fetch(`${address}/api/health`)).ok;
  } catch {
    // Not listening yet.
    return false;
  }
}

/**
 * Waits until the server answers, for half a minute.
 *
 * @param {string} address
 */
export async function waitForServer(address) {
  for (let i = 0; i < 300; i++) {
    if (await answers(address)) {
      return;
    }

    await wait(100);
  }

  throw new Error(`The server did not answer on ${address}.`);
}
