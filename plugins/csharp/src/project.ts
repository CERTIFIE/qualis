import { readFileSync } from "node:fs";
import type { Parser } from "web-tree-sitter";
import { enumsOf, type Enums } from "./enums.js";

/** What the rules know about the project besides the file they look at. */
export interface ProjectFacts {
  /** The values of the enums of the project. */
  enums: Enums;
  /** The classes saved in a database with Entity Framework. */
  entities: ReadonlySet<string>;
  /** Whether the project asks for a signed-in user everywhere, so the attribute is not needed. */
  isGuarded: boolean;
}

const GUARDS = /\b(FallbackPolicy|SetFallbackPolicy|RequireAuthorization|AuthorizeFilter)\b/;
const ENTITIES = /\bDbSet<(\w+)>/g;

/** What the texts of some files say about their project. */
export function factsOf(contents: readonly string[], parser: Parser): ProjectFacts {
  return {
    enums: enumsOf(contents, parser),
    entities: new Set(contents.flatMap((text) => [...text.matchAll(ENTITIES)].map(([, name = ""]) => name))),
    isGuarded: contents.some((text) => GUARDS.test(text)),
  };
}

/** What the files of a project say. A file that cannot be read has its own warning, when it is analysed. */
export const projectFacts = (files: readonly { absolutePath: string }[], parser: Parser): ProjectFacts =>
  factsOf(
    files.map(({ absolutePath }) => textOf(absolutePath)),
    parser,
  );

function textOf(file: string): string {
  try {
    return readFileSync(file, "utf8");
  } catch {
    return "";
  }
}
