import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { Language, Parser, type Node } from "web-tree-sitter";
import type { PluginDiagnostic } from "@qualis/plugin-api";
import { childrenOf } from "./syntax.js";

const require = createRequire(import.meta.url);

let languagePromise: Promise<Language> | undefined;

/** The grammar shipped in grammar/ (published package), or the one of the dev dependency. */
function grammarPath(): string {
  const bundled = fileURLToPath(new URL("../grammar/tree-sitter-ruby.wasm", import.meta.url));

  return existsSync(bundled) ? bundled : require.resolve("tree-sitter-ruby/tree-sitter-ruby.wasm");
}

/** Loads the tree-sitter runtime and the Ruby grammar (WebAssembly) once per process. */
export function loadLanguage(): Promise<Language> {
  languagePromise ??= (async () => {
    await Parser.init();

    return Language.load(grammarPath());
  })();

  return languagePromise;
}

/** The first node, in source order, that the parser could not read or had to add. */
function firstError(node: Node): Node | undefined {
  if (!node.hasError || node.type === "ERROR" || node.isMissing) {
    return node.hasError ? node : undefined;
  }

  return childrenOf(node)
    .map(firstError)
    .find((error) => error !== undefined);
}

/** The warning about the syntax errors of a file, which names the line of the first. */
export function syntaxErrors(root: Node): PluginDiagnostic[] {
  if (!root.hasError) {
    return [];
  }

  const line = (firstError(root) ?? root).startPosition.row + 1;

  return [{ level: "warning", message: `Syntax error near line ${line}; results for this file may be incomplete.` }];
}
