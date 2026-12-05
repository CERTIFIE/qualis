// Checks every request to the UI server before it reaches a page or an API route (see proxy.ts).
//
// The UI has no login: it trusts whoever can reach it, by default only this computer (127.0.0.1). Two browser
// attacks reach a local server anyway, from any web page the person opens:
// - DNS rebinding: a page on attacker.example re-points its name to 127.0.0.1 and reads the UI as same-origin.
//   The request then carries `Host: attacker.example`, so only known host names are served.
// - Cross-site requests (CSRF): a page posts to http://127.0.0.1:3000/api/... with a "simple" request that needs
//   no preflight. The browser sends an `Origin` (or `Sec-Fetch-Site: cross-site`), so requests that change data
//   must come from the UI's own origin.

/** Host names served without configuration: this computer. IP addresses are served too (see hostAllowed). */
const LOOPBACK_NAMES = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/** `host[:port]` → host name, lowercase, IPv6 kept in brackets. */
export function hostName(host: string): string {
  const h = host.trim().toLowerCase();

  if (h.startsWith("[")) {
    return h.slice(0, h.indexOf("]") + 1);
  }

  const colon = h.indexOf(":");

  return colon === -1 ? h : h.slice(0, colon);
}

const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;

/**
 * Whether the UI answers a request for `host` (the Host header). Allowed: localhost and loopback addresses, any
 * IP address (DNS rebinding needs a host name, and an address is what one types after `--host 0.0.0.0`), and the
 * names listed in QUALIS_ALLOWED_HOSTS (comma-separated; `*` allows every name, e.g. behind a reverse proxy that
 * checks it).
 */
export function hostAllowed(host: string | null, allowedHosts: string | undefined): boolean {
  if (!host) {
    return false;
  }

  const name = hostName(host);

  if (LOOPBACK_NAMES.has(name) || IPV4.test(name) || name.startsWith("[")) {
    return true;
  }

  const extra = (allowedHosts ?? "")
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);

  return extra.includes("*") || extra.includes(name) || extra.some((h) => hostName(h) === name);
}

export interface GuardRequest {
  method: string;
  host: string | null;
  origin: string | null;
  secFetchSite: string | null;
}

/** null when the request may go on, otherwise the status and the reason to answer with. */
export function checkRequest(request: GuardRequest, allowedHosts: string | undefined): { status: number; message: string } | null {
  if (!hostAllowed(request.host, allowedHosts)) {
    return {
      status: 403,
      message: `Host "${request.host ?? ""}" is not allowed. To serve the Qualis UI under this name, set QUALIS_ALLOWED_HOSTS=${hostName(request.host ?? "") || "<name>"}.`,
    };
  }

  if (UNSAFE_METHODS.has(request.method.toUpperCase())) {
    if (request.origin !== null) {
      let originHost: string | null = null;

      try {
        originHost = new URL(request.origin).host.toLowerCase();
      } catch {
        // "null" (sandboxed frames, file: pages) and malformed origins are cross-site.
      }

      if (originHost !== request.host?.trim().toLowerCase()) {
        return { status: 403, message: "Cross-site request refused: changes come only from the Qualis UI itself." };
      }
    } else if (request.secFetchSite === "cross-site" || request.secFetchSite === "same-site") {
      return { status: 403, message: "Cross-site request refused: changes come only from the Qualis UI itself." };
    }
  }

  return null;
}
