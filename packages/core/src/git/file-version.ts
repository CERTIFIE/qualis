/** The content a file had in some commit. */
export interface FileVersion {
  /** The name git gives to the content. */
  blob: string;
  /** Relative to the analysed folder. */
  path: string;
}
