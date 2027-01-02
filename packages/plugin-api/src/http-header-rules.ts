import type { Reference, RuleDefinition } from "@qualis/schema";

/** What the plugins share of a rule: each adds its id, its languages and the examples in its own language. */
type HeaderRule = Omit<
  RuleDefinition,
  "id" | "languages" | "enabledByDefault" | "noncompliantExample" | "compliantExample"
>;

const header = (name: string): Reference => ({
  publisher: "MDN Web Docs",
  title: `${name} header`,
  url: `https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/${name}`,
});

const cwe = (id: number, title: string): Reference => ({
  publisher: "MITRE CWE",
  id: `CWE-${id}`,
  title,
  url: `https://cwe.mitre.org/data/definitions/${id}.html`,
});

const OWASP_HEADERS: Reference = {
  publisher: "OWASP",
  title: "HTTP Headers Cheat Sheet",
  url: "https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers_Cheat_Sheet.html",
};

const EXPOSURE = cwe(200, "Exposure of Sensitive Information to an Unauthorized Actor");

/** The rules about the headers of the answers of a server, for the plugins of the languages servers are written in. */
export const HEADER_RULES = {
  "weak-content-policy": {
    name: "The Content-Security-Policy should stop the scripts of an attacker",
    type: "security-hotspot",
    severity: "major",
    tags: ["http-headers", "xss", "cwe-79"],
    effortMinutes: 60,
    description:
      "Reports a `Content-Security-Policy` that is turned off, or whose scripts can come from `'unsafe-inline'`, `'unsafe-eval'`, `data:` or any site.",
    rationale:
      "The policy is the last defence when a text of a user ends up in the page as HTML (CWE-79): it says which scripts may run. With these sources the script of the attacker may run too, and the policy protects only in appearance.",
    exceptions: "`'unsafe-inline'` next to a nonce or a hash is ignored, because browsers ignore it too.",
    references: [
      header("Content-Security-Policy"),
      {
        publisher: "OWASP",
        title: "Content Security Policy Cheat Sheet",
        url: "https://cheatsheetseries.owasp.org/cheatsheets/Content_Security_Policy_Cheat_Sheet.html",
      },
      cwe(79, "Improper Neutralization of Input During Web Page Generation ('Cross-site Scripting')"),
    ],
  },
  "weak-transport-security": {
    name: "Strict-Transport-Security should be on and last long",
    type: "vulnerability",
    severity: "minor",
    tags: ["http-headers", "tls", "cwe-319"],
    effortMinutes: 10,
    description: "Reports a `Strict-Transport-Security` that is turned off or lasts less than 180 days.",
    rationale:
      "The header makes the browser use HTTPS by itself. Until it has read it, and again when it expires, the first request can go over HTTP, where whoever is on the network reads it and answers in place of the site (CWE-319).",
    references: [
      header("Strict-Transport-Security"),
      OWASP_HEADERS,
      cwe(319, "Cleartext Transmission of Sensitive Information"),
    ],
  },
  "open-framing": {
    name: "Other sites should not be able to show a page inside their own",
    type: "vulnerability",
    severity: "major",
    tags: ["http-headers", "clickjacking", "cwe-1021"],
    effortMinutes: 15,
    description:
      "Reports an `X-Frame-Options` that is taken away or has a value browsers do not know, such as `ALLOWALL` and `ALLOW-FROM`, and a `frame-ancestors` open to any site.",
    rationale:
      "Another site can put the page in an invisible frame over its own buttons: the visitor clicks there and confirms something here, with their own session (clickjacking, CWE-1021).",
    exceptions: "Files that set `frame-ancestors`, which replaces `X-Frame-Options`, may take the old header away.",
    references: [
      header("X-Frame-Options"),
      {
        publisher: "OWASP",
        title: "Clickjacking Defense Cheat Sheet",
        url: "https://cheatsheetseries.owasp.org/cheatsheets/Clickjacking_Defense_Cheat_Sheet.html",
      },
      cwe(1021, "Improper Restriction of Rendered UI Layers or Frames"),
    ],
  },
  "content-type-guessing": {
    name: "Browsers should not guess the type of a file",
    type: "vulnerability",
    severity: "minor",
    tags: ["http-headers", "xss", "cwe-79"],
    effortMinutes: 5,
    description: "Reports an `X-Content-Type-Options` that is taken away or has a value other than `nosniff`.",
    rationale:
      "Without it a browser looks at the content to decide what a file is: an image or a text uploaded by a user can be run as a script of the site (CWE-79).",
    references: [
      header("X-Content-Type-Options"),
      OWASP_HEADERS,
      cwe(79, "Improper Neutralization of Input During Web Page Generation ('Cross-site Scripting')"),
    ],
  },
  "leaky-referrer": {
    name: "The address of a page should not be sent to other sites",
    type: "vulnerability",
    severity: "minor",
    tags: ["http-headers", "privacy", "cwe-200"],
    effortMinutes: 5,
    description: "Reports the `Referrer-Policy` values `unsafe-url` and `no-referrer-when-downgrade`.",
    rationale:
      "Every link and every image of another site then receives the whole address of the page, with the identifiers, the searches and the tokens that it holds (CWE-200). `strict-origin-when-cross-origin`, what browsers do by themselves, sends only the name of the site.",
    references: [header("Referrer-Policy"), OWASP_HEADERS, EXPOSURE],
  },
  "old-xss-filter": {
    name: "The old XSS filter of browsers should stay off",
    type: "vulnerability",
    severity: "minor",
    tags: ["http-headers", "xss", "cwe-79"],
    effortMinutes: 10,
    description: "Reports an `X-XSS-Protection` that turns the filter on, such as `1` and `1; mode=block`.",
    rationale:
      "Today's browsers no longer have this filter, so the header protects nobody. In the old ones an attacker can use it to switch off the scripts of a safe page and open a hole that was not there. OWASP says to send `0`, or nothing, and to stop cross-site scripting (CWE-79) with a `Content-Security-Policy`.",
    references: [
      header("X-XSS-Protection"),
      OWASP_HEADERS,
      cwe(79, "Improper Neutralization of Input During Web Page Generation ('Cross-site Scripting')"),
    ],
  },
  "server-disclosure": {
    name: "Answers should not say what the server runs on",
    type: "vulnerability",
    severity: "minor",
    tags: ["http-headers", "cwe-200"],
    effortMinutes: 5,
    description:
      "Reports `X-Powered-By`, `X-AspNet-Version` and `X-AspNetMvc-Version`, a `Server` with a version, and the settings that send them.",
    rationale:
      "Who looks for servers with a known hole finds them by the framework and the version they declare (CWE-200). Nobody else needs these headers.",
    references: [OWASP_HEADERS, EXPOSURE],
  },
  "cross-site-cookie": {
    name: "Sending a cookie with the requests of other sites should be reviewed",
    type: "security-hotspot",
    severity: "minor",
    tags: ["http-headers", "csrf", "cwe-1275"],
    effortMinutes: 15,
    description: "Reports cookies with `SameSite=None`.",
    rationale:
      "The browser adds the cookie also to the requests that another site starts, so that site can act with the session of the visitor if nothing else stops it (CWE-1275). It is needed by widgets and by some sign-ins; everywhere else `Lax` or `Strict` is right.",
    references: [header("Set-Cookie"), cwe(1275, "Sensitive Cookie with Improper SameSite Attribute")],
  },
  "shared-private-page": {
    name: "The page of one user should not stay in a shared cache",
    type: "vulnerability",
    severity: "major",
    tags: ["http-headers", "privacy", "cwe-524"],
    effortMinutes: 15,
    description:
      "Reports answers that a shared cache may keep (`public`, `s-maxage`), when the same code reads who the user is or asks them to sign in.",
    rationale:
      "A proxy or a CDN gives what it has kept to whoever asks for the same address: the data of a user reach another one (CWE-524). Use `private`, or `no-store` for sensitive data.",
    references: [
      header("Cache-Control"),
      {
        publisher: "IETF",
        id: "RFC 9111",
        title: "HTTP Caching - Storing Responses to Authenticated Requests",
        url: "https://www.rfc-editor.org/rfc/rfc9111.html#section-3.5",
      },
      cwe(524, "Use of Cache Containing Sensitive Information"),
    ],
  },
} satisfies Record<string, HeaderRule>;

export type HeaderRuleId = keyof typeof HEADER_RULES;
