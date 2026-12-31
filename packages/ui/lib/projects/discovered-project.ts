import type { QualisFolder } from "./qualis-folder";

/** A folder with a `.qualis/`, found by the search. */
export interface DiscoveredProject {
  /** Real path of the project folder. */
  path: string;
  /** Path relative to the searched folder ("" for the folder itself). */
  rel: string;
  qualis: QualisFolder;
}
