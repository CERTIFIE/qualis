import type { GateReason } from "@/types/gate-reason";
import type { MemberLatest } from "@/types/member-latest";

/** An analysis as the lists show it: what is kept in memory of every report file. */
export interface AnalysisSummary extends MemberLatest {
  id: string;
  /** Absolute path of the report file. */
  file: string;
  revision: string | null;
  /** Why the quality gate fails; empty when it passed. */
  gateReasons: GateReason[];
  files: number;
  hasNewCode: boolean;
  hasDependencies: boolean;
  hasEnvironment: boolean;
  projectKey: string;
  projectName: string;
}
