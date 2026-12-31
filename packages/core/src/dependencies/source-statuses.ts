import type { DependencySourceId, DependencySourceStatus } from "@qualis/schema";
import type { DependencyNote } from "./dependency-note.js";

/** What a source answered: how many from the cache, the oldest stale answer, its error. */
export type SourceAnswer = { fromCache: number; staleSince?: number; error?: string };

/** The status of each advisory database for the report, and the notes about those that did not answer in full. */
export class SourceStatuses {
  static readonly ALL: DependencySourceId[] = ["osv", "github", "nvd"];

  private static readonly NAMES: Readonly<Record<DependencySourceId, string>> = {
    osv: "OSV.dev",
    github: "GitHub Advisory Database",
    nvd: "NIST NVD",
  };

  readonly list: DependencySourceStatus[] = [];

  /** A source that answered for `checked` of `total` packages (or CVEs). */
  add(
    id: DependencySourceId,
    total: number,
    answer: SourceAnswer,
    checked: number,
    extra: Partial<DependencySourceStatus> = {},
  ): DependencySourceStatus {
    const status: DependencySourceStatus = {
      id,
      name: SourceStatuses.NAMES[id],
      status: SourceStatuses.state(checked, total),
      checked,
      total,
      fromCache: answer.fromCache,
      ...(answer.staleSince !== undefined && { staleSince: new Date(answer.staleSince).toISOString() }),
      ...extra,
    };

    if (answer.error) {
      status.message = answer.error;
    }

    this.list.push(status);

    return status;
  }

  /** A source that had nothing to do, or was not asked. */
  addIdle(
    id: DependencySourceId,
    status: "ok" | "disabled",
    message: string,
    extra: Partial<DependencySourceStatus> = {},
  ): void {
    this.list.push({
      id,
      name: SourceStatuses.NAMES[id],
      status,
      checked: 0,
      total: 0,
      fromCache: 0,
      ...extra,
      message,
    });
  }

  /** Adds the disabled sources, then puts the sources in their usual order. */
  complete(enabled: Set<DependencySourceId>): void {
    for (const id of SourceStatuses.ALL) {
      if (!enabled.has(id) && !this.list.some((s) => s.id === id)) {
        this.addIdle(id, "disabled", "disabled in dependencies.sources");
      }
    }

    this.list.sort((a, b) => SourceStatuses.ALL.indexOf(a.id) - SourceStatuses.ALL.indexOf(b.id));
  }

  /** Every source that did not answer for everything is a warning. */
  notes(): DependencyNote[] {
    return this.list.flatMap((s) => SourceStatuses.notesOf(s));
  }

  private static state(checked: number, total: number): DependencySourceStatus["status"] {
    if (checked === total) {
      return "ok";
    }

    return checked === 0 ? "failed" : "partial";
  }

  private static notesOf(s: DependencySourceStatus): DependencyNote[] {
    if (s.status === "disabled") {
      return [{ level: "info", message: `${s.name} was not consulted: disabled in dependencies.sources` }];
    }

    const notes: DependencyNote[] = [];
    const what = s.id === "nvd" ? "CVEs" : "packages";
    const why = s.message ? ` (${s.message})` : "";

    if (s.status !== "ok") {
      const checked = s.status === "failed" ? `no ${what} checked` : `only ${s.checked} of ${s.total} ${what} checked`;

      notes.push({
        level: "warning",
        message: `${s.name}: ${checked}${why}. Vulnerabilities this source knows about may be missing from the report.`,
      });
    }

    if (s.staleSince) {
      notes.push({
        level: "warning",
        message: `${s.name}: could not be reached, cached answers from ${s.staleSince.slice(0, 10)} were used for some ${what}${why}`,
      });
    }

    return notes;
  }
}
