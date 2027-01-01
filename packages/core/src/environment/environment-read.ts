/** A place of a file that reads the environment, or that describes it for whoever deploys. */
export interface EnvironmentRead {
  /** The variable; null when the code does not write its name. */
  name: string | null;
  line: number;
  /** `template` for the files that list the variables to set, which say nothing on how the code reads them. */
  kind: "code" | "template";
  /** True when the code says what to use when the variable is not set. */
  hasDefault: boolean;
}
