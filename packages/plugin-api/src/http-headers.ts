import type { HeaderRuleId } from "./http-header-rules.js";

/** What is wrong with a header, for each rule it breaks. */
export type HeaderProblems = Partial<Record<HeaderRuleId, string>>;

/** What the bundled plugins say about the value a program gives to a header of its answers. */
export class HttpHeaders {
  /** The shortest time a browser should remember to use HTTPS: half a year, in seconds. */
  static readonly SHORTEST_HSTS = 180 * 24 * 60 * 60;

  /** The sources that let the page run scripts of any site. */
  private static readonly ANY_SITE = new Set(["*", "http:", "https:", "data:", "https://*"]);

  private static readonly CHECKS: Readonly<Record<string, (value: string) => HeaderProblems>> = {
    "content-security-policy": (value) => HttpHeaders.policyProblems(value),
    "strict-transport-security": (value) => HttpHeaders.transportProblems(value),
    "x-frame-options": (value) => HttpHeaders.framingProblems(value),
    "x-content-type-options": (value) =>
      value.trim().toLowerCase() === "nosniff"
        ? {}
        : {
            "content-type-guessing":
              "The only value that works is “nosniff”; with this one browsers ignore the header.",
          },
    "referrer-policy": (value) => HttpHeaders.referrerProblems(value),
    "x-xss-protection": (value) =>
      /^\s*1/.test(value)
        ? {
            "old-xss-filter":
              "This filter can itself open a hole in the page: send 0, and stop scripts with Content-Security-Policy.",
          }
        : {},
    "x-powered-by": (value) => HttpHeaders.disclosure("X-Powered-By", value),
    "x-aspnet-version": (value) => HttpHeaders.disclosure("X-AspNet-Version", value),
    "x-aspnetmvc-version": (value) => HttpHeaders.disclosure("X-AspNetMvc-Version", value),
    server: (value) => (/\d/.test(value) ? HttpHeaders.disclosure("Server", value) : {}),
  };

  /** What is lost when a program takes a header away from its answers. */
  private static readonly REMOVED: Readonly<Record<string, HeaderProblems>> = {
    "content-security-policy": {
      "weak-content-policy": "Without a Content-Security-Policy the page runs every script written into it.",
    },
    "strict-transport-security": {
      "weak-transport-security": "Without Strict-Transport-Security the first visit can go over HTTP and be read.",
    },
    "x-frame-options": {
      "open-framing": "Every site can now show this page inside its own; keep the header, or set frame-ancestors.",
    },
    "x-content-type-options": {
      "content-type-guessing": "Browsers can now read a file as a script or a page; keep the header with “nosniff”.",
    },
  };

  static isKnown(name: string): boolean {
    return Object.hasOwn(HttpHeaders.CHECKS, name.toLowerCase());
  }

  /** What is wrong with the value of a header. */
  static written(name: string, value: string): HeaderProblems {
    return HttpHeaders.isKnown(name) ? (HttpHeaders.CHECKS[name.toLowerCase()]?.(value) ?? {}) : {};
  }

  /** What is wrong with taking a header away. */
  static removed(name: string): HeaderProblems {
    const key = name.toLowerCase();

    return Object.hasOwn(HttpHeaders.REMOVED, key) ? (HttpHeaders.REMOVED[key] ?? {}) : {};
  }

  /** Whether a value of Cache-Control lets a proxy keep the answer and give it to somebody else. */
  static isShared(cacheControl: string): boolean {
    return /\bpublic\b|\bs-maxage=[1-9]/i.test(cacheControl) && !/\b(private|no-store)\b/i.test(cacheControl);
  }

  /** The sources of each directive of a policy; of a directive written twice browsers read the first. */
  private static directives(policy: string): Map<string, string[]> {
    const found = new Map<string, string[]>();

    for (const text of policy.split(";")) {
      const [name = "", ...sources] = text.trim().toLowerCase().split(/\s+/);

      if (name && !found.has(name)) {
        found.set(name, sources);
      }
    }

    return found;
  }

  private static policyProblems(policy: string): HeaderProblems {
    const directives = HttpHeaders.directives(policy);
    const scripts = directives.get("script-src") ?? directives.get("default-src") ?? [];
    const weak = HttpHeaders.weakSource(scripts);
    const open = directives.get("frame-ancestors")?.find((source) => HttpHeaders.ANY_SITE.has(source));

    return {
      ...(weak !== undefined && {
        "weak-content-policy": `With ${weak} the policy does not stop the scripts of an attacker; use a nonce or the hash of each script.`,
      }),
      ...(open !== undefined && {
        "open-framing": `With ${open} every site can show this page inside its own; list the sites that may.`,
      }),
    };
  }

  /** The source that leaves the door open to other scripts. */
  private static weakSource(sources: readonly string[]): string | undefined {
    const isStrict = sources.includes("'strict-dynamic'");
    // With a nonce or a hash browsers ignore 'unsafe-inline', which stays there for the oldest ones.
    const isSigned = isStrict || sources.some((source) => /^'(nonce|sha\d+)-/.test(source));

    return sources.find(
      (source) =>
        source === "'unsafe-eval'" ||
        (source === "'unsafe-inline'" && !isSigned) ||
        (HttpHeaders.ANY_SITE.has(source) && !isStrict),
    );
  }

  private static transportProblems(value: string): HeaderProblems {
    const seconds = /max-age\s*=\s*"?(\d+)/i.exec(value)?.[1];

    if (seconds !== undefined && Number(seconds) >= HttpHeaders.SHORTEST_HSTS) {
      return {};
    }

    return {
      "weak-transport-security":
        Number(seconds) === 0
          ? "max-age=0 tells browsers to forget that the site uses HTTPS."
          : "Browsers forget too soon that the site uses HTTPS; set max-age to a year (31536000).",
    };
  }

  private static framingProblems(value: string): HeaderProblems {
    return /^\s*(deny|sameorigin)\s*$/i.test(value)
      ? {}
      : {
          "open-framing":
            "Browsers ignore this value, so every site can show the page inside its own; use DENY or SAMEORIGIN.",
        };
  }

  private static referrerProblems(value: string): HeaderProblems {
    // Of a list browsers use the last value they know.
    const policy = value.split(",").at(-1)?.trim().toLowerCase();

    return policy === "unsafe-url" || policy === "no-referrer-when-downgrade"
      ? {
          "leaky-referrer":
            "This sends the whole address of the page to the other sites; use strict-origin-when-cross-origin.",
        }
      : {};
  }

  private static disclosure(name: string, value: string): HeaderProblems {
    return value.trim() === ""
      ? {}
      : { "server-disclosure": `${name} tells an attacker what the server runs on; do not send it.` };
  }
}
