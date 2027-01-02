import ts from "typescript";
import { skipParens } from "../syntax.js";
import { REF } from "../references.js";
import { globalName, knownString, resolveCallee } from "./callees.js";
import { LANGUAGES, type Rule } from "./context.js";
import { isConcatenation, isConstantString, propertyNameText } from "./expressions.js";

export const noEval: Rule = {
  definition: {
    id: "typescript:no-eval",
    equivalents: { eslint: ["no-eval"] },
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
    noncompliantExample: 'const result = eval("(" + userInput + ")");',
    compliantExample: "const result = JSON.parse(userInput);",
    references: [REF.mdnEval, REF.cwe95],
  },
  visit(node, ctx) {
    if (ts.isCallExpression(node) && globalName(node.expression) === "eval") {
      ctx.report(node.expression, "Remove this use of eval().");
    }
  },
};

/** Whether an expression is seen to be a string. */
const isString = (e: ts.Expression) =>
  ts.isStringLiteralLike(e) ||
  ts.isTemplateExpression(e) ||
  (isConcatenation(e) && (ts.isStringLiteralLike(e.left) || ts.isStringLiteralLike(e.right)));

export const noImpliedEval: Rule = {
  definition: {
    id: "typescript:no-implied-eval",
    equivalents: { eslint: ["no-implied-eval", "@typescript-eslint/no-implied-eval"] },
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
    noncompliantExample:
      'setTimeout("refresh(" + id + ")", 1000);\nconst add = new Function("a", "b", "return a + b");',
    compliantExample: "setTimeout(() => refresh(id), 1000);\nconst add = (a, b) => a + b;",
    references: [REF.mdnFunction, REF.mdnSetTimeout, REF.mdnSetInterval, REF.cwe95],
  },
  visit(node, ctx) {
    if (!ts.isCallExpression(node) && !ts.isNewExpression(node)) {
      return;
    }

    if (ts.isIdentifier(node.expression) && node.expression.text === "Function") {
      ctx.report(node, "Do not create functions from strings.");

      return;
    }

    const name = ts.isCallExpression(node) ? globalName(node.expression) : undefined;
    const argument = node.arguments?.[0];
    const code = argument && skipParens(argument);

    if ((name === "setTimeout" || name === "setInterval") && code && isString(code)) {
      ctx.report(code, `Pass a function to ${name}() instead of a string.`);
    }
  },
};

const SHELL_COMMANDS = new Set(["exec", "execSync"]);

const SPAWN_COMMANDS = new Set(["spawn", "spawnSync", "execFile", "execFileSync"]);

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
    exceptions:
      "Only callees resolved to the `child_process` module (import or require, destructured or not, also through a `const` alias such as `const run = exec`) are checked.",
    noncompliantExample: `import { exec } from "node:child_process";\nexec(\`convert \${file} out.png\`);`,
    compliantExample: 'import { execFile } from "node:child_process";\nexecFile("convert", [file, "out.png"]);',
    references: [REF.nodeExec, REF.owaspCommandInjection, REF.cwe78],
  },
  visit(node, ctx) {
    if (!ts.isCallExpression(node)) {
      return;
    }

    const [command, ...options] = node.arguments;
    const target = resolveCallee(node.expression, ctx);

    if (!command || target?.module !== "child_process") {
      return;
    }

    if (isConstantString(command) || knownString(command, ctx) !== undefined) {
      return;
    }

    if (SHELL_COMMANDS.has(target.member)) {
      ctx.report(
        command,
        `Do not build the command of ${target.member}() from variable data; use execFile() with an argument array.`,
      );
    } else if (SPAWN_COMMANDS.has(target.member) && hasShellOption(options)) {
      ctx.report(command, `Do not combine the "shell" option of ${target.member}() with a variable command.`);
    }
  },
};
