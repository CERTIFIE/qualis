import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { RULES } from "../src/index.js";

// The ESLint packages are dependencies of the ESLint rule pack and of the repository's own lint, not of this plugin.
const fromEslintPack = createRequire(
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../eslint/package.json"),
);

/** The plugins of ESLint that this repository does not install. */
const NOT_INSTALLED = /^(react|jsx-a11y|vitest|jest|import|import-x|n|playwright|cypress|testing-library)\//;

/** The rules a plugin prefix stands for, from the installed packages. */
function installedRules(): Map<string, Set<string>> {
  const { builtinRules } = fromEslintPack("eslint/use-at-your-own-risk") as { builtinRules: Map<string, unknown> };
  const tseslint = fromEslintPack("typescript-eslint") as { plugin: { rules: Record<string, unknown> } };

  return new Map([
    ["", new Set(builtinRules.keys())],
    ["@typescript-eslint/", new Set(Object.keys(tseslint.plugin.rules))],
  ]);
}

describe("equivalent rules of other linters", () => {
  const definitions = RULES.map((r) => r.definition);

  it("name only ESLint rules", () => {
    expect(definitions.flatMap((d) => Object.keys(d.equivalents ?? {})).filter((k) => k !== "eslint")).toEqual([]);
  });

  it("name rules that exist in ESLint and typescript-eslint", () => {
    const installed = installedRules();
    const missing = definitions.flatMap((d) =>
      (d.equivalents?.["eslint"] ?? [])
        .filter((name) => !NOT_INSTALLED.test(name))
        .filter((name) => {
          const prefix = [...installed.keys()].find((p) => p !== "" && name.startsWith(p)) ?? "";

          return !installed.get(prefix)?.has(name.slice(prefix.length));
        })
        .map((name) => `${d.id}: ${name}`),
    );

    expect(missing).toEqual([]);
  });

  it("cover the rules that have a counterpart in ESLint or typescript-eslint", () => {
    const without = definitions.filter((d) => !d.equivalents).map((d) => d.id);

    expect(without).toEqual([
      "typescript:no-os-command-injection",
      "typescript:no-tls-verification-disabled",
      "typescript:no-weak-hash",
      "typescript:no-weak-cipher",
      "typescript:no-hardcoded-credentials",
      "typescript:no-sql-injection",
      "typescript:dynamic-sql-review",
      "typescript:no-unsafe-html-sink",
      "typescript:no-ssrf",
      "typescript:no-path-traversal",
      "typescript:no-request-code",
      "typescript:no-nosql-injection",
      "typescript:no-open-redirect",
      "typescript:no-prototype-pollution",
      "typescript:no-request-regex",
      "typescript:no-unsafe-deserialization",
      "typescript:no-reflected-xss",
      "typescript:open-cors",
      "typescript:insecure-cookie",
      "typescript:cross-site-cookie",
      "typescript:weak-content-policy",
      "typescript:weak-transport-security",
      "typescript:open-framing",
      "typescript:content-type-guessing",
      "typescript:leaky-referrer",
      "typescript:old-xss-filter",
      "typescript:server-disclosure",
      "typescript:shared-private-page",
      "typescript:session-on-static-files",
      "typescript:missing-security-headers",
      "typescript:missing-authorization",
      "typescript:unchecked-object-access",
      "typescript:overposting",
      "typescript:unbounded-page-size",
      "typescript:login-without-limit",
      "typescript:change-on-get",
      "typescript:unverified-webhook",
      "typescript:key-in-address",
      "typescript:exposed-api-docs",
      "typescript:open-graphql",
      "typescript:exposed-error",
      "typescript:unrestricted-upload",
      "typescript:logged-secret",
      "typescript:log-injection",
      "typescript:unverified-jwt",
      "typescript:predictable-secret",
      "typescript:weak-password-hash",
      "typescript:timing-unsafe-comparison",
      "typescript:stored-token",
      "typescript:no-old-tls",
      "typescript:fixed-iv",
      "typescript:short-rsa-key",
      "typescript:no-clear-text",
      "typescript:no-external-entities",
      "typescript:slow-regex",
      "typescript:unchecked-message",
      "typescript:incomplete-escape",
      "typescript:loose-domain-check",
      "typescript:open-frame",
      "typescript:open-electron-window",
      "typescript:archive-path",
      "typescript:world-writable",
      "typescript:identical-operands",
      "typescript:boundary-comparison",
      "typescript:float-equality",
      "typescript:duplicate-branches",
      "typescript:wrong-loop-counter",
      "typescript:ignored-result",
      "typescript:unread-collection",
      "typescript:overwritten-parameter",
      "typescript:swapped-arguments",
      "typescript:unstopped-timer",
      "typescript:cognitive-complexity",
      "typescript:commented-out-code",
      "typescript:jquery-html-injection",
      "typescript:jquery-remote-code",
      "typescript:jquery-removed-api",
      "typescript:jquery-sync-request",
      "typescript:jquery-attribute-state",
      "typescript:jquery-deprecated-event",
      "typescript:jquery-unhandled-request",
      "typescript:jquery-repeated-search",
      "typescript:jquery-native-equivalent",
      "typescript:duplicate-function",
      "typescript:mergeable-if",
      "typescript:repeated-text",
    ]);
  });
});
