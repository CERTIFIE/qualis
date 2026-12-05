import ts from "typescript";
import { skipParens, type ConstantScope } from "./context.js";

// Name resolution and reaching definitions inside a file, for the rules that follow how a value was built (SQL).
// With the type checker, identifiers resolve through its symbols; without it, through the lexical scopes of the
// syntax tree, with every kind of binding JavaScript has (parameters, var/let/const, for/for-in/for-of, catch,
// functions, classes, imports and destructuring), so that an inner binding always shadows an outer one.

/** A declaration an identifier can be bound to. */
export type Binding = ts.Declaration;

function bindsName(name: ts.BindingName, text: string): ts.Declaration | undefined {
  if (ts.isIdentifier(name)) {
    return name.text === text ? (name.parent as ts.Declaration) : undefined;
  }

  for (const element of name.elements) {
    if (ts.isOmittedExpression(element)) {
      continue;
    }

    const found = bindsName(element.name, text);

    if (found) {
      return found;
    }
  }

  return undefined;
}

function inList(list: ts.VariableDeclarationList, text: string): ts.Declaration | undefined {
  for (const d of list.declarations) {
    const found = bindsName(d.name, text);

    if (found) {
      return found;
    }
  }

  return undefined;
}

/** `var` declarations and function declarations of a function body, hoisted to it (nested functions excluded). */
function hoisted(body: ts.Node, text: string): ts.Declaration | undefined {
  let found: ts.Declaration | undefined;
  const visit = (node: ts.Node): void => {
    if (found) {
      return;
    }

    if (ts.isVariableDeclarationList(node) && !(node.flags & ts.NodeFlags.BlockScoped)) {
      found = inList(node, text);
    }

    if (found || (ts.isFunctionLike(node) && node !== body)) {
      return;
    }

    ts.forEachChild(node, visit);
  };

  ts.forEachChild(body, visit);

  return found;
}

function inStatements(statements: readonly ts.Statement[], text: string): ts.Declaration | undefined {
  for (const s of statements) {
    if (ts.isVariableStatement(s) && s.declarationList.flags & ts.NodeFlags.BlockScoped) {
      const found = inList(s.declarationList, text);

      if (found) {
        return found;
      }
    } else if ((ts.isFunctionDeclaration(s) || ts.isClassDeclaration(s) || ts.isEnumDeclaration(s)) && s.name?.text === text) {
      return s;
    } else if (ts.isImportDeclaration(s) && s.importClause) {
      const clause = s.importClause;

      if (clause.name?.text === text) {
        return clause;
      }

      const bindings = clause.namedBindings;

      if (bindings && ts.isNamespaceImport(bindings) && bindings.name.text === text) {
        return bindings;
      }

      if (bindings && ts.isNamedImports(bindings)) {
        const specifier = bindings.elements.find((e) => e.name.text === text);

        if (specifier) {
          return specifier;
        }
      }
    }
  }

  return undefined;
}

/** The declaration of an identifier, by lexical scope (no checker). */
function lexicalBinding(id: ts.Identifier): Binding | undefined {
  const text = id.text;

  for (let node: ts.Node = id; node.parent; node = node.parent) {
    const scope = node.parent;

    if (ts.isBlock(scope) || ts.isModuleBlock(scope) || ts.isSourceFile(scope)) {
      const found = inStatements(scope.statements, text) ?? (ts.isSourceFile(scope) ? hoisted(scope, text) : undefined);

      if (found) {
        return found;
      }
    } else if (ts.isCaseBlock(scope)) {
      for (const clause of scope.clauses) {
        const found = inStatements(clause.statements, text);

        if (found) {
          return found;
        }
      }
    } else if ((ts.isForStatement(scope) || ts.isForInStatement(scope) || ts.isForOfStatement(scope)) && scope.initializer && ts.isVariableDeclarationList(scope.initializer)) {
      if (scope.initializer.flags & ts.NodeFlags.BlockScoped) {
        const found = inList(scope.initializer, text);

        if (found) {
          return found;
        }
      }
    } else if (ts.isCatchClause(scope) && scope.variableDeclaration) {
      const found = bindsName(scope.variableDeclaration.name, text);

      if (found) {
        return found;
      }
    }

    if (ts.isFunctionLike(scope)) {
      for (const p of scope.parameters) {
        const found = bindsName(p.name, text);

        if (found) {
          return found;
        }
      }

      if ((ts.isFunctionExpression(scope) || ts.isClassExpression(scope)) && scope.name?.text === text) {
        return scope;
      }

      const body = (scope as ts.FunctionLikeDeclaration).body;
      const found = body ? hoisted(body, text) : undefined;

      if (found) {
        return found;
      }
    }
  }

  return undefined;
}

/** The declaration an identifier refers to: from the checker's symbol when there is one, else by lexical scope. */
export function bindingOf(id: ts.Identifier, scope: Pick<ConstantScope, "checker">): Binding | undefined {
  if (scope.checker) {
    let symbol = scope.checker.getSymbolAtLocation(id);

    if (symbol && symbol.flags & ts.SymbolFlags.Alias) {
      try {
        symbol = scope.checker.getAliasedSymbol(symbol);
      } catch {
        // unresolved import
      }
    }

    const declaration = symbol?.valueDeclaration ?? symbol?.declarations?.[0];

    if (declaration) {
      return declaration;
    }
  }

  return lexicalBinding(id);
}

/** Whether a variable declaration is `const`. */
export function isConst(declaration: ts.VariableDeclaration): boolean {
  return (ts.getCombinedNodeFlags(declaration) & ts.NodeFlags.Const) !== 0;
}

/** A definition of a variable: its initializer, an assignment (`x = …`) or an append (`x += …`). */
export interface Definition {
  kind: "init" | "assign" | "append";
  value: ts.Expression;
}

/** The function (or file) a declaration belongs to: where its assignments can be. */
function container(node: ts.Node): ts.Node {
  for (let n = node.parent; n; n = n.parent) {
    if (ts.isFunctionLike(n) || ts.isSourceFile(n)) {
      return n;
    }
  }

  return node.getSourceFile();
}

/**
 * Every definition of a variable in its function, in source order (a flow-insensitive "may" analysis: each one may
 * reach a use). Assignments in nested functions (closures) count too.
 */
export function definitionsOf(declaration: ts.VariableDeclaration, scope: Pick<ConstantScope, "checker">): Definition[] {
  const out: Definition[] = [];

  if (declaration.initializer) {
    out.push({ kind: "init", value: declaration.initializer });
  }

  if (isConst(declaration) || !ts.isIdentifier(declaration.name)) {
    return out;
  }

  const name = declaration.name.text;
  const visit = (node: ts.Node): void => {
    if (ts.isBinaryExpression(node) && ts.isIdentifier(node.left) && node.left.text === name) {
      const op = node.operatorToken.kind;

      if ((op === ts.SyntaxKind.EqualsToken || op === ts.SyntaxKind.PlusEqualsToken) && bindingOf(node.left, scope) === declaration) {
        out.push({ kind: op === ts.SyntaxKind.EqualsToken ? "assign" : "append", value: node.right });
      }
    }

    ts.forEachChild(node, visit);
  };

  visit(container(declaration));

  return out;
}

/** Whether `expr` mentions the variable of `declaration` (as in `sql = sql + "…"`). */
export function mentions(expr: ts.Node, declaration: ts.Declaration, scope: Pick<ConstantScope, "checker">): boolean {
  let found = false;
  const visit = (node: ts.Node): void => {
    if (found) {
      return;
    }

    if (ts.isIdentifier(node) && bindingOf(node, scope) === declaration) {
      found = true;
    } else {
      ts.forEachChild(node, visit);
    }
  };

  visit(skipParens(expr as ts.Expression));

  return found;
}

/** Arguments of `name.push(…)` calls on an array variable, in its function. */
export function pushedInto(declaration: ts.VariableDeclaration, scope: Pick<ConstantScope, "checker">): ts.Expression[] {
  if (!ts.isIdentifier(declaration.name)) {
    return [];
  }

  const name = declaration.name.text;
  const out: ts.Expression[] = [];
  const visit = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      ["push", "unshift"].includes(node.expression.name.text) &&
      ts.isIdentifier(node.expression.expression) &&
      node.expression.expression.text === name &&
      bindingOf(node.expression.expression, scope) === declaration
    ) {
      out.push(...node.arguments);
    }

    ts.forEachChild(node, visit);
  };

  visit(container(declaration));

  return out;
}
