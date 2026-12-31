import type { ProjectDetection } from "@qualis/core";

/** The projects a person chooses by number: `1,3-4`. */
export class ProjectSelection {
  /** The folders of the chosen projects, in the order of the list; null when a part is not a number of the list. */
  static parse(answer: string, detection: ProjectDetection): string[] | null {
    const all = detection.candidates;
    const picked = new Set<number>();

    for (const part of answer.split(/[,\s]+/).filter(Boolean)) {
      const numbers = ProjectSelection.numbers(part, all.length);

      if (!numbers) {
        return null;
      }

      for (const n of numbers) {
        picked.add(n);
      }
    }

    return all.filter((_, i) => picked.has(i + 1)).map((c) => c.path);
  }

  /**
   * The project numbers a part of the answer names (`3`, or `2-5`), each between 1 and `count`; null for anything
   * else. The bounds are checked before a range is expanded, so that `1-4294967296` is refused instead of allocated.
   */
  private static numbers(part: string, count: number): number[] | null {
    const range = /^(\d+)-(\d+)$/.exec(part) ?? /^(\d+)$/.exec(part);

    if (!range) {
      return null;
    }

    const first = Number(range[1]);
    const last = Number(range[2] ?? range[1]);

    if (first < 1 || last > count || first > last) {
      return null;
    }

    return Array.from({ length: last - first + 1 }, (_, i) => first + i);
  }
}
