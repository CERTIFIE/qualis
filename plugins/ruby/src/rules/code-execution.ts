import type { Node } from "web-tree-sitter";
import { REF } from "../references.js";
import { LANGUAGES, WITH_TEMPLATES, type Names, type Rule } from "../rule.js";
import { sameNode, statementsOf } from "../syntax.js";
import {
  callOf,
  constantName,
  insertedInto,
  isConstantValue,
  isKernelCall,
  isText,
  positional,
  unwrap,
  type Call,
} from "./expressions.js";

const evaluates = (call: Call) =>
  call.name === "eval" && (isKernelCall(call) || /(^|[._])binding$/.test(call.receiver?.text ?? ""));

export const noEval: Rule = {
  definition: {
    id: "ruby:no-eval",
    name: "eval should not run code built at run time",
    languages: LANGUAGES,
    type: "vulnerability",
    severity: "critical",
    tags: ["injection", "cwe-95"],
    enabledByDefault: true,
    effortMinutes: 30,
    description: "Reports `eval`, `Kernel.eval` and `binding.eval` when their code is not a constant text.",
    rationale:
      "`eval` runs a text as Ruby code with every permission of the program. The Ruby security guide says never to pass it input that a user controls: whoever can influence that text runs code on the server (CWE-95). `public_send`, a hash of lambdas or a parser for the data almost always replace it.",
    noncompliantExample: "result = eval(formula)",
    compliantExample: "OPERATIONS = { 'sum' => ->(a, b) { a + b } }.freeze\nresult = OPERATIONS.fetch(name).call(a, b)",
    references: [REF.rubyEval, REF.cwe95],
  },
  visit(node, ctx) {
    if (node.type !== "call") {
      return;
    }

    const call = callOf(node);
    const [code] = call.args;

    if (code && evaluates(call) && !isConstantValue(code, ctx)) {
      ctx.report(node, "Do not run code built at run time; call a method or look up a lambda instead.");
    }
  },
};

/** Methods of Kernel and Process that give a command line to a shell. */
const SHELL_METHODS = new Set(["system", "exec", "spawn"]);
const OPEN3_METHODS = new Set(["capture2", "capture2e", "capture3", "popen2", "popen2e", "popen3"]);

/** The command line a call gives to a shell: a single text. With more arguments no shell reads them. */
function shellCommand(node: Node): Node | undefined {
  const call = callOf(node);
  const owner = constantName(call.receiver);
  const name = call.name ?? "";
  const runs =
    (SHELL_METHODS.has(name) && (isKernelCall(call) || owner === "Process")) ||
    (name === "popen" && owner === "IO") ||
    (OPEN3_METHODS.has(name) && owner === "Open3");

  if (!runs) {
    return undefined;
  }

  // The environment of the command may come first.
  const [command, ...others] = positional(call.args).filter((arg) => arg.type !== "hash");

  return others.length === 0 ? command : undefined;
}

/** `Shellwords.escape(x)`, `x.shellescape`, `x.to_i`: values that cannot add to a command. */
function isShellSafe(node: Node, names: Names): boolean {
  const { receiver, name } = callOf(unwrap(node));

  return (
    isConstantValue(node, names) ||
    ["shellescape", "shelljoin", "to_i", "to_f", "pid"].includes(name ?? "") ||
    (constantName(receiver) === "Shellwords" && ["escape", "shellescape", "join", "shelljoin"].includes(name ?? ""))
  );
}

export const noCommandInjection: Rule = {
  definition: {
    id: "ruby:no-command-injection",
    name: "Values should not be inserted into shell commands",
    languages: LANGUAGES,
    type: "vulnerability",
    severity: "critical",
    tags: ["injection", "cwe-78"],
    enabledByDefault: true,
    effortMinutes: 30,
    description:
      "Reports commands that interpolate or concatenate a variable value: backticks and `%x()`, and the only text given to `system`, `exec`, `spawn`, `IO.popen` or the methods of `Open3`.",
    rationale:
      "A command given as one text is read by a shell, so a value with `;`, `|` or `$()` in it runs other commands (CWE-78). Ruby documents these methods as open to command injection. Given the program and its arguments separately, no shell reads them; OWASP names this as a primary defense.",
    exceptions:
      "Constant values, numbers (`to_i`) and values escaped with `Shellwords.escape` or `shellescape` are ignored. A command held in a variable is not followed.",
    noncompliantExample: 'system("convert #{upload} thumbnail.png")',
    compliantExample: 'system("convert", upload, "thumbnail.png")',
    references: [REF.rubyCommands, REF.owaspCommandInjection, REF.cwe78],
  },
  visit(node, ctx) {
    const command = node.type === "subshell" ? node : node.type === "call" && shellCommand(node);

    if (command && isText(command, ctx) && insertedInto(command, ctx).some((value) => !isShellSafe(value, ctx))) {
      ctx.report(command, "Pass the program and its arguments separately instead of inserting values into a command.");
    }
  },
};

const DEBUG_METHODS = new Set(["pry", "irb", "break", "b", "remote_pry"]);
const BARE_DEBUGGERS = new Set(["byebug", "debugger"]);

/** Whether a node is a statement, also one with a condition after it (`byebug if order.nil?`). */
function isStatement(node: Node): boolean {
  const { parent } = node;

  return (
    parent !== null &&
    (statementsOf(parent).some((statement) => sameNode(statement, node)) ||
      (parent.type.endsWith("_modifier") && sameNode(parent.childForFieldName("body"), node)))
  );
}

export const noDebugger: Rule = {
  definition: {
    id: "ruby:no-debugger",
    name: "Debugger breakpoints should not be committed",
    languages: WITH_TEMPLATES,
    type: "vulnerability",
    severity: "minor",
    tags: ["debug", "cwe-489"],
    enabledByDefault: true,
    effortMinutes: 5,
    description:
      "Reports `binding.pry`, `binding.irb`, `binding.break`, `byebug` and `debugger`, also in ERB templates.",
    rationale:
      "A breakpoint left in the code stops the process that reaches it: a request or a job hangs until it times out, and where a console is attached it gives full control of the application. MITRE classifies debugging code left active as CWE-489.",
    noncompliantExample: "def total\n  binding.pry\n  lines.sum(&:price)\nend",
    compliantExample: "def total\n  lines.sum(&:price)\nend",
    references: [REF.cwe489],
  },
  visit(node, ctx) {
    const { receiver, name } = callOf(node);
    const isBinding = node.type === "call" && receiver?.text === "binding" && DEBUG_METHODS.has(name ?? "");
    const isBare = node.type === "identifier" && BARE_DEBUGGERS.has(node.text) && isStatement(node);

    if (isBinding || isBare) {
      ctx.report(node, `Remove this breakpoint ("${node.text}").`);
    }
  },
};
