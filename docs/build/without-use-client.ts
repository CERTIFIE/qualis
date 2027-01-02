import path from "node:path";
import type { Plugin } from "rolldown";
import { parseAst } from "rolldown/parseAst";

const DIRECTIVE = "use client";

/** The syntax of a file, for the parser. */
function languageOf(id: string): "tsx" | "ts" | "jsx" {
  switch (path.extname(id)) {
    case ".tsx":
      return "tsx";
    case ".ts":
    case ".mts":
      return "ts";
    default:
      return "jsx";
  }
}

/**
 * The code without a `"use client"` directive at the top of the module: blanks of the same length take its place, so
 * that every other character, and with it a source map, stays where it was. Anything else, such as another directive
 * or the same text further down, is left alone.
 */
export function withoutUseClient(code: string, id: string): string {
  let result = code;

  for (const statement of parseAst(code, { lang: languageOf(id) }, id).body) {
    if (statement.type !== "ExpressionStatement" || typeof statement.directive !== "string") {
      break;
    }

    if (statement.directive === DIRECTIVE) {
      const { start, end } = statement;

      result = result.slice(0, start) + " ".repeat(end - start) + result.slice(end);
    }
  }

  return result;
}

/**
 * The components of the documentation, and lucide-react, say `"use client"` for the web UI (Next.js). In the bundles of
 * the website, which has no server components, it means nothing, and Rolldown warns that it may not be preserved.
 */
export function clientDirectivePlugin(): Plugin {
  return {
    name: "without-use-client",
    transform: {
      filter: { id: /\.(?:[cm]?js|jsx|m?ts|tsx)$/, code: DIRECTIVE },
      handler: (code, id) => ({ code: withoutUseClient(code, id), map: null }),
    },
  };
}
