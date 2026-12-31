import type { PluginIssue } from "@qualis/schema";

/** The issues imported from the reports of other tools. */
export interface ExternalIssues {
  /** Imported issues per file. */
  issues: Map<string, PluginIssue[]>;
  /** The reports read. */
  files: string[];
}
