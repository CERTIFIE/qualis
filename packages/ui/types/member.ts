import type { MemberLatest } from "@/types/member-latest";

/** A project of a solution. */
export interface Member {
  key: string;
  name: string;
  /** Latest analysis; null when the project has none. */
  latest: MemberLatest | null;
  /** Issues of every analysis, oldest first. */
  history: Array<{ date: string; issues: number; failed: boolean }>;
  analyses: number;
}
