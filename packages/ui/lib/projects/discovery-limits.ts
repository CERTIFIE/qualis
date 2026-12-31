/** How far the search for project folders goes. */
export interface DiscoveryLimits {
  /** Levels of sub-folders searched below the folder (default 4). */
  maxDepth?: number;
  /** Folders read at most, to keep huge trees fast (default 5000). */
  maxFolders?: number;
}
