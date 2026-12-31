import { LockText } from "../lock-text.js";

/** A YAML block mapping: keys to nested mappings or to scalar text. */
export type YamlMap = { [key: string]: YamlMap | string };

/** Reads the block mappings of a YAML file such as pnpm-lock.yaml (sequences and flow values kept as text). */
export class BlockYaml {
  static parse(text: string): YamlMap {
    const root: YamlMap = {};
    const stack: { indent: number; map: YamlMap }[] = [{ indent: -1, map: root }];

    for (const raw of text.split(/\r?\n/)) {
      const entry = BlockYaml.isEntry(raw) ? LockText.yamlKeyValue(raw.trim()) : null;

      if (!entry) {
        continue;
      }

      const indent = raw.length - raw.trimStart().length;

      while (stack.length > 1 && (stack.at(-1)?.indent ?? -1) >= indent) {
        stack.pop();
      }

      const parent = stack.at(-1)?.map ?? root;
      const value = entry.value?.trim();

      if (value === undefined || value === "") {
        const child: YamlMap = {};

        parent[entry.key] = child;
        stack.push({ indent, map: child });
      } else {
        parent[entry.key] = value.replace(/^'(.*)'$/, "$1").replace(/^"(.*)"$/, "$1");
      }
    }

    return root;
  }

  /** The mapping a value is, or an empty one for text and missing values. */
  static map(value: YamlMap | string | undefined): YamlMap {
    return value && typeof value === "object" ? value : {};
  }

  /** Not blank, a comment or a sequence item. */
  private static isEntry(raw: string): boolean {
    const line = raw.trimStart();

    return line !== "" && !line.startsWith("#") && !line.startsWith("- ");
  }
}
