import type { UiKey } from "@/lib/i18n/i18n";
import type { PickerRow } from "./picker-row";

/** The projects of the list whose quality gate says the same. */
export interface PickerGroup {
  gate: "failed" | "passed" | "none";
  title: UiKey;
  rows: PickerRow[];
}
