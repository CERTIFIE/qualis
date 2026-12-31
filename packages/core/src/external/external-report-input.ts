/** A report to import, optionally restricted to the files of one build project. */
export interface ExternalReportInput {
  /** Absolute path of the report. */
  file: string;
  /** Keeps only the issues of files this returns true for (project-relative paths). */
  accept?: (path: string) => boolean;
  /** Keeps only the runs of the C# and Visual Basic compilers (build error logs). */
  compilerOnly?: boolean;
}
