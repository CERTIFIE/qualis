import type { Advisory } from "./advisory.js";

/** Result of a source for a list of packages. */
export interface SourceResult {
  /** Advisories per package key; a package without an entry was not checked. */
  advisories: Map<string, Advisory[]>;
  fromCache: number;
  /** Oldest cached answer used past its lifetime (source not reachable or offline), ms since epoch. */
  staleSince?: number;
  error?: string;
  /** Things the person must know about how the source was queried (e.g. a rejected token). */
  notices: string[];
}
