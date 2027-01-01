import { REF } from "../references.js";
import { LANGUAGES, type Rule } from "../rule.js";
import { nameNode } from "../syntax.js";

export const cognitiveComplexity: Rule = {
  definition: {
    id: "ruby:cognitive-complexity",
    name: "Methods should be easy to follow",
    languages: LANGUAGES,
    type: "code-smell",
    severity: "major",
    tags: ["complexity", "understandability"],
    enabledByDefault: true,
    effortMinutes: 10,
    description:
      "Reports methods and lambdas whose cognitive complexity exceeds `max` (default 15). Each `if`, `unless`, `elsif`, `else`, loop, `case`, `rescue`, `?:`, run of the same logical operator and recursive call costs 1; all but `elsif`, `else`, operators and recursion cost 1 more for each structure or block they sit in.",
    rationale:
      "Cognitive complexity measures how hard code is to understand rather than how many paths it has to test: a flat `case` is easy to read, three nested conditions are not. Its author found that it agrees with the judgement of developers better than cyclomatic complexity does (Campbell, TechDebt 2018).",
    params: [
      { name: "max", description: "Highest accepted cognitive complexity per method.", type: "integer", default: 15 },
    ],
    noncompliantExample:
      "def total(orders)\n  sum = 0\n  orders.each do |order|\n    if order.paid?\n      order.lines.each do |line|\n        if line.quantity > 0 && !line.free?\n          sum += line.price * line.quantity\n        elsif line.refund > 0 || line.returned?\n          if line.refund > line.price\n            sum -= line.price\n          else\n            sum -= line.refund\n          end\n        end\n      end\n    else\n      sum += order.deposit\n    end\n  end\n  sum\nend",
    compliantExample:
      "def line_total(line)\n  return line.price * line.quantity if line.quantity > 0 && !line.free?\n\n  -[line.refund, line.price].min\nend\n\ndef order_total(order)\n  order.paid? ? order.lines.sum { |line| line_total(line) } : order.deposit\nend\n\ndef total(orders)\n  orders.sum { |order| order_total(order) }\nend",
    references: [REF.campbell2018],
  },
  check(ctx) {
    const max = Number(ctx.params["max"] ?? 15);

    for (const { node, metrics } of ctx.functions) {
      const score = metrics.cognitiveComplexity;

      if (score > max) {
        ctx.report(
          nameNode(node),
          `Cognitive complexity of "${metrics.name}" is ${score} (max ${max}). Extract parts into methods of their own or flatten the nesting.`,
          { effortMinutes: 10 + (score - max) },
        );
      }
    }
  },
};

export const functionComplexity: Rule = {
  definition: {
    id: "ruby:function-complexity",
    name: "Methods should have few independent paths",
    languages: LANGUAGES,
    type: "code-smell",
    severity: "major",
    tags: ["complexity", "cwe-1121"],
    enabledByDefault: false,
    effortMinutes: 10,
    description:
      "Reports methods and lambdas whose McCabe cyclomatic complexity exceeds `max` (default 10). Complexity is 1 plus one for each `if`, `unless`, `elsif`, `?:`, loop, value of a `when`, `in` pattern, `rescue`, `&&`, `||`, `and`, `or`, `&&=` and `||=`.",
    rationale:
      "Cyclomatic complexity counts the independent paths through a method, and so the least number of tests that cover them (McCabe, 1976). NIST SP 500-235 recommends at most 10; MITRE lists an excessive value as a weakness (CWE-1121).",
    params: [
      { name: "max", description: "Highest accepted cyclomatic complexity per method.", type: "integer", default: 10 },
    ],
    noncompliantExample:
      "def grade(score)\n  return 0 if score > 90\n  return 1 if score > 85\n  return 2 if score > 80\n  return 3 if score > 75\n  return 4 if score > 70\n  return 5 if score > 65\n  return 6 if score > 60\n  return 7 if score > 55\n  return 8 if score > 50\n  return 9 if score > 45\n\n  99\nend",
    compliantExample:
      "LIMITS = [90, 85, 80, 75, 70, 65, 60, 55, 50, 45].freeze\n\ndef grade(score)\n  LIMITS.index { |limit| score > limit } || 99\nend",
    references: [REF.nist500235, REF.mccabe1976, REF.cwe1121],
  },
  check(ctx) {
    const max = Number(ctx.params["max"] ?? 10);

    for (const { node, metrics } of ctx.functions) {
      const score = metrics.complexity;

      if (score > max) {
        ctx.report(
          nameNode(node),
          `Cyclomatic complexity of "${metrics.name}" is ${score} (max ${max}). Split it into smaller methods.`,
          { effortMinutes: 10 + (score - max) },
        );
      }
    }
  },
};

export const tooManyParameters: Rule = {
  definition: {
    id: "ruby:too-many-parameters",
    name: "Methods should take a short list of parameters",
    languages: LANGUAGES,
    type: "code-smell",
    severity: "major",
    tags: ["design", "cwe-1064"],
    enabledByDefault: true,
    effortMinutes: 20,
    description:
      "Reports methods and lambdas that declare more than `max` parameters (default 7), keyword and block parameters included.",
    rationale:
      "A long list of parameters makes calls hard to read and easy to get wrong, and often shows a method with too many tasks. MITRE lists it as a weakness (CWE-1064) and ISO/IEC 5055 (OMG ASCQM) sets the limit at 7.",
    params: [{ name: "max", description: "Highest accepted number of parameters.", type: "integer", default: 7 }],
    noncompliantExample: "def create(name, email, phone, street, city, zip, country, role)\nend",
    compliantExample: "def create(name, email, phone, address, role)\nend",
    references: [REF.cwe1064, REF.omgAscqm],
  },
  check(ctx) {
    const max = Number(ctx.params["max"] ?? 7);

    for (const { node, metrics } of ctx.functions) {
      if (metrics.parameters > max) {
        ctx.report(nameNode(node), `"${metrics.name}" has ${metrics.parameters} parameters (max ${max}).`);
      }
    }
  },
};

export const fileTooLong: Rule = {
  definition: {
    id: "ruby:file-too-long",
    name: "Files should stay short",
    languages: LANGUAGES,
    type: "code-smell",
    severity: "major",
    tags: ["size", "cwe-1080"],
    enabledByDefault: true,
    effortMinutes: 60,
    description: "Reports files with more than `max` lines of code, comments excluded (default 1000).",
    rationale:
      "A very large file tends to mix several tasks and is harder to understand, review and change. MITRE lists it as a weakness (CWE-1080) and ISO/IEC 5055 (OMG ASCQM) sets the limit at 1000 lines of code.",
    params: [{ name: "max", description: "Highest accepted number of lines of code.", type: "integer", default: 1000 }],
    references: [REF.cwe1080, REF.omgAscqm],
  },
  check(ctx) {
    const max = Number(ctx.params["max"] ?? 1000);

    if (ctx.measures.ncloc > max) {
      ctx.report(
        { startLine: 1, startColumn: 1, endLine: 1, endColumn: ctx.lines.lineText(1).length + 1 },
        `This file has ${ctx.measures.ncloc} lines of code (max ${max}). Split it.`,
      );
    }
  },
};
