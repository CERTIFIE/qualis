import type { PickerRow } from "./picker-row";

export interface ProjectPickerProps {
  label: string;
  rows: PickerRow[];
  /** The place among the tabs of the one shown. */
  current: number;
  /** False where a keyboard on the screen would cover the list. */
  startsInSearch: boolean;
  onChoose: (index: number) => void;
}
