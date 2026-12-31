import type { MissingData } from "@qualis/schema";
import type { UiKey } from "@/lib/i18n/i18n";

type Measure = "tests" | "coverage";

/** The keys of the titles that say why an analysis has no tests or no coverage. */
export class MissingDataTitle {
  static of(measure: Measure, data: MissingData | undefined): UiKey {
    return `missing.${measure}.${data?.reason ?? "none"}`;
  }
}
