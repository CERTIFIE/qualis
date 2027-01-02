// What a file imports: cycles between files, and packages the project does not ask for.
import path from "node:path";
import ts from "typescript";
import { REF } from "../references.js";
import type { Rule, RuleContext } from "./context.js";
import { define } from "./define.js";
import { stringValue } from "./expressions.js";

export const importCycle: Rule = {
  definition: define("import-cycle", {
    equivalents: { eslint: ["import/no-cycle", "import-x/no-cycle"] },
    name: "Files should not import each other in a circle",
    type: "code-smell",
    severity: "major",
    tags: ["design"],
    effortMinutes: 30,
    description:
      "Reports a file that imports another one which, directly or through others, imports it back. Each group of files is reported once.",
    rationale:
      "Which of them runs first depends on who imports them: a value can still be missing when it is read. And none of them can be understood, tested or moved without the others. What they share goes in a file of its own.",
    exceptions: "Imports of types, which are not in the running program, are ignored.",
    noncompliantExample:
      '// order.ts\nimport { Customer } from "./customer.js";\n\n// customer.ts\nimport { Order } from "./order.js";',
    compliantExample:
      '// order.ts\nimport { Customer } from "./customer.js";\n\n// customer.ts\nexport class Customer {}',
    references: [REF.cwe1047, REF.mdnCyclicImports],
  }),
  check(ctx) {
    const cycle = ctx.project.cycleFrom(path.normalize(ctx.sf.fileName));

    if (cycle) {
      const names = cycle.files.map((file) => path.basename(file)).join(", ");

      ctx.report(cycle.specifier, `These files import each other: ${names}.`);
    }
  },
};

/** The name of an npm package: letters, digits and a few signs, with the scope before it. */
const PACKAGE = /^(@[a-z0-9~][\w.~-]*\/)?[a-z0-9][\w.~-]*$/;
/** Modules that the place where the code runs gives by itself. */
const GIVEN = new Set(["bun", "electron", "k6", "vscode"]);

/** The package of a specifier: `@scope/name` of `@scope/name/file`. */
function packageOf(specifier: string): string | undefined {
  const name = specifier
    .split("/")
    .slice(0, specifier.startsWith("@") ? 2 : 1)
    .join("/");

  return PACKAGE.test(name) && !GIVEN.has(name) ? name : undefined;
}

/** The module that a statement or a call loads. */
function loadedBy(node: ts.Node): ts.Expression | undefined {
  if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
    return node.moduleSpecifier;
  }

  if (!ts.isCallExpression(node) || node.arguments.length !== 1) {
    return undefined;
  }

  const { expression } = node;
  const isLoad =
    expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(expression) && expression.text === "require");

  return isLoad ? node.arguments[0] : undefined;
}

/** Whether a name is not the one of a package but of something in the project, such as a path of `tsconfig.json`. */
function isLocal(specifier: ts.Expression, { checker, project, sf }: RuleContext): boolean {
  const declarations = checker?.getSymbolAtLocation(specifier)?.declarations ?? [];
  const isOwnFile = declarations.some(
    (d) => !ts.isSourceFile(d) || (!d.fileName.includes("/node_modules/") && !d.isDeclarationFile),
  );

  return isOwnFile || project.isAlias(sf.fileName, stringValue(specifier) ?? "");
}

export const undeclaredPackage: Rule = {
  definition: define("undeclared-package", {
    equivalents: {
      eslint: ["n/no-extraneous-import", "n/no-extraneous-require", "import/no-extraneous-dependencies"],
    },
    name: "An imported package should be in package.json",
    type: "bug",
    severity: "major",
    tags: ["dependencies"],
    effortMinutes: 5,
    description:
      "Reports the import of a package that neither the `package.json` of the project nor the ones of the folders above it name.",
    rationale:
      "The package is there only because another one brings it. When that one is updated or removed the program stops working, and nobody checks the version that is used.",
    exceptions:
      "The modules of Node.js, the paths of `tsconfig.json` and projects without a `package.json` are ignored.",
    noncompliantExample:
      '// report.ts\nimport chalk from "chalk";\n\n// package.json\n{ "dependencies": { "commander": "^14.0.0" } }',
    compliantExample:
      '// report.ts\nimport chalk from "chalk";\n\n// package.json\n{ "dependencies": { "chalk": "^5.0.0" } }',
    references: [REF.npmDependencies],
  }),
  visit(node, ctx) {
    const specifier = loadedBy(node);
    const name = packageOf(stringValue(specifier) ?? "");

    if (!specifier || name === undefined || ctx.project.declares(ctx.sf.fileName, name) !== false) {
      return;
    }

    if (!isLocal(specifier, ctx)) {
      ctx.report(specifier, `"${name}" is not in package.json; add it to the dependencies.`);
    }
  },
};
