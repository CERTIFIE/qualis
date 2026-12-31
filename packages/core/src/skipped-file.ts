/** A file of the project that is not analysed, and why. */
export interface SkippedFile {
  path: string;
  reason: string;
  /** A symbolic link that leads outside the project. */
  outside?: boolean;
}
