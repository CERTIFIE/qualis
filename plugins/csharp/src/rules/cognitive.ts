import { REF } from "../references.js";
import { LANGUAGES, type Rule } from "../rule.js";
import { nameNode } from "../syntax.js";

export const cognitiveComplexity: Rule = {
  definition: {
    id: "csharp:cognitive-complexity",
    name: "Methods should be easy to follow",
    languages: LANGUAGES,
    type: "code-smell",
    severity: "major",
    tags: ["complexity", "understandability"],
    enabledByDefault: true,
    effortMinutes: 10,
    description:
      "Reports methods, constructors, accessors, local functions and lambdas whose cognitive complexity exceeds `max` (default 15). Each `if`, `else if`, `else`, loop, `switch`, `catch`, `?:`, run of the same logical operator (`&&`, `||`), `goto`, and recursive call costs 1; `if`, loops, `switch`, `catch` and `?:` cost 1 more for each structure or nested function they sit in.",
    rationale:
      "Cognitive complexity was proposed to measure how hard code is to understand rather than how many paths it has to test: a flat `switch` of ten cases is easy to read, three nested loops are not, although their cyclomatic complexity says the opposite. The evaluation by its author found that it agrees with developers' judgement of understandability better than cyclomatic complexity (Campbell, TechDebt 2018); a later study on 427 code snippets confirmed a correlation with the time developers need to understand code (Muñoz Barón, Wyrich, Wagner, ESEM 2020).",
    params: [
      { name: "max", description: "Highest accepted cognitive complexity per method.", type: "integer", default: 15 },
    ],
    noncompliantExample:
      "decimal Total(IEnumerable<Order> orders)\n{\n    decimal sum = 0;\n    foreach (var o in orders)\n    {\n        if (o.Paid)\n        {\n            foreach (var line in o.Lines)\n            {\n                if (line.Qty > 0 && !line.Free)\n                {\n                    sum += line.Price * line.Qty;\n                }\n                else if (line.Refund > 0)\n                {\n                    sum -= line.Refund > line.Price ? line.Price : line.Refund;\n                }\n            }\n        }\n        else\n        {\n            sum += o.Deposit;\n        }\n    }\n    return sum;\n}",
    compliantExample:
      "decimal LineTotal(Line line)\n{\n    if (line.Qty > 0 && !line.Free)\n    {\n        return line.Price * line.Qty;\n    }\n    return -Math.Min(line.Refund, line.Price);\n}\n\ndecimal OrderTotal(Order order) => order.Paid ? order.Lines.Sum(LineTotal) : order.Deposit;\n\ndecimal Total(IEnumerable<Order> orders) => orders.Sum(OrderTotal);",
    references: [REF.campbell2018, REF.munozBaron2020],
  },
  check(ctx) {
    const max = Number(ctx.params["max"] ?? 15);

    for (const fn of ctx.functions) {
      const score = fn.metrics.cognitiveComplexity;

      if (score > max) {
        ctx.report(
          nameNode(fn.node),
          `Cognitive complexity of "${fn.metrics.name}" is ${score} (max ${max}). Extract parts into methods of their own or flatten the nesting.`,
          { effortMinutes: 10 + (score - max) },
        );
      }
    }
  },
};
