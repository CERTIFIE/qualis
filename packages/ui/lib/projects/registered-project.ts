/** A project the UI shows, as ProjectSources finds it on disk. */
export interface RegisteredProject {
  /** Identity of the project in the URLs: the key its latest report declares, made unique. */
  key: string;
  name: string;
  /** Absolute project folder whose `.qualis/` is read on every visit. */
  folder: string;
}
