// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
export interface DependencyManifest {
  path: string;
  ecosystem: "npm" | "NuGet";
  kind: string;
  packages: number;
}
