import { createHash } from "node:crypto";
import type { DuplicationGroup } from "@qualis/schema";
import type { CpdInput } from "./cpd-input.js";
import type { DuplicationResult } from "./duplication-result.js";
import { RollingHash } from "./rolling-hash.js";

/** A window of tokens: the file and the index of its first token. */
type Occurrence = { file: number; index: number };

type Span = DuplicationGroup["occurrences"][number];

/**
 * Detects duplicated blocks (type-1 clones: identical token sequences, layout and comments ignored) of at least
 * `minTokens` tokens spanning at least `minLines` lines, within and across files.
 */
export class DuplicationDetector {
  private readonly files: CpdInput[];
  /** The group of each window of each file. */
  private readonly groupOf: number[][] = [];
  /** The windows of each group: the windows with the same hash. */
  private readonly groups: Occurrence[][] = [];
  private readonly result: DuplicationGroup[] = [];
  private readonly duplicatedLines = new Map<string, Set<number>>();
  /** Groups already reported, or part of a reported chain. */
  private readonly seen = new Set<number>();

  private constructor(
    inputs: CpdInput[],
    private readonly minTokens: number,
    private readonly minLines: number,
  ) {
    this.files = inputs.filter((f) => f.tokens.length >= minTokens);
  }

  static detect(inputs: CpdInput[], minTokens: number, minLines: number): DuplicationResult {
    const detector = new DuplicationDetector(inputs, minTokens, minLines);

    detector.index();

    for (const [f, ids] of detector.groupOf.entries()) {
      for (let i = 0; i < ids.length; i++) {
        detector.visit(f, ids, i);
      }
    }

    return { groups: detector.result, duplicatedLines: detector.duplicatedLines };
  }

  /** Groups the windows of every file by hash. */
  private index(): void {
    const byHash = new Map<string, number>();

    for (const [f, file] of this.files.entries()) {
      const hashes = RollingHash.windows(
        file.tokens.map((t) => RollingHash.image(t.image)),
        this.minTokens,
      );

      this.groupOf.push(
        hashes.map((h, i) => {
          let g = byHash.get(h);

          if (g === undefined) {
            g = this.groups.length;
            this.groups.push([]);
            byHash.set(h, g);
          }

          this.groups[g]?.push({ file: f, index: i });

          return g;
        }),
      );
    }
  }

  /** The window `i` of file `f`: the start of a duplicated block when its group has not been reported yet. */
  private visit(f: number, ids: number[], i: number): void {
    const g = ids[i] ?? -1;
    const group = this.groups[g] ?? [];

    if (this.seen.has(g) || group.length < 2 || this.continuesPrevious(f, i)) {
      return;
    }

    this.seen.add(g);

    // Extend the chain while all occurrences keep matching.
    let j = i;

    while (j + 1 < ids.length && this.continuesPrevious(f, j + 1)) {
      j++;
    }

    const length = this.minTokens + (j - i);
    const spans = this.spans(group, length);

    if (!spans) {
      return;
    }

    // Mark chained groups as consumed.
    for (const id of ids.slice(i, j + 1)) {
      this.seen.add(id);
    }

    this.record(spans, length);
  }

  /**
   * The lines of the occurrences of a block, verified by real token equality (guards against hash collisions), without
   * occurrences overlapping a previous one in the same file; null when fewer than two remain or one is too short.
   */
  private spans(group: Occurrence[], length: number): Span[] | null {
    const first = group[0];
    const occurrences: Occurrence[] = [];

    for (const occ of group) {
      const overlaps = occurrences.some((o) => o.file === occ.file && Math.abs(o.index - occ.index) < length);

      if (first && this.sameTokens(first, occ, length) && !overlaps) {
        occurrences.push(occ);
      }
    }

    if (occurrences.length < 2) {
      return null;
    }

    const spans = occurrences.map((o) => {
      const file = this.files[o.file];

      return {
        path: file?.path ?? "",
        startLine: file?.tokens[o.index]?.startLine ?? 0,
        endLine: file?.tokens[o.index + length - 1]?.endLine ?? 0,
      };
    });

    return spans.some((s) => s.endLine - s.startLine + 1 < this.minLines) ? null : spans;
  }

  private sameTokens(a: Occurrence, b: Occurrence, length: number): boolean {
    const ta = this.files[a.file]?.tokens ?? [];
    const tb = this.files[b.file]?.tokens ?? [];

    for (let k = 0; k < length; k++) {
      if (ta[a.index + k]?.image !== tb[b.index + k]?.image) {
        return false;
      }
    }

    return true;
  }

  /** A window continues the previous one when every occurrence shifts by one position into the same group. */
  private continuesPrevious(f: number, i: number): boolean {
    const ids = this.groupOf[f] ?? [];
    const g = ids[i];
    const prev = ids[i - 1];

    if (i === 0 || g === undefined || prev === undefined) {
      return false;
    }

    const occ = this.groups[g] ?? [];

    if (occ.length !== this.groups[prev]?.length) {
      return false;
    }

    return occ.every((o) => o.index > 0 && this.groupOf[o.file]?.[o.index - 1] === prev);
  }

  private record(spans: Span[], length: number): void {
    const id = createHash("sha256")
      .update(spans.map((s) => `${s.path}:${s.startLine}-${s.endLine}`).join("|"))
      .digest("hex")
      .slice(0, 16);

    this.result.push({ id, tokens: length, occurrences: spans });

    for (const s of spans) {
      const lines = this.duplicatedLines.get(s.path) ?? new Set<number>();

      this.duplicatedLines.set(s.path, lines);

      for (let l = s.startLine; l <= s.endLine; l++) {
        lines.add(l);
      }
    }
  }
}
