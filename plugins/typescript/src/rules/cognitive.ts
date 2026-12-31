import { REF } from "../references.js";
import { headOf, LANGUAGES, type Rule } from "./context.js";

export const cognitiveComplexityRule: Rule = {
  definition: {
    id: "typescript:cognitive-complexity",
    name: "Functions should be easy to follow",
    languages: LANGUAGES,
    type: "code-smell",
    severity: "major",
    tags: ["complexity", "understandability"],
    enabledByDefault: true,
    effortMinutes: 10,
    description:
      "Reports functions whose cognitive complexity exceeds `max` (default 15). Each `if`, `else if`, `else`, loop, `switch`, `catch`, `?:`, run of the same logical operator (`&&`, `||`), jump to a label and recursive call costs 1; `if`, loops, `switch`, `catch` and `?:` cost 1 more for each structure or nested function they sit in.",
    rationale:
      "Cognitive complexity was proposed to measure how hard code is to understand rather than how many paths it has to test: a flat `switch` of ten cases is easy to read, three nested loops are not, although their cyclomatic complexity says the opposite. The evaluation by its author found that it agrees with developers' judgement of understandability better than cyclomatic complexity (Campbell, TechDebt 2018); a later study on 427 code snippets confirmed a correlation with the time developers need to understand code (Muñoz Barón, Wyrich, Wagner, ESEM 2020).",
    params: [
      {
        name: "max",
        description: "Highest accepted cognitive complexity per function.",
        type: "integer",
        default: 15,
      },
    ],
    noncompliantExample:
      "function total(orders) {\n  let sum = 0;\n  for (const o of orders) {\n    if (o.paid) {\n      for (const line of o.lines) {\n        if (line.qty > 0 && !line.free) {\n          sum += line.price * line.qty;\n        } else if (line.refund) {\n          sum -= line.refund > line.price ? line.price : line.refund;\n        }\n      }\n    } else {\n      sum += o.deposit ?? 0;\n    }\n  }\n  return sum;\n}",
    compliantExample:
      "function lineTotal(line) {\n  if (line.qty > 0 && !line.free) {\n    return line.price * line.qty;\n  }\n  return line.refund ? -Math.min(line.refund, line.price) : 0;\n}\n\nfunction orderTotal(order) {\n  if (!order.paid) {\n    return order.deposit ?? 0;\n  }\n  return order.lines.reduce((sum, line) => sum + lineTotal(line), 0);\n}\n\nfunction total(orders) {\n  return orders.reduce((sum, order) => sum + orderTotal(order), 0);\n}",
    references: [REF.campbell2018, REF.munozBaron2020],
  },
  check(ctx) {
    const max = Number(ctx.params["max"] ?? 15);

    for (const fn of ctx.functions) {
      const score = fn.metrics.cognitiveComplexity;

      if (score > max) {
        ctx.report(
          headOf(fn, ctx),
          `Cognitive complexity of "${fn.metrics.name}" is ${score} (max ${max}). Extract parts into functions of their own or flatten the nesting.`,
          { effortMinutes: 10 + (score - max) },
        );
      }
    }
  },
};
