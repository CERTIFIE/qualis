import ts from "typescript";

export interface ImportBinding {
  /** Module specifier without the `node:` prefix. */
  module: string;
  /** Imported member name, `*` for namespace/whole-module bindings, `default` for default imports. */
  member: string;
}

const normalizeModule = (specifier: string) => specifier.replace(/^node:/, "");

/** The module of a `require("…")` call. */
function requiredModule(node: ts.Expression | undefined): string | undefined {
  if (!node || !ts.isCallExpression(node) || !ts.isIdentifier(node.expression) || node.expression.text !== "require") {
    return undefined;
  }

  const [specifier, ...others] = node.arguments;

  return specifier && others.length === 0 && ts.isStringLiteralLike(specifier)
    ? normalizeModule(specifier.text)
    : undefined;
}

type Imports = Map<string, ImportBinding>;

/** `import a, * as b from "m"`, `import { c as d } from "m"`. */
function addImport({ importClause: clause, moduleSpecifier }: ts.ImportDeclaration, imports: Imports): void {
  if (!clause || !ts.isStringLiteral(moduleSpecifier)) {
    return;
  }

  const module = normalizeModule(moduleSpecifier.text);
  const bindings = clause.namedBindings;

  if (clause.name) {
    imports.set(clause.name.text, { module, member: "default" });
  }

  if (bindings && ts.isNamespaceImport(bindings)) {
    imports.set(bindings.name.text, { module, member: "*" });
  }

  if (bindings && ts.isNamedImports(bindings)) {
    for (const { name, propertyName } of bindings.elements) {
      imports.set(name.text, { module, member: (propertyName ?? name).getText() });
    }
  }
}

/** `import a = require("m")`. */
function addImportEquals({ name, moduleReference }: ts.ImportEqualsDeclaration, imports: Imports): void {
  if (ts.isExternalModuleReference(moduleReference) && ts.isStringLiteral(moduleReference.expression)) {
    imports.set(name.text, { module: normalizeModule(moduleReference.expression.text), member: "*" });
  }
}

/** `const a = require("m")`, `const { b, c: d } = require("m")`. */
function addRequire({ name, initializer }: ts.VariableDeclaration, imports: Imports): void {
  const module = requiredModule(initializer);

  if (!module) {
    return;
  }

  if (ts.isIdentifier(name)) {
    imports.set(name.text, { module, member: "*" });
  } else if (ts.isObjectBindingPattern(name)) {
    for (const element of name.elements) {
      if (ts.isIdentifier(element.name)) {
        const member = element.propertyName?.getText() ?? element.name.text;

        imports.set(element.name.text, { module, member });
      }
    }
  }
}

/** Collects ES module imports and `require` bindings of a file. */
export function collectImports(sf: ts.SourceFile): Imports {
  const imports: Imports = new Map();
  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node)) {
      addImport(node, imports);
    } else if (ts.isImportEqualsDeclaration(node)) {
      addImportEquals(node, imports);
    } else if (ts.isVariableDeclaration(node)) {
      addRequire(node, imports);
    }

    ts.forEachChild(node, visit);
  };

  visit(sf);

  return imports;
}

/**
 * Resolves a callee to `{module, member}` when it refers to an imported module
 * member: `exec(...)`, `cp.exec(...)`, `require("child_process").exec(...)`.
 */
export function resolveImportedCallee(
  callee: ts.Expression,
  imports: Map<string, ImportBinding>,
): ImportBinding | undefined {
  if (ts.isIdentifier(callee)) {
    const binding = imports.get(callee.text);

    return binding && binding.member !== "*" && binding.member !== "default" ? binding : undefined;
  }

  if (ts.isPropertyAccessExpression(callee)) {
    const object = callee.expression;
    const member = callee.name.text;

    if (ts.isIdentifier(object)) {
      const binding = imports.get(object.text);

      if (binding && (binding.member === "*" || binding.member === "default")) {
        return { module: binding.module, member };
      }
    }

    const required = requiredModule(object);

    if (required) {
      return { module: required, member };
    }
  }

  return undefined;
}
