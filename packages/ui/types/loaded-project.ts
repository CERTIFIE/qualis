import type { LoadedReport } from "@/lib/projects/loaded-report";

/** A project with the analysis a page shows. */
export interface LoadedProject extends LoadedReport {
  /** The selected analysis when it is not the latest, for links. */
  analysisParam: string | undefined;
}
