import ts from "typescript";
import type { FunctionMetrics, LineIndex } from "@qualis/plugin-api";
import { cognitiveComplexity } from "./cognitive-complexity.js";
import { countDecisions, cyclomaticComplexity } from "./cyclomatic-complexity.js";
import {
  displayName,
  functionKind,
  functionName,
  isFunctionWithBody,
  type FunctionInfo,
  type FunctionNode,
} from "./functions.js";
import { halstead } from "./halstead.js";
import { isElseIf } from "./syntax.js";
import { leavesIn } from "./tokens.js";

const NESTING_KINDS = new Set<ts.SyntaxKind>([
  ts.SyntaxKind.IfStatement,
  ts.SyntaxKind.ForStatement,
  ts.SyntaxKind.ForInStatement,
  ts.SyntaxKind.ForOfStatement,
  ts.SyntaxKind.WhileStatement,
  ts.SyntaxKind.DoStatement,
  ts.SyntaxKind.SwitchStatement,
  ts.SyntaxKind.TryStatement,
]);

/** Deepest nesting of control structures in a function body (else-if chains count as one level). */
function maxNestingDepth(fn: FunctionNode): number {
  let max = 0;
  const visit = (node: ts.Node, depth: number) => {
    if (isFunctionWithBody(node)) {
      return;
    }

    const nests = NESTING_KINDS.has(node.kind) && !(ts.isIfStatement(node) && isElseIf(node));
    const next = nests ? depth + 1 : depth;

    max = Math.max(max, next);
    ts.forEachChild(node, (child) => visit(child, next));
  };

  if (fn.body) {
    ts.forEachChild(fn.body, (child) => visit(child, 0));
  }

  return max;
}

/** What the measures of a function are computed from. */
interface FileTokens {
  sf: ts.SourceFile;
  leaves: ts.Node[];
  codeLines: ReadonlySet<number>;
  lines: LineIndex;
}

function measureFunction(node: FunctionNode, file: FileTokens, starts: readonly number[]): FunctionMetrics {
  const { sf, leaves, codeLines, lines } = file;
  const start = node.getStart(sf);
  const range = lines.range(start, node.end);
  let ncloc = 0;

  for (let line = range.startLine; line <= range.endLine; line++) {
    if (codeLines.has(line)) {
      ncloc++;
    }
  }

  return {
    name: displayName(node, sf),
    kind: functionKind(node),
    range,
    ncloc,
    parameters: node.parameters.filter((p) => !(ts.isIdentifier(p.name) && p.name.text === "this")).length,
    complexity: cyclomaticComplexity(node),
    cognitiveComplexity: cognitiveComplexity(node, functionName(node)),
    maxNestingDepth: maxNestingDepth(node),
    halstead: halstead(sf, leavesIn(leaves, starts, start, node.end)),
  };
}

export interface FileStructure {
  functions: FunctionInfo[];
  classes: number;
  statements: number;
  complexity: number;
  cognitiveComplexity: number;
}

/** Per-function metrics and file totals. */
export function analyzeStructure(file: FileTokens): FileStructure {
  const { sf, leaves } = file;
  const starts = leaves.map((l) => l.getStart(sf));
  const functions: FunctionInfo[] = [];
  let classes = 0;
  let statements = 0;

  const visit = (node: ts.Node, depth: number) => {
    const isFunction = isFunctionWithBody(node);

    if (ts.isClassLike(node)) {
      classes++;
    }

    if (node.kind >= ts.SyntaxKind.FirstStatement && node.kind <= ts.SyntaxKind.LastStatement) {
      statements++;
    }

    if (isFunction) {
      functions.push({ node, topLevel: depth === 0, metrics: measureFunction(node, file, starts) });
    }

    ts.forEachChild(node, (child) => visit(child, isFunction ? depth + 1 : depth));
  };

  visit(sf, 0);

  // Decision points and cognitive increments outside of any function.
  const topLevelComplexity = countDecisions(sf);
  const topLevelCognitive = cognitiveComplexity(sf, undefined, true);

  return {
    functions,
    classes,
    statements,
    complexity: functions.reduce((s, f) => s + f.metrics.complexity, 0) + topLevelComplexity,
    cognitiveComplexity:
      functions.filter((f) => f.topLevel).reduce((s, f) => s + f.metrics.cognitiveComplexity, 0) + topLevelCognitive,
  };
}
