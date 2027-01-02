import type { Reference, RuleDefinition } from "@qualis/schema";

/** What the plugins share of a rule: each adds its id, its languages and the examples in its own language. */
type ApiRule = Omit<
  RuleDefinition,
  "id" | "languages" | "enabledByDefault" | "noncompliantExample" | "compliantExample"
>;

const risk = (id: string, title: string, page: string): Reference => ({
  publisher: "OWASP",
  id: `${id}:2023`,
  title,
  url: `https://owasp.org/API-Security/editions/2023/en/${page}/`,
});

const sheet = (title: string, page: string): Reference => ({
  publisher: "OWASP",
  title: `${title} Cheat Sheet`,
  url: `https://cheatsheetseries.owasp.org/cheatsheets/${page}_Cheat_Sheet.html`,
});

const cwe = (id: number, title: string): Reference => ({
  publisher: "MITRE CWE",
  id: `CWE-${id}`,
  title,
  url: `https://cwe.mitre.org/data/definitions/${id}.html`,
});

/** The rules about the functions a server offers to other programs, for the plugins of the languages servers use. */
export const API_RULES = {
  "unchecked-object-access": {
    name: "Who an object belongs to should be checked before giving it",
    type: "security-hotspot",
    severity: "major",
    tags: ["api", "cwe-639"],
    effortMinutes: 30,
    description:
      "Reports functions that ask the user to sign in, read an object with the identifier of the request, and never look at who the user is.",
    rationale:
      "Who has signed in can change the number in the address and read, or change, the objects of the others (CWE-639). It is the most common and the most exploited hole of APIs. Look for the object among those of the user, or compare its owner.",
    references: [
      risk("API1", "Broken Object Level Authorization", "0xa1-broken-object-level-authorization"),
      cwe(639, "Authorization Bypass Through User-Controlled Key"),
    ],
  },
  "unbounded-page-size": {
    name: "The client should not decide how many rows it receives",
    type: "vulnerability",
    severity: "major",
    tags: ["api", "denial-of-service", "cwe-770"],
    effortMinutes: 10,
    description: "Reports queries whose number of rows comes from the request without a maximum.",
    rationale:
      "One request for ten million rows fills the memory of the server and keeps the database busy for everybody, and it is also the quickest way to copy all the data (CWE-770). Use the smaller of the number asked and a limit of yours.",
    references: [
      risk("API4", "Unrestricted Resource Consumption", "0xa4-unrestricted-resource-consumption"),
      cwe(770, "Allocation of Resources Without Limits or Throttling"),
    ],
  },
  "login-without-limit": {
    name: "The attempts to sign in should have a limit",
    type: "security-hotspot",
    severity: "major",
    tags: ["api", "brute-force", "cwe-307"],
    effortMinutes: 30,
    description: "Reports the code that checks a password when nothing near it limits or counts the attempts.",
    rationale:
      "A program tries thousands of passwords a minute, or those stolen from another site, until one works (CWE-307). Limit the requests of each address and of each account, and lock the account for a while after some mistakes. If a proxy already does it, mark this as safe.",
    references: [
      risk("API2", "Broken Authentication", "0xa2-broken-authentication"),
      sheet("Authentication", "Authentication"),
      cwe(307, "Improper Restriction of Excessive Authentication Attempts"),
    ],
  },
  "change-on-get": {
    name: "A GET request should not change the data",
    type: "vulnerability",
    severity: "major",
    tags: ["api", "csrf", "cwe-352"],
    effortMinutes: 30,
    description: "Reports functions that answer to GET and add, change or delete rows of the database.",
    rationale:
      "A link or an image in another site is enough to start a GET with the session of the visitor, and the protections against forged requests do not look at it (CWE-352). Browsers, search engines and previews of messages also open links by themselves. Use POST, PUT, PATCH or DELETE.",
    references: [
      sheet("Cross-Site Request Forgery Prevention", "Cross-Site_Request_Forgery_Prevention"),
      {
        publisher: "IETF",
        id: "RFC 9110",
        title: "HTTP Semantics - Safe Methods",
        url: "https://www.rfc-editor.org/rfc/rfc9110.html#section-9.2.1",
      },
      cwe(352, "Cross-Site Request Forgery (CSRF)"),
    ],
  },
  "unverified-webhook": {
    name: "A webhook should check who sends it",
    type: "security-hotspot",
    severity: "major",
    tags: ["api", "cwe-345"],
    effortMinutes: 30,
    description:
      "Reports functions that receive a webhook when the code around them checks no signature and no secret.",
    rationale:
      "The address of a webhook is open to everybody: who finds it can say that an order has been paid (CWE-345). The services that call it sign each message: compute the signature again and compare it in constant time.",
    references: [
      sheet("Webhook Security", "Webhook_Security"),
      {
        publisher: "GitHub Docs",
        title: "Validating webhook deliveries",
        url: "https://docs.github.com/en/webhooks/using-webhooks/validating-webhook-deliveries",
      },
      cwe(345, "Insufficient Verification of Data Authenticity"),
    ],
  },
  "exposed-api-docs": {
    name: "Publishing the description of an API should be reviewed",
    type: "security-hotspot",
    severity: "minor",
    tags: ["api", "cwe-200"],
    effortMinutes: 10,
    description:
      "Reports the pages of Swagger and OpenAPI served in every environment, without a condition and without asking to sign in.",
    rationale:
      "They list every address, every parameter and often the functions meant only for who manages the site: a map for an attacker (CWE-200). It is right for an API offered to others; for an internal one serve them only in development.",
    references: [
      risk("API9", "Improper Inventory Management", "0xa9-improper-inventory-management"),
      cwe(200, "Exposure of Sensitive Information to an Unauthorized Actor"),
    ],
  },
  "key-in-address": {
    name: "Keys and passwords should not travel in the address",
    type: "vulnerability",
    severity: "major",
    tags: ["api", "cwe-598"],
    effortMinutes: 30,
    description: "Reports API keys, access tokens and passwords read from the query string.",
    rationale:
      "The address is written in the logs of servers and proxies, in the history of the browser and in the `Referer` header: the key stays there, in clear (CWE-598). Receive it in the `Authorization` header, or in the body.",
    references: [
      sheet("REST Security", "REST_Security"),
      cwe(598, "Use of GET Request Method With Sensitive Query Strings"),
    ],
  },
} satisfies Record<string, ApiRule>;
