import type { AnalysisParameters, OverallMeasures } from "@qualis/schema";

/** Props of NoDuplications: how the search was set, and over what. */
export interface NoDuplicationsProps {
  parameters: AnalysisParameters["duplication"];
  measures: OverallMeasures;
}
