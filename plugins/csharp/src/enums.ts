import { readFileSync } from "node:fs";
import type { Node, Parser } from "web-tree-sitter";
import { childrenOf, namedChildrenOf, walk } from "./syntax.js";

/** The values of the enums of a project, by the name of the enum. */
export type Enums = ReadonlyMap<string, readonly string[]>;

const isFlags = (declaration: Node) =>
  childrenOf(declaration).some((c) => c.type === "attribute_list" && /\bFlags\b/.test(c.text));

/** Adds the enums a file declares; those with `[Flags]` are combined, so a switch never lists them all. */
function collect(root: Node, enums: Map<string, string[] | undefined>): void {
  walk(root, (node) => {
    const name = node.type === "enum_declaration" ? node.childForFieldName("name")?.text : undefined;

    if (name !== undefined) {
      const members = namedChildrenOf(node.childForFieldName("body"))
        .filter((c) => c.type === "enum_member_declaration")
        .flatMap((c) => c.childForFieldName("name")?.text ?? []);

      // Two enums with the same name cannot be told apart without their namespaces.
      enums.set(name, enums.has(name) || isFlags(node) ? undefined : members);
    }
  });
}

const known = (enums: ReadonlyMap<string, string[] | undefined>): Enums =>
  new Map([...enums].flatMap(([name, members]) => (members ? [[name, members] as const] : [])));

/** The enums of one file. */
export function enumsOf(root: Node): Enums {
  const enums = new Map<string, string[] | undefined>();

  collect(root, enums);

  return known(enums);
}

/** The enums of the files of a project. A file that cannot be read has its own warning, when it is analysed. */
export function projectEnums(files: readonly { absolutePath: string }[], parser: Parser): Enums {
  const enums = new Map<string, string[] | undefined>();

  for (const { absolutePath } of files) {
    const content = textOf(absolutePath);
    const tree = /\benum\s/.test(content) ? parser.parse(content) : null;

    if (tree) {
      collect(tree.rootNode, enums);
      tree.delete();
    }
  }

  return known(enums);
}

function textOf(file: string): string {
  try {
    return readFileSync(file, "utf8");
  } catch {
    return "";
  }
}
