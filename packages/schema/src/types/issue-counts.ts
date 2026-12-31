// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
export interface IssueCounts {
  total: number;
  blocker: number;
  critical: number;
  major: number;
  minor: number;
  info: number;
  bugs: number;
  vulnerabilities: number;
  codeSmells: number;
  securityHotspots: number;
}
