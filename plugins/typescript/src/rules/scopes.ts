import ts from "typescript";

// Name resolution inside a file. With the type checker, identifiers resolve through its symbols; without it, through
// the lexical scopes of the syntax tree, with every kind of binding JavaScript has (parameters, var/let/const,
// for/for-in/for-of, catch, functions, classes, imports and destructuring), so that an inner binding always shadows
// an outer one.

/** What resolves the names of a file: the type checker when there is one. */
export interface NameScope {
  checker: ts.TypeChecker | undefined;
}

/** What `find` returns for the first item it finds something in. */
function firstOf<T>(items: Iterable<T>, find: (item: T) => ts.Declaration | undefined): ts.Declaration | undefined {
  for (const item of items) {
    const found = find(item);

    if (found) {
      return found;
    }
  }

  return undefined;
}

/** The declaration of `text` in a name or a destructuring pattern. */
function bindsName(name: ts.BindingName, text: string): ts.Declaration | undefined {
  if (ts.isIdentifier(name)) {
    return name.text === text ? (name.parent as ts.Declaration) : undefined;
  }

  return firstOf<ts.ArrayBindingElement>(name.elements, (element) =>
    ts.isOmittedExpression(element) ? undefined : bindsName(element.name, text),
  );
}

const inList = (list: ts.VariableDeclarationList, text: string) =>
  firstOf(list.declarations, (declaration) => bindsName(declaration.name, text));

const isBlockScoped = (list: ts.VariableDeclarationList) => (list.flags & ts.NodeFlags.BlockScoped) !== 0;

/** `var` declarations and function declarations of a function body, hoisted to it (nested functions excluded). */
function hoisted(body: ts.Node, text: string): ts.Declaration | undefined {
  let found: ts.Declaration | undefined;
  const visit = (node: ts.Node): void => {
    if (found) {
      return;
    }

    if (ts.isVariableDeclarationList(node) && !isBlockScoped(node)) {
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

function inImport(clause: ts.ImportClause, text: string): ts.Declaration | undefined {
  const bindings = clause.namedBindings;

  if (clause.name?.text === text) {
    return clause;
  }

  if (bindings && ts.isNamespaceImport(bindings)) {
    return bindings.name.text === text ? bindings : undefined;
  }

  return bindings?.elements.find((e) => e.name.text === text);
}

/** The declaration of `text` a statement makes in its own scope. */
function inStatement(s: ts.Statement, text: string): ts.Declaration | undefined {
  if (ts.isVariableStatement(s)) {
    return isBlockScoped(s.declarationList) ? inList(s.declarationList, text) : undefined;
  }

  if (ts.isImportDeclaration(s)) {
    return s.importClause && inImport(s.importClause, text);
  }

  const isNamed = ts.isFunctionDeclaration(s) || ts.isClassDeclaration(s) || ts.isEnumDeclaration(s);

  return isNamed && s.name?.text === text ? s : undefined;
}

const inStatements = (statements: Iterable<ts.Statement>, text: string) =>
  firstOf(statements, (statement) => inStatement(statement, text));

function inLoop({ initializer }: ts.ForStatement | ts.ForInOrOfStatement, text: string): ts.Declaration | undefined {
  return initializer && ts.isVariableDeclarationList(initializer) && isBlockScoped(initializer)
    ? inList(initializer, text)
    : undefined;
}

function inFunction(fn: ts.SignatureDeclaration, text: string): ts.Declaration | undefined {
  const parameter = firstOf(fn.parameters, (p) => bindsName(p.name, text));

  if (parameter) {
    return parameter;
  }

  if (ts.isFunctionExpression(fn) && fn.name?.text === text) {
    return fn;
  }

  return "body" in fn && fn.body ? hoisted(fn.body, text) : undefined;
}

/** The declaration of `text` made by a node that opens a scope. */
function inScope(scope: ts.Node, text: string): ts.Declaration | undefined {
  if (ts.isSourceFile(scope)) {
    return inStatements(scope.statements, text) ?? hoisted(scope, text);
  }

  if (ts.isBlock(scope) || ts.isModuleBlock(scope)) {
    return inStatements(scope.statements, text);
  }

  if (ts.isCaseBlock(scope)) {
    return firstOf<ts.CaseOrDefaultClause>(scope.clauses, (clause) => inStatements(clause.statements, text));
  }

  if (ts.isForStatement(scope) || ts.isForInStatement(scope) || ts.isForOfStatement(scope)) {
    return inLoop(scope, text);
  }

  if (ts.isCatchClause(scope)) {
    return scope.variableDeclaration && bindsName(scope.variableDeclaration.name, text);
  }

  return ts.isFunctionLike(scope) ? inFunction(scope, text) : undefined;
}

/** The declaration of an identifier, by lexical scope (no checker). */
function lexicalBinding(id: ts.Identifier): ts.Declaration | undefined {
  for (let node: ts.Node = id; !ts.isSourceFile(node); node = node.parent) {
    const found = inScope(node.parent, id.text);

    if (found) {
      return found;
    }
  }

  return undefined;
}

/** The declaration an identifier refers to: from the checker's symbol when there is one, else by lexical scope. */
export function bindingOf(id: ts.Identifier, scope: NameScope): ts.Declaration | undefined {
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
