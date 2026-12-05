// Types of the project store: analyses, projects, solutions and the results of its operations.
import type { Ratings } from "@qualis/schema";
import type { QualisFolder } from "../browse";
import type { RegisteredSolution } from "../registry";
import type { ServerMessage } from "../../i18n/server-message";

export type Origin = "folder" | "upload";

export interface AnalysisSummary {
  id: string;
  /** Absolute path of the report file. */
  file: string;
  fileName: string;
  origin: Origin;
  finishedAt: string;
  branch: string | null;
  revision: string | null;
  gate: "passed" | "failed";
  ratings: Ratings;
  coverage: number | null;
  linesToCover: number | null;
  duplication: number;
  lines: number;
  ncloc: number;
  debtRatio: number;
  files: number;
  issues: number;
  debtMinutes: number;
  hasSources: boolean;
  hasNewCode: boolean;
  projectKey: string;
  projectName: string;
}

export interface StoreDiagnostic {
  file: string;
  message: ServerMessage;
}

export type FolderState = "ok" | "missing" | "no-qualis";

export interface ProjectView {
  key: string;
  name: string;
  /** The solution the project belongs to, if any. */
  solution: { id: string; name: string } | null;
  folder: string | null;
  folderState: FolderState | null;
  createdAt: string;
  /** Newest first. */
  analyses: AnalysisSummary[];
  folderAnalyses: number;
  /** Analyses whose shown copy is an upload. */
  uploads: number;
  /** Uploaded files Qualis stores for the project (removed with the project), duplicates included. */
  uploadFiles: number;
  diagnostics: StoreDiagnostic[];
}

export interface SolutionView extends RegisteredSolution {
  /** Latest analysis among its projects. */
  latest: string | null;
}

export interface Snapshot {
  dataDir: string;
  projects: ProjectView[];
  solutions: SolutionView[];
  scannedAt: number;
}

export type UploadPreview =
  | { status: "invalid"; errors: ServerMessage[] }
  | { status: "duplicate"; key: string; name: string; finishedAt: string; branch: string | null; gate: "passed" | "failed" }
  | { status: "adds"; key: string; name: string; analyses: number; finishedAt: string; branch: string | null; gate: "passed" | "failed" }
  | { status: "creates"; key: string; name: string; finishedAt: string; branch: string | null; gate: "passed" | "failed" };

export type ImportResult =
  | { status: "imported" | "linked" | "already"; key: string; name: string }
  | { status: "no-qualis" }
  | { status: "conflict"; key: string; folder: string };

export type SolutionImportResult =
  | { status: "imported" | "updated"; id: string; name: string; projects: number; skipped: Array<{ path: string; reason: ServerMessage }> }
  | { status: "none" | "root" };

export interface FolderStatus {
  qualis: QualisFolder | null;
  latest?: { key: string; name: string; finishedAt: string };
  imported?: { key: string; name: string };
  linkTo?: { key: string; name: string; uploads: number };
  conflict?: { key: string; folder: string };
  /** The folder's latest analysis is a solution analysis (`qualis analyze` with several projects). */
  solutionAnalysis?: { name: string; members: string[] };
}
