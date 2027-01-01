import type { SolutionTab } from "../../../types/solution-tab";

/** A project in the list. */
export interface PickerRow {
  tab: SolutionTab;
  /** The name to show: that of the project, or a shorter one. */
  name: string;
  /** Its place among the tabs of the solution. */
  index: number;
}
