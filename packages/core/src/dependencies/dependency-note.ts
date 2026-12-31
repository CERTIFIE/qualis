/** Something the person must know about the dependency check. */
export interface DependencyNote {
  level: "error" | "warning" | "info";
  message: string;
  path?: string;
}
