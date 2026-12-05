// Maintainability rules about size: function complexity, parameters and file length.
import type { Node } from "web-tree-sitter";
import { REF } from "../references.js";
import { LANGUAGES } from "./context.js";
import type { Rule } from "./context.js";

function nameNode(fn: Node): Node {
  return fn.childForFieldName("name") ?? fn.children[0]!;
}

export const functionComplexity: Rule = {
  definition: {
    id: "csharp:function-complexity",
    name: "Methods should not be too complex",
    languages: LANGUAGES,
    type: "code-smell",
    severity: "major",
    tags: ["complexity", "cwe-1121"],
    enabledByDefault: true,
    effortMinutes: 10,
    description:
      "Reports methods, constructors, accessors, local functions and lambdas whose McCabe cyclomatic complexity exceeds `max` (default 10). Complexity is 1 plus one for each `if`, `?:`, loop, `case` label, non-discard switch-expression arm, `catch`, `&&`, `||`, `??` and `??=`.",
    rationale:
      "Cyclomatic complexity counts the linearly independent paths through a method and therefore the minimum number of tests needed to cover them (McCabe, 1976). NIST SP 500-235 recommends limiting it to 10 per module. MITRE lists excessive cyclomatic complexity as a maintainability weakness (CWE-1121); ISO/IEC 5055 (OMG ASCQM) flags values above 20.",
    params: [{ name: "max", description: "Highest accepted cyclomatic complexity per method.", type: "integer", default: 10 }],
    references: [REF.nist500235, REF.mccabe1976, REF.cwe1121, REF.omgAscqm],
  },
  check(ctx) {
    const max = Number(ctx.params["max"] ?? 10);

    for (const fn of ctx.functions) {
      const c = fn.metrics.complexity;

      if (c > max) {
        ctx.report(nameNode(fn.node), `Cyclomatic complexity of "${fn.metrics.name}" is ${c} (max ${max}). Split it into smaller methods.`, { effortMinutes: 10 + (c - max) });
      }
    }
  },
};

export const tooManyParameters: Rule = {
  definition: {
    id: "csharp:too-many-parameters",
    name: "Methods should not have too many parameters",
    languages: LANGUAGES,
    type: "code-smell",
    severity: "major",
    tags: ["design", "cwe-1064"],
    enabledByDefault: true,
    effortMinutes: 20,
    description: "Reports methods, constructors, local functions and lambdas declaring more than `max` parameters (default 7).",
    rationale:
      "Long parameter lists make calls hard to read and easy to get wrong, and usually indicate a method with too many responsibilities. MITRE lists them as a weakness (CWE-1064) and ISO/IEC 5055 (OMG ASCQM) uses 7 parameters as the threshold.",
    params: [{ name: "max", description: "Highest accepted number of parameters.", type: "integer", default: 7 }],
    references: [REF.cwe1064, REF.omgAscqm],
  },
  check(ctx) {
    const max = Number(ctx.params["max"] ?? 7);

    for (const fn of ctx.functions) {
      if (fn.metrics.parameters > max) {
        ctx.report(nameNode(fn.node), `"${fn.metrics.name}" has ${fn.metrics.parameters} parameters (max ${max}).`);
      }
    }
  },
};

export const fileTooLong: Rule = {
  definition: {
    id: "csharp:file-too-long",
    name: "Files should not have too many lines of code",
    languages: LANGUAGES,
    type: "code-smell",
    severity: "major",
    tags: ["size", "cwe-1080"],
    enabledByDefault: true,
    effortMinutes: 60,
    description: "Reports files with more than `max` non-comment lines of code (default 1000).",
    rationale:
      "Very large files tend to mix several responsibilities and are harder to understand, review and change. MITRE lists them as a weakness (CWE-1080) and ISO/IEC 5055 (OMG ASCQM) uses 1000 lines of code per file as the threshold.",
    params: [{ name: "max", description: "Highest accepted number of lines of code.", type: "integer", default: 1000 }],
    references: [REF.cwe1080, REF.omgAscqm],
  },
  check(ctx) {
    const max = Number(ctx.params["max"] ?? 1000);

    if (ctx.measures.ncloc > max) {
      ctx.report({ startLine: 1, startColumn: 1, endLine: 1, endColumn: Math.max(2, ctx.lines.lineText(1).length + 1) }, `This file has ${ctx.measures.ncloc} lines of code (max ${max}). Split it.`);
    }
  },
};
