/** A package of the member's dependency tree, before its manifest and line are known. */
export interface MemberPackage {
  name: string;
  version: string;
  direct: boolean;
  dev: boolean;
  /** Direct dependency that brings it in (itself for a direct one). */
  via: string;
  /** Where the lockfile says it was downloaded from, when it says so. */
  resolved?: string;
}
