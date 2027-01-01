/** A secret or a personal data item found in a file. It never holds the value, only where it is. */
export interface SensitiveFinding {
  /** The rule without the id of its plugin: `private-key`. */
  rule: string;
  /** What was found, for the message: `GitHub token`. */
  what: string;
  /** Offsets of the value in the text of the file. */
  start: number;
  end: number;
}
