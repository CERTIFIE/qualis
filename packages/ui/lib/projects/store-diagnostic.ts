/** A report file that cannot be read, and why. */
export interface StoreDiagnostic {
  file: string;
  /** Whether the file could not be read, or is not a report. */
  problem: "unreadable" | "invalid";
  /** What the system or the check of the report says, in English. */
  reason: string;
}
