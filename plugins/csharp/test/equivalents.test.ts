import { describe, expect, it } from "vitest";
import { RULES } from "../src/rules.js";

describe("equivalent rules of the .NET analyzers", () => {
  const definitions = RULES.map((r) => r.definition);

  it("name .NET analyzer ids: CA and IDE (Microsoft code analysis) and VSTHRD (Visual Studio threading)", () => {
    const names = definitions.flatMap((d) => Object.entries(d.equivalents ?? {}));

    expect(names.filter(([key]) => key !== "dotnet")).toEqual([]);
    expect(names.flatMap(([, ids]) => ids).filter((id) => !/^((CA|IDE)\d{4}|VSTHRD\d{3})$/.test(id))).toEqual([]);
  });

  it("cover the rules that have a well-known analyzer counterpart", () => {
    expect(definitions.filter((d) => !d.equivalents).map((d) => d.id)).toEqual([
      "csharp:no-hardcoded-credentials",
      "csharp:no-ssrf",
      "csharp:missing-authorization",
      "csharp:overposting",
      "csharp:insecure-cookie",
      "csharp:cross-site-cookie",
      "csharp:weak-content-policy",
      "csharp:weak-transport-security",
      "csharp:open-framing",
      "csharp:content-type-guessing",
      "csharp:leaky-referrer",
      "csharp:old-xss-filter",
      "csharp:server-disclosure",
      "csharp:shared-private-page",
      "csharp:missing-security-headers",
      "csharp:unchecked-object-access",
      "csharp:unbounded-page-size",
      "csharp:login-without-limit",
      "csharp:change-on-get",
      "csharp:unverified-webhook",
      "csharp:key-in-address",
      "csharp:exposed-api-docs",
      "csharp:csrf-protection-off",
      "csharp:open-cors",
      "csharp:exposed-error",
      "csharp:unrestricted-upload",
      "csharp:timing-unsafe-comparison",
      "csharp:logged-secret",
      "csharp:log-injection",
      "csharp:no-clear-text",
      "csharp:slow-regex",
      "csharp:no-empty-catch",
      "csharp:forgotten-task",
      "csharp:task-outlives-using",
      "csharp:identical-operands",
      "csharp:duplicate-branches",
      "csharp:duplicate-condition",
      "csharp:incomplete-switch",
      "csharp:single-pass-loop",
      "csharp:wrong-loop-counter",
      "csharp:unread-collection",
      "csharp:overwritten-parameter",
      "csharp:swapped-arguments",
      "csharp:whole-division",
      "csharp:float-equality",
      "csharp:cognitive-complexity",
      "csharp:too-many-parameters",
      "csharp:file-too-long",
      "csharp:todo-comment",
      "csharp:commented-out-code",
      "csharp:skipped-test",
      "csharp:test-without-check",
      "csharp:unfinished-check",
      "csharp:function-too-long",
      "csharp:nesting-too-deep",
      "csharp:nested-conditional",
      "csharp:duplicate-function",
      "csharp:mergeable-if",
      "csharp:boolean-branches",
      "csharp:repeated-text",
      "csharp:magic-number",
      "csharp:empty-method",
      "csharp:console-output",
    ]);
  });
});
