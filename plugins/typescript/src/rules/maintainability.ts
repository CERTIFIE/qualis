import ts from "typescript";
import { REF } from "../references.js";
import { LANGUAGES, skipParens, type Rule } from "./context.js";
import { todoComment, commentedOutCode } from "./comments.js";
import { deprecatedApi } from "./deprecation.js";

export { deprecatedApi } from "./deprecation.js";
export { todoComment, commentedOutCode } from "./comments.js";

export const functionComplexity: Rule = {
  definition: {
    id: "typescript:function-complexity",
    name: "Functions should not be too complex",
    languages: LANGUAGES,
    type: "code-smell",
    severity: "major",
    tags: ["complexity", "cwe-1121"],
    enabledByDefault: true,
    effortMinutes: 10,
    description:
      "Reports functions whose McCabe cyclomatic complexity exceeds `max` (default 10). Complexity is 1 plus one for each `if`, `?:`, loop, `case`, `catch`, `&&`, `||`, `??` and logical assignment.",
    rationale:
      "Cyclomatic complexity counts the linearly independent paths through a function and therefore the minimum number of tests needed to cover them (McCabe, 1976). NIST SP 500-235 recommends limiting it to 10 per module, noting that limits up to 15 have been used successfully only with additional safeguards. MITRE lists excessive cyclomatic complexity as a maintainability weakness (CWE-1121); ISO/IEC 5055 (OMG ASCQM) flags values above 20.",
    params: [{ name: "max", description: "Highest accepted cyclomatic complexity per function.", type: "integer", default: 10 }],
    references: [REF.nist500235, REF.mccabe1976, REF.cwe1121, REF.omgAscqm],
  },
  check(ctx) {
    const max = Number(ctx.params["max"] ?? 10);

    for (const fn of ctx.functions) {
      const c = fn.metrics.complexity;

      if (c > max) {
        const target = fn.node.name ?? fn.node.getChildAt(0, ctx.sf);

        ctx.report(target, `Cyclomatic complexity of "${fn.metrics.name}" is ${c} (max ${max}). Split it into smaller functions.`, {
          effortMinutes: 10 + (c - max),
        });
      }
    }
  },
};

export const tooManyParameters: Rule = {
  definition: {
    id: "typescript:too-many-parameters",
    name: "Functions should not have too many parameters",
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
        const target = fn.node.name ?? fn.node.getChildAt(0, ctx.sf);

        ctx.report(target, `"${fn.metrics.name}" has ${fn.metrics.parameters} parameters (max ${max}).`);
      }
    }
  },
};

export const fileTooLong: Rule = {
  definition: {
    id: "typescript:file-too-long",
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

/** TypeScript diagnostics produced by `noUnusedLocals`. */
const UNUSED_CODES = new Set([6133, 6138, 6192, 6196, 6198, 6199, 6205]);

export const unusedDeclaration: Rule = {
  definition: {
    id: "typescript:unused-declaration",
    name: "Unused local declarations and imports should be removed",
    languages: LANGUAGES,
    type: "code-smell",
    severity: "minor",
    tags: ["unused", "cwe-563", "cwe-1164", "type-aware"],
    enabledByDefault: true,
    effortMinutes: 5,
    description:
      "Reports local variables, functions, imports, private members and type parameters that are declared but never read, as computed by the TypeScript compiler with `noUnusedLocals`.",
    rationale:
      "Unused declarations are irrelevant code (CWE-1164): they make readers look for a purpose that does not exist and may hide a bug where the wrong variable is used. A value that is assigned and never read is Assignment to Variable without Use (CWE-563). The TypeScript `noUnusedLocals` option exists to report them.",
    exceptions: "Requires type information. Parameters are not reported. Names starting with an underscore are ignored by the compiler for destructuring.",
    noncompliantExample: "import { readFile, writeFile } from \"node:fs/promises\";\nexport const load = (p) => readFile(p);",
    compliantExample: "import { readFile } from \"node:fs/promises\";\nexport const load = (p) => readFile(p);",
    references: [REF.tsNoUnusedLocals, REF.cwe563, REF.cwe1164],
  },
  check(ctx) {
    for (const d of ctx.semanticDiagnostics) {
      if (!UNUSED_CODES.has(d.code) || d.start === undefined || d.length === undefined) {
        continue;
      }

      ctx.report(ctx.lines.range(d.start, d.start + d.length), ts.flattenDiagnosticMessageText(d.messageText, " "));
    }
  },
};

const LOOSE_EQUALITY = new Set<ts.SyntaxKind>([ts.SyntaxKind.EqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsToken]);

export const strictEquality: Rule = {
  definition: {
    id: "typescript:strict-equality",
    name: "Strict equality operators should be used",
    languages: LANGUAGES,
    type: "code-smell",
    severity: "minor",
    tags: ["confusing"],
    enabledByDefault: true,
    effortMinutes: 2,
    description: "Reports `==` and `!=`, except comparisons with the `null` literal.",
    rationale:
      "Loose equality converts operands of different types before comparing them, following rules that are easy to get wrong (`\"\" == 0` is true). MDN recommends strict equality as the comparison to use in almost every case.",
    exceptions: "`x == null` and `x != null` are accepted as the idiomatic test for both null and undefined.",
    noncompliantExample: "if (count == \"0\") { reset(); }",
    compliantExample: "if (count === 0) { reset(); }",
    references: [REF.mdnEquality],
  },
  visit(node, ctx) {
    if (!ts.isBinaryExpression(node) || !LOOSE_EQUALITY.has(node.operatorToken.kind)) {
      return;
    }

    const isNull = (e: ts.Expression) => skipParens(e).kind === ts.SyntaxKind.NullKeyword;

    if (isNull(node.left) || isNull(node.right)) {
      return;
    }

    const strict = node.operatorToken.kind === ts.SyntaxKind.EqualsEqualsToken ? "===" : "!==";

    ctx.report(node.operatorToken, `Use "${strict}" instead of "${node.operatorToken.getText(ctx.sf)}".`);
  },
};

export const maintainabilityRules: Rule[] = [
  functionComplexity,
  tooManyParameters,
  fileTooLong,
  todoComment,
  commentedOutCode,
  unusedDeclaration,
  deprecatedApi,
  strictEquality,
];
