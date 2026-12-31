import type { Advisory } from "./sources/index.js";

/** The advisories of one package grouped by vulnerability. */
export class AdvisoryGroups {
  /** Groups the advisories that describe the same vulnerability: they share an id or an alias, directly or not. */
  static group(advisories: Advisory[]): Advisory[][] {
    const parent = advisories.map((_, i) => i);
    const find = (i: number): number => {
      let root = i;

      while (parent[root] !== root) {
        root = parent[root] ?? root;
      }

      return root;
    };
    const owner = new Map<string, number>();

    for (const [i, a] of advisories.entries()) {
      for (const id of [a.id, ...a.aliases]) {
        const j = owner.get(id);

        if (j === undefined) {
          owner.set(id, i);
        } else {
          parent[find(i)] = find(j);
        }
      }
    }

    const groups = new Map<number, Advisory[]>();

    for (const [i, a] of advisories.entries()) {
      groups.set(find(i), [...(groups.get(find(i)) ?? []), a]);
    }

    return [...groups.values()];
  }
}
