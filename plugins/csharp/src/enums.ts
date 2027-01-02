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

/** The enums of some files. */
export function enumsOf(contents: readonly string[], parser: Parser): Enums {
  const enums = new Map<string, string[] | undefined>();

  for (const content of contents) {
    const tree = /\benum\s/.test(content) ? parser.parse(content) : null;

    if (tree) {
      collect(tree.rootNode, enums);
      tree.delete();
    }
  }

  return new Map([...enums].flatMap(([name, members]) => (members ? [[name, members] as const] : [])));
}
