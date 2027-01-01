import type { PickerGroup } from "../types/picker-group";
import type { PickerRow } from "../types/picker-row";

/** The list of the projects, by the outcome of their quality gate. */
export class PickerGroups {
  /** In the order of the list: what needs attention first. */
  private static readonly ORDER = [
    { gate: "failed", title: "status.failed" },
    { gate: "passed", title: "status.passed" },
    { gate: "none", title: "term.noAnalysis" },
  ] as const;

  /** The projects whose name contains a text, in groups; without the empty ones. */
  static of(rows: PickerRow[], query: string): PickerGroup[] {
    const text = query.trim().toLowerCase();
    const found = rows.filter(({ tab }) => tab.name.toLowerCase().includes(text));

    return PickerGroups.ORDER.map((group) => ({
      ...group,
      rows: found.filter(({ tab }) => (tab.gate ?? "none") === group.gate),
    })).filter((group) => group.rows.length > 0);
  }
}
