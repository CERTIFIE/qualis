// Local ESLint rule: a .tsx file exports or declares at most one React component.
// A component is a top-level function (declaration or arrow/function expression
// assigned to a const) whose name starts with an uppercase letter.

function componentName(node) {
  if (node.type === "FunctionDeclaration" && node.id) {
    return node.id.name;
  }

  if (node.type === "VariableDeclaration") {
    for (const declarator of node.declarations) {
      const init = declarator.init;

      if (declarator.id.type !== "Identifier" || !init) {
        continue;
      }

      if (init.type === "ArrowFunctionExpression" || init.type === "FunctionExpression") {
        return declarator.id.name;
      }
    }
  }

  return undefined;
}

function unwrap(statement) {
  if (statement.type === "ExportNamedDeclaration" || statement.type === "ExportDefaultDeclaration") {
    return statement.declaration ?? statement;
  }

  return statement;
}

export const oneComponentPerFile = {
  meta: {
    type: "suggestion",
    docs: { description: "Allow at most one React component per .tsx file" },
    schema: [],
    messages: {
      extra: "Component '{{name}}' is the component number {{count}} in this file: move it to its own file.",
    },
  },
  create(context) {
    return {
      Program(program) {
        let count = 0;

        for (const statement of program.body) {
          const node = unwrap(statement);
          const name = componentName(node);

          if (!name || !/^[A-Z]/.test(name)) {
            continue;
          }

          count += 1;

          if (count > 1) {
            context.report({ node, messageId: "extra", data: { name, count } });
          }
        }
      },
    };
  },
};

export default {
  rules: {
    "one-component-per-file": oneComponentPerFile,
  },
};
