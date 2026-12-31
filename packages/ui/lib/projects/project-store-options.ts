/** Where the store finds the projects, and how much it keeps. */
export interface ProjectStoreOptions {
  /** Folders given when the UI starts, each with the projects below it. */
  folders: readonly string[];
  /** Root folder whose projects are all shown (QUALIS_BROWSE_ROOT), or null. */
  root: string | null;
  /** Minimum time between two scans of the project folders (default 2 s). */
  ttlMs?: number;
  /** Parsed reports kept in memory (default 6). Summaries of all files are always kept. */
  maxReports?: number;
}
