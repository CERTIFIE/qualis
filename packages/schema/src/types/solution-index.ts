// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
export interface SolutionIndex {
  $schema?: string;
  schemaVersion: string;
  name: string;
  /**
   * When the solution was last analysed from its root.
   */
  analyzedAt?: string;
  /**
   * What the solution is made of: the tags of its members.
   *
   * Items: What a project is made of. `api` is for a server that programs of others can call, not only its own pages.
   */
  tags?: ("frontend" | "backend" | "api" | "database")[];
  members: {
    /**
     * Member folder relative to the solution root, forward slashes.
     */
    path: string;
    key: string;
    name: string;
    /**
     * The member's latest report, relative to the solution root (e.g. packages/core/.qualis/report.json).
     */
    report?: string;
    /**
     * What the member is made of.
     *
     * Items: What a project is made of. `api` is for a server that programs of others can call, not only its own pages.
     */
    tags?: ("frontend" | "backend" | "api" | "database")[];
  }[];
}
