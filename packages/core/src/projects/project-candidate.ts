/** What makes a folder a project. */
export type ProjectMarker = "workspace" | "package.json" | "csproj" | "qualis";

/** A folder that is a project of the analysed folder. */
export interface ProjectCandidate {
  /** Folder relative to the root, forward slashes. */
  path: string;
  /** Package name, .csproj name, or folder name. */
  name: string;
  /** What makes the folder a project, strongest first. */
  markers: ProjectMarker[];
  /** The file that names it (package.json, the .csproj), relative to the root; null for a configuration alone. */
  file: string | null;
  /** A .NET test project: listed but not selected by default (its reports belong to the projects it tests). */
  test: boolean;
}
