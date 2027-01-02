import { REF } from "../references.js";
import type { Rule } from "../rule.js";
import { contains } from "../syntax.js";
import { define } from "./define.js";

const CONDITIONS = new Set(["if", "unless", "if_modifier", "unless_modifier", "case", "conditional"]);

/** What can stop a rescue from trying again: a condition, or an exit. */
const EXITS = new Set([...CONDITIONS, "return", "break", "next"]);

export const unlimitedRetry: Rule = {
  definition: define("unlimited-retry", {
    name: "retry should have a limit",
    type: "bug",
    severity: "major",
    effortMinutes: 10,
    description: "Reports `retry` in a `rescue` that has no condition to stop trying.",
    rationale:
      "When the error does not go away, the code runs forever and keeps calling a service that is already in trouble (CWE-835). Count the attempts and raise the error after the last one.",
    noncompliantExample: "begin\n  download\nrescue Timeout::Error\n  retry\nend",
    compliantExample:
      "tries = 0\nbegin\n  download\nrescue Timeout::Error\n  tries += 1\n  retry if tries < 3\n  raise\nend",
    references: [REF.rubyExceptions, REF.cwe835],
  }),
  visit(node, ctx) {
    if (node.type !== "retry") {
      return;
    }

    let clause = node.parent;

    while (clause && clause.type !== "rescue") {
      clause = clause.parent;
    }

    const body = clause?.childForFieldName("body");

    if (body && !contains(body, (n) => n.isNamed && EXITS.has(n.type))) {
      ctx.report(node, "Limit the attempts: this retries forever while the error lasts.");
    }
  },
};
