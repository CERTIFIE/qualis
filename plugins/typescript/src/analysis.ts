// Structure of a TypeScript file: functions, names, executable lines. The metrics live in the modules under analysis/.
import ts from "typescript";
import { type FunctionMetrics, type LineIndex } from "@qualis/plugin-api";
import { isFunctionWithBody } from "./analysis/functions.js";
import type { FunctionNode, FunctionInfo } from "./analysis/functions.js";
import { halstead, leavesIn } from "./analysis/tokens.js";
import { countDecisions, cyclomaticComplexity } from "./analysis/cyclomatic.js";
import { functionName, cognitiveComplexity, maxNestingDepth } from "./analysis/cognitive.js";

export { cognitiveComplexity, maxNestingDepth } from "./analysis/cognitive.js";
export { isDecisionPoint, cyclomaticComplexity } from "./analysis/cyclomatic.js";
export { halstead, leavesIn, cpdTokens } from "./analysis/tokens.js";
export { collectLeaves, collectComments, codeAndCommentLines } from "./analysis/lines.js";
export { isFunctionWithBody } from "./analysis/functions.js";
export type { Comment, FunctionNode, FunctionInfo } from "./analysis/functions.js";

function displayName(fn: FunctionNode, sf: ts.SourceFile): string {
  const owner = (() => {
    const p = fn.parent;

    if (p && (ts.isClassDeclaration(p) || ts.isClassExpression(p))) {
      return p.name?.text ?? "<class>";
    }

    if (p && ts.isObjectLiteralExpression(p)) {
      const holder = p.parent;

      if (holder && ts.isVariableDeclaration(holder) && ts.isIdentifier(holder.name)) {
        return holder.name.text;
      }
    }

    return undefined;
  })();
  let own: string;

  if (ts.isConstructorDeclaration(fn)) {
    own = "constructor";
  } else if (fn.name) {
    own = fn.name.getText(sf);
  } else {
    const p = fn.parent;

    if (p && ts.isVariableDeclaration(p)) {
      own = p.name.getText(sf);
    } else if (p && ts.isPropertyAssignment(p)) {
      own = p.name.getText(sf);
    } else if (p && ts.isPropertyDeclaration(p)) {
      own = p.name.getText(sf);
    } else if (p && ts.isBinaryExpression(p) && p.right === fn) {
      own = p.left.getText(sf);
    } else {
      own = "<anonymous>";
    }
  }

  if (ts.isGetAccessorDeclaration(fn)) {
    own = `get ${own}`;
  }

  if (ts.isSetAccessorDeclaration(fn)) {
    own = `set ${own}`;
  }

  return owner ? `${owner}.${own}` : own;
}

function functionKind(fn: FunctionNode): FunctionMetrics["kind"] {
  switch (fn.kind) {
    case ts.SyntaxKind.MethodDeclaration:
      return "method";
    case ts.SyntaxKind.Constructor:
      return "constructor";
    case ts.SyntaxKind.GetAccessor:
    case ts.SyntaxKind.SetAccessor:
      return "accessor";
    case ts.SyntaxKind.FunctionDeclaration:
      return ts.isSourceFile(fn.parent) || ts.isModuleBlock(fn.parent) ? "function" : "local-function";
    default:
      return "lambda";
  }
}

export interface FileStructure {
  functions: FunctionInfo[];
  classes: number;
  statements: number;
  complexity: number;
  cognitiveComplexity: number;
}

/** Per-function metrics and file totals. */
export function analyzeStructure(
  sf: ts.SourceFile,
  leaves: ts.Node[],
  codeLines: Set<number>,
  lines: LineIndex,
): FileStructure {
  const starts = leaves.map((l) => l.getStart(sf));
  const functions: FunctionInfo[] = [];
  let classes = 0;
  let statements = 0;
  let depth = 0;

  const visit = (node: ts.Node) => {
    if (ts.isClassDeclaration(node) || ts.isClassExpression(node)) {
      classes++;
    }

    if (node.kind >= ts.SyntaxKind.FirstStatement && node.kind <= ts.SyntaxKind.LastStatement) {
      statements++;
    }

    if (isFunctionWithBody(node)) {
      const start = node.getStart(sf);
      const range = lines.range(start, node.end);
      let ncloc = 0;

      for (let l = range.startLine; l <= range.endLine; l++) {
        if (codeLines.has(l)) {
          ncloc++;
        }
      }

      functions.push({
        node,
        topLevel: depth === 0,
        metrics: {
          name: displayName(node, sf),
          kind: functionKind(node),
          range,
          ncloc,
          parameters: node.parameters.filter((p) => !(ts.isIdentifier(p.name) && p.name.text === "this")).length,
          complexity: cyclomaticComplexity(node),
          cognitiveComplexity: cognitiveComplexity(node, functionName(node)),
          maxNestingDepth: maxNestingDepth(node),
          halstead: halstead(sf, leavesIn(sf, leaves, starts, start, node.end)),
        },
      });
      depth++;
      ts.forEachChild(node, visit);
      depth--;

      return;
    }

    ts.forEachChild(node, visit);
  };

  visit(sf);

  // Decision points and cognitive increments outside of any function.
  const topLevelComplexity = countDecisions(sf, false);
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

/** True for a node that exists only for the type checker and is erased from the JavaScript output. */
function isTypeOnly(node: ts.Node): boolean {
  if (ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) {
    return true;
  }

  if (ts.isImportDeclaration(node)) {
    return node.importClause?.isTypeOnly === true;
  }

  if (ts.isImportEqualsDeclaration(node)) {
    return node.isTypeOnly;
  }

  if (ts.isExportDeclaration(node)) {
    return node.isTypeOnly;
  }

  if (ts.isImportSpecifier(node) || ts.isExportSpecifier(node)) {
    return node.isTypeOnly;
  }

  const modifiers = ts.canHaveModifiers(node) ? ts.getModifiers(node) : undefined;

  if (modifiers?.some((m) => m.kind === ts.SyntaxKind.DeclareKeyword)) {
    return true;
  }

  // An abstract member has no body; an abstract class is a class.
  if (modifiers?.some((m) => m.kind === ts.SyntaxKind.AbstractKeyword) && !ts.isClassDeclaration(node)) {
    return true;
  }

  if ((ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node) || ts.isConstructorDeclaration(node)) && !node.body) {
    return true;
  }

  if (ts.isTypeNode(node)) {
    // `class A extends B<T>`: the heritage expression is evaluated at run time.
    return !(ts.isExpressionWithTypeArguments(node) && ts.isHeritageClause(node.parent) && node.parent.token === ts.SyntaxKind.ExtendsKeyword && ts.isClassLike(node.parent.parent));
  }

  return ts.isTypeParameterDeclaration(node) || ts.isIndexSignatureDeclaration(node);
}

/**
 * Lines with code that runs: lines with at least one token outside type-only constructs (interfaces, type aliases,
 * annotations, `declare`, overload signatures, type-only imports and exports). A file of declarations only has none,
 * so it does not count as uncovered code when it is missing from the coverage reports.
 */
export function executableLines(sf: ts.SourceFile, leaves: ts.Node[], lines: LineIndex): number[] {
  const typeOnly = new Map<ts.Node, boolean>();
  const erased = (node: ts.Node): boolean => {
    let cached = typeOnly.get(node);

    if (cached === undefined) {
      cached = node === sf || !node.parent ? false : isTypeOnly(node) || erased(node.parent);
      typeOnly.set(node, cached);
    }

    return cached;
  };
  const out = new Set<number>();

  for (const leaf of leaves) {
    if (!erased(leaf)) {
      out.add(lines.lineOf(leaf.getStart(sf)));
    }
  }

  return [...out].sort((a, b) => a - b);
}
