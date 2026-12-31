/** A file of the project that is analysed. */
export interface DiscoveredFile {
  /** Relative to the project root, forward slashes. */
  path: string;
  absolutePath: string;
  size: number;
}
