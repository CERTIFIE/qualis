// Security rules about code execution: eval, implied eval and OS command injection.
import ts from "typescript";
import { REF } from "../references.js";
import { constantStringValue, isConstantString, type RuleContext, LANGUAGES, propertyNameText, resolveImportedCallee, skipParens, type Rule } from "./context.js";
import { bindingOf, isConst } from "./dataflow.js";

const isGlobalEval = (callee: ts.Expression): boolean => {
  if (ts.isIdentifier(callee)) {
    return callee.text === "eval";
  }

  if (ts.isPropertyAccessExpression(callee) && ts.isIdentifier(callee.expression)) {
    return callee.name.text === "eval" && ["window", "globalThis", "self", "global"].includes(callee.expression.text);
  }

  return false;
};

export const noEval: Rule = {
  definition: {
    id: "typescript:no-eval",
    name: "eval() should not be used",
    languages: LANGUAGES,
    type: "vulnerability",
    severity: "critical",
    tags: ["injection", "cwe-95"],
    enabledByDefault: true,
    effortMinutes: 30,
    description: "Reports calls to `eval()`, including `window.eval()` and `globalThis.eval()`.",
    rationale:
      "`eval()` runs a string as code with the privileges of the caller. If any part of that string can be influenced by a user, an attacker can run arbitrary code in the page or the Node.js process. MDN explicitly advises never to use direct `eval()` and lists the security and performance problems it causes; MITRE classifies the resulting weakness as eval injection (CWE-95).",
    noncompliantExample: "const result = eval(\"(\" + userInput + \")\");",
    compliantExample: "const result = JSON.parse(userInput);",
    references: [REF.mdnEval, REF.cwe95],
  },
  visit(node, ctx) {
    if (ts.isCallExpression(node) && isGlobalEval(node.expression)) {
      ctx.report(node.expression, "Remove this use of eval().");
    }
  },
};

export const noImpliedEval: Rule = {
  definition: {
    id: "typescript:no-implied-eval",
    name: "Code should not be built from strings",
    languages: LANGUAGES,
    type: "vulnerability",
    severity: "critical",
    tags: ["injection", "cwe-95"],
    enabledByDefault: true,
    effortMinutes: 30,
    description:
      "Reports `new Function(...)` / `Function(...)` and calls to `setTimeout()` or `setInterval()` whose first argument is a string instead of a function.",
    rationale:
      "Both the `Function` constructor and the string form of the timer functions compile a string into code at run time. MDN documents that they carry the same security risks as `eval()`: data that reaches the string becomes executable code (CWE-95).",
    noncompliantExample: "setTimeout(\"refresh(\" + id + \")\", 1000);\nconst add = new Function(\"a\", \"b\", \"return a + b\");",
    compliantExample: "setTimeout(() => refresh(id), 1000);\nconst add = (a, b) => a + b;",
    references: [REF.mdnFunction, REF.mdnSetTimeout, REF.mdnSetInterval, REF.cwe95],
  },
  visit(node, ctx) {
    if ((ts.isNewExpression(node) || ts.isCallExpression(node)) && ts.isIdentifier(node.expression) && node.expression.text === "Function") {
      ctx.report(node, "Do not create functions from strings.");

      return;
    }

    if (ts.isCallExpression(node)) {
      const name = ts.isIdentifier(node.expression)
        ? node.expression.text
        : ts.isPropertyAccessExpression(node.expression) &&
            ts.isIdentifier(node.expression.expression) &&
            ["window", "globalThis", "self", "global"].includes(node.expression.expression.text)
          ? node.expression.name.text
          : undefined;

      if ((name === "setTimeout" || name === "setInterval") && node.arguments.length > 0) {
        const first = skipParens(node.arguments[0]!);
        const isString =
          ts.isStringLiteralLike(first) ||
          ts.isTemplateExpression(first) ||
          (ts.isBinaryExpression(first) && first.operatorToken.kind === ts.SyntaxKind.PlusToken && (ts.isStringLiteralLike(first.left) || ts.isStringLiteralLike(first.right)));

        if (isString) {
          ctx.report(first, `Pass a function to ${name}() instead of a string.`);
        }
      }
    }
  },
};

const SHELL_COMMANDS = new Set(["exec", "execSync"]);

const SPAWN_COMMANDS = new Set(["spawn", "spawnSync", "execFile", "execFileSync"]);

/**
 * The module function a callee refers to, also through `const` aliases in the file (`const run = exec`,
 * `const { exec: run } = cp` is not followed): an alias must not hide a dangerous call.
 */
export function resolveCallee(callee: ts.Expression, ctx: RuleContext, depth = 0): ReturnType<typeof resolveImportedCallee> {
  const direct = resolveImportedCallee(callee, ctx.imports);

  if (direct || depth > 4) {
    return direct;
  }

  const e = skipParens(callee);

  if (!ts.isIdentifier(e)) {
    return undefined;
  }

  const declaration = bindingOf(e, ctx);

  if (!declaration || !ts.isVariableDeclaration(declaration) || !isConst(declaration) || !declaration.initializer) {
    return undefined;
  }

  const init = skipParens(declaration.initializer);

  return ts.isIdentifier(init) || ts.isPropertyAccessExpression(init) ? resolveCallee(init, ctx, depth + 1) : undefined;
}

/** A string argument whose value is known: a literal, or built from constants (`const ALG = "md5"`). */
export const knownString = (node: ts.Expression | undefined, ctx: RuleContext) => (node ? constantStringValue(node, ctx) : undefined);

function hasShellOption(args: readonly ts.Expression[]): boolean {
  return args.some(
    (arg) =>
      ts.isObjectLiteralExpression(arg) &&
      arg.properties.some(
        (p) =>
          ts.isPropertyAssignment(p) &&
          propertyNameText(p.name) === "shell" &&
          p.initializer.kind !== ts.SyntaxKind.FalseKeyword,
      ),
  );
}

export const noOsCommandInjection: Rule = {
  definition: {
    id: "typescript:no-os-command-injection",
    name: "Shell commands should not be built from variable data",
    languages: LANGUAGES,
    type: "vulnerability",
    severity: "critical",
    tags: ["injection", "node", "cwe-78"],
    enabledByDefault: true,
    effortMinutes: 30,
    description:
      "Reports `child_process.exec()` / `execSync()` calls whose command is not a constant string, and `spawn()` / `execFile()` (and their sync variants) called with the `shell` option and a non-constant command.",
    rationale:
      "These functions run the command through a system shell. The Node.js documentation warns never to pass unsanitized user input to them, because shell metacharacters can trigger arbitrary command execution. OWASP recommends avoiding shell invocation and passing arguments as a separate array (`execFile`/`spawn` without `shell`). The weakness is OS command injection (CWE-78).",
    exceptions: "Only callees resolved to the `child_process` module (import or require, also through a `const` alias such as `const run = exec`) are checked.",
    noncompliantExample: "import { exec } from \"node:child_process\";\nexec(`convert ${file} out.png`);",
    compliantExample: "import { execFile } from \"node:child_process\";\nexecFile(\"convert\", [file, \"out.png\"]);",
    references: [REF.nodeExec, REF.owaspCommandInjection, REF.cwe78],
  },
  visit(node, ctx) {
    if (!ts.isCallExpression(node) || node.arguments.length === 0) {
      return;
    }

    const target = resolveCallee(node.expression, ctx);

    if (!target || target.module !== "child_process") {
      return;
    }

    const command = node.arguments[0]!;

    if (isConstantString(command) || knownString(command, ctx) !== undefined) {
      return;
    }

    if (SHELL_COMMANDS.has(target.member)) {
      ctx.report(command, `Do not build the command of ${target.member}() from variable data; use execFile() with an argument array.`);
    } else if (SPAWN_COMMANDS.has(target.member) && hasShellOption(node.arguments.slice(1))) {
      ctx.report(command, `Do not combine the "shell" option of ${target.member}() with a variable command.`);
    }
  },
};
