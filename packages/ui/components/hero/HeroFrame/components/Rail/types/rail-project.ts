/** A project, as far as the rail needs it. */
export interface RailProject {
  key: string;
  name: string;
  /** The issues of the latest analysis; null without one. */
  issues: number | null;
  hasDependencies: boolean;
  hasEnvironment: boolean;
  /** How much compliance evidence it has. */
  evidence: number;
}
