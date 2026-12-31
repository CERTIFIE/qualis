import type { QualisConfig } from "@qualis/schema";

/** The configuration of a solution root, which its members inherit. */
export interface ParentConfig {
  /** Folder of the root (where its configuration file is, or would be). */
  dir: string;
  file: string | null;
  config: QualisConfig;
}
