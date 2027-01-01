/** A secret, or the personal data of a file, that the commits hold and the files no longer do. */
export interface HistoryFinding {
  /** The rule on the files that found it, without the id of its plugin. */
  rule: string;
  what: string;
  path: string;
  /** In the version of the file the commit has. */
  line: number;
  /** The commit, as its short name and its day; null when git does not tell it. */
  commit: { name: string; day: string } | null;
  /** The name git gives to the content. */
  blob: string;
  /** How many values: always 1 for a secret. */
  count: number;
}
