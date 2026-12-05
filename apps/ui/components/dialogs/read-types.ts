import type { FolderStatus } from "@/lib/store";

// ------------------------------------------------------------------------------------------- Import project

export interface BrowseEntry {
  name: string;
  path: string;
  qualis: { analyses: number; hasReport: boolean; historyFiles: number } | null;
  hasChildren: boolean;
  /** Key of the project already reading this folder. */
  imported: string | null;
  /** Name of the solution imported from this folder. */
  solution: string | null;
  /** Project folders below it (for folders without their own .qualis). */
  inner: number;
}

interface Discovered {
  path: string;
  /** Relative to the browsed folder; "" for the folder itself. */
  rel: string;
  analyses: number;
  name: string | null;
  imported: { key: string; name: string } | null;
  solution: { id: string; name: string } | null;
}

export type BrowseResponse =
  | {
    root: string;
    path: string;
    parent: string | null;
    crumbs: Array<{ name: string; path: string }>;
    entries: BrowseEntry[];
    status: FolderStatus;
    solution: { id: string; name: string; projects: string[] } | null;
    discovered: Discovered[];
    error?: undefined;
  }
  | { root: string; error: "outside" | "not-found" | "not-a-folder" | "root-missing" };

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
