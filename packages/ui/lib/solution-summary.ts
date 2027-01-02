import type { Rating, Ratings } from "@qualis/schema";
import type { GateSummary } from "@/types/gate-summary";
import type { Member } from "@/types/member";
import type { MemberLatest } from "@/types/member-latest";
import type { ProjectView } from "./projects/project-view";
import { RatingBands } from "./rating-bands";
import { Vocabulary } from "./vocabulary";
import type { RatingKey, SolutionMetrics } from "@/types/solution-metrics";

type Analysed = Member & { latest: MemberLatest };

/**
 * Metrics of a solution from the latest analyses of its projects (no I/O):
 * - sums: issues, lines of code, technical debt;
 * - weighted averages: coverage by lines to cover, duplications by lines, debt ratio by lines of code;
 * - ratings: the worst among the projects ("worst of N");
 * - quality gate: none of its own, the projects' gates are counted;
 * - trend: the sum of each project's latest issues as of each analysis date, from the date every project has an
 *   analysis; omitted when a project has none or fewer than two points remain.
 */
export class SolutionSummary {
  static readonly RATINGS: readonly RatingKey[] = ["reliability", "security", "maintainability"];

  static of(members: readonly Member[]): SolutionMetrics {
    const analysed = members.filter((m): m is Analysed => m.latest !== null);
    const sum = (value: (l: MemberLatest) => number) => analysed.reduce((s, m) => s + value(m.latest), 0);
    const ratings = SolutionSummary.ratings(analysed);
    const worstBy = (kind: RatingKey) =>
      analysed.filter((m) => m.latest.ratings[kind] === ratings?.[kind]).map((m) => m.name);

    return {
      projects: members.length,
      analysed: analysed.length,
      analyses: members.reduce((s, m) => s + m.analyses, 0),
      issues: sum((l) => l.issues),
      ncloc: sum((l) => l.ncloc),
      debtMinutes: sum((l) => l.debtMinutes),
      coverage: SolutionSummary.mean(analysed.map((m) => [m.latest.coverage, m.latest.linesToCover])),
      duplication: SolutionSummary.mean(analysed.map((m) => [m.latest.duplication, m.latest.lines])),
      debtRatio: SolutionSummary.mean(analysed.map((m) => [m.latest.debtRatio, m.latest.ncloc])),
      ratings,
      worstBy: {
        reliability: worstBy("reliability"),
        security: worstBy("security"),
        maintainability: worstBy("maintainability"),
      },
      gate: SolutionSummary.gate(members),
      tags: Vocabulary.PROJECT_TAGS.filter((tag) => analysed.some((m) => m.latest.tags.includes(tag))),
      lowestCoverage: SolutionSummary.lowestCoverage(analysed),
      shares: analysed
        .map((m) => ({ key: m.key, name: m.name, ncloc: m.latest.ncloc }))
        .sort((a, b) => b.ncloc - a.ncloc),
      latest: SolutionSummary.newest(analysed.map((m) => m.latest.finishedAt)),
      trend: SolutionSummary.trend(members),
    };
  }

  /** A project as a member of a solution. */
  static member(this: void, project: ProjectView): Member {
    return {
      key: project.key,
      name: project.name,
      analyses: project.analyses.length,
      latest: project.analyses[0] ?? null,
      history: project.analyses
        .map((a) => ({ date: a.finishedAt, issues: a.issues, failed: a.gate === "failed" }))
        .reverse(),
    };
  }

  static gate(members: readonly Member[]): GateSummary {
    const analysed = members.filter((m) => m.latest);
    const failed = analysed.filter((m) => m.latest?.gate === "failed").map((m) => ({ key: m.key, name: m.name }));
    const status = failed.length ? "failed" : "passed";

    return {
      analysed: analysed.length,
      passed: analysed.length - failed.length,
      failed,
      status: analysed.length ? status : "none",
    };
  }

  /**
   * Sum of each project's latest issues at every analysis date, starting at the date when every project has an
   * analysis. Null when a project has no analysis or fewer than two points remain.
   */
  static trend(members: readonly Member[]): SolutionMetrics["trend"] {
    const start = SolutionSummary.newest(members.map((m) => m.history[0]?.date ?? ""));

    if (!start || members.some((m) => !m.history.length)) {
      return null;
    }

    const dates = new Set(members.flatMap((m) => m.history.map((h) => h.date)).filter((date) => date >= start));

    if (dates.size < 2) {
      return null;
    }

    return [...dates].sort().map((date) => ({
      date,
      value: members.reduce((sum, m) => sum + (m.history.findLast((h) => h.date <= date)?.issues ?? 0), 0),
      failed: members.some((m) => m.history.some((h) => h.date === date && h.failed)),
    }));
  }

  private static ratings(analysed: readonly Analysed[]): Ratings | null {
    const worst = (kind: RatingKey): Rating | null => RatingBands.worst(analysed.map((m) => m.latest.ratings[kind]));
    const [reliability, security, maintainability] = [
      worst("reliability"),
      worst("security"),
      worst("maintainability"),
    ];

    return reliability && security && maintainability ? { reliability, security, maintainability } : null;
  }

  /** Weighted mean of the pairs whose value is known and whose weight is positive; null when there is none. */
  private static mean(pairs: ReadonlyArray<[value: number | null, weight: number | null]>): number | null {
    let sum = 0;
    let total = 0;

    for (const [value, weight] of pairs) {
      if (value !== null && weight !== null && weight > 0) {
        sum += value * weight;
        total += weight;
      }
    }

    return total > 0 ? sum / total : null;
  }

  private static lowestCoverage(analysed: readonly Analysed[]): SolutionMetrics["lowestCoverage"] {
    const [lowest] = analysed
      .flatMap(({ key, name, latest: { coverage } }) => (coverage === null ? [] : [{ key, name, coverage }]))
      .sort((a, b) => a.coverage - b.coverage);

    return lowest ?? null;
  }

  /** The latest of some ISO dates; null for none. */
  private static newest(dates: readonly string[]): string | null {
    return [...dates].sort().at(-1) ?? null;
  }
}
