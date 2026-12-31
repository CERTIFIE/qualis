import { REF } from "../references.js";
import { headOf, LANGUAGES, type Rule } from "./context.js";

export const functionComplexity: Rule = {
  definition: {
    id: "typescript:function-complexity",
    equivalents: { eslint: ["complexity"] },
    name: "Functions should have few independent paths",
    languages: LANGUAGES,
    type: "code-smell",
    severity: "major",
    tags: ["complexity", "cwe-1121"],
    enabledByDefault: false,
    effortMinutes: 10,
    description:
      "Reports functions whose McCabe cyclomatic complexity exceeds `max` (default 10). Complexity is 1 plus one for each `if`, `?:`, loop, `case`, `catch`, `&&`, `||`, `??` and logical assignment.",
    rationale:
      "Cyclomatic complexity counts the linearly independent paths through a function and therefore the minimum number of tests needed to cover them (McCabe, 1976). NIST SP 500-235 recommends limiting it to 10 per module, noting that limits up to 15 have been used successfully only with additional safeguards. MITRE lists excessive cyclomatic complexity as a maintainability weakness (CWE-1121); ISO/IEC 5055 (OMG ASCQM) flags values above 20.",
    params: [
      {
        name: "max",
        description: "Highest accepted cyclomatic complexity per function.",
        type: "integer",
        default: 10,
      },
    ],
    noncompliantExample:
      "function grade(score) {\n  if (score > 90) return 0;\n  if (score > 85) return 1;\n  if (score > 80) return 2;\n  if (score > 75) return 3;\n  if (score > 70) return 4;\n  if (score > 65) return 5;\n  if (score > 60) return 6;\n  if (score > 55) return 7;\n  if (score > 50) return 8;\n  if (score > 45) return 9;\n  if (score > 40) return 10;\n  return 99;\n}",
    compliantExample:
      "const LIMITS = [90, 85, 80, 75, 70, 65, 60, 55, 50, 45, 40];\n\nfunction grade(score) {\n  const index = LIMITS.findIndex((limit) => score > limit);\n\n  return index === -1 ? 99 : index;\n}",
    references: [REF.nist500235, REF.mccabe1976, REF.cwe1121, REF.omgAscqm],
  },
  check(ctx) {
    const max = Number(ctx.params["max"] ?? 10);

    for (const fn of ctx.functions) {
      const c = fn.metrics.complexity;

      if (c > max) {
        ctx.report(
          headOf(fn, ctx),
          `Cyclomatic complexity of "${fn.metrics.name}" is ${c} (max ${max}). Split it into smaller functions.`,
          {
            effortMinutes: 10 + (c - max),
          },
        );
      }
    }
  },
};

export const tooManyParameters: Rule = {
  definition: {
    id: "typescript:too-many-parameters",
    equivalents: { eslint: ["max-params", "@typescript-eslint/max-params"] },
    name: "Functions should take a short list of parameters",
    languages: LANGUAGES,
    type: "code-smell",
    severity: "major",
    tags: ["design", "cwe-1064"],
    enabledByDefault: true,
    effortMinutes: 20,
    description: "Reports functions declaring more than `max` parameters (default 7).",
    rationale:
      "Long parameter lists make calls hard to read and easy to get wrong, and usually indicate a function with too many responsibilities. MITRE lists them as a weakness (CWE-1064) and ISO/IEC 5055 (OMG ASCQM) uses 7 parameters as the threshold.",
    params: [{ name: "max", description: "Highest accepted number of parameters.", type: "integer", default: 7 }],
    noncompliantExample: "function createUser(name, email, phone, street, city, zip, country, role) {}",
    compliantExample: "function createUser({ name, email, phone, address, role }) {}",
    references: [REF.cwe1064, REF.omgAscqm],
  },
  check(ctx) {
    const max = Number(ctx.params["max"] ?? 7);

    for (const fn of ctx.functions) {
      if (fn.metrics.parameters > max) {
        ctx.report(headOf(fn, ctx), `"${fn.metrics.name}" has ${fn.metrics.parameters} parameters (max ${max}).`);
      }
    }
  },
};

export const fileTooLong: Rule = {
  definition: {
    id: "typescript:file-too-long",
    equivalents: { eslint: ["max-lines"] },
    name: "Files should stay short",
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
      ctx.report(
        { startLine: 1, startColumn: 1, endLine: 1, endColumn: Math.max(2, ctx.lines.lineText(1).length + 1) },
        `This file has ${ctx.measures.ncloc} lines of code (max ${max}). Split it.`,
      );
    }
  },
};
