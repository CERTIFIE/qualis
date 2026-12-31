import type { DependencyOptions } from "./dependency-options.js";
import type { Clock, FetchLike } from "./sources/index.js";

/** What the dependency check of a project is run with. */
export interface CheckDependenciesOptions {
  baseDir: string;
  /** Glob patterns of files to skip (the configuration's `exclude`). */
  exclude: string[];
  options: DependencyOptions;
  fetch?: FetchLike;
  /** The waits and deadlines of the requests (default: the real time); for tests. */
  clock?: Clock;
  env?: Record<string, string | undefined>;
  now?: Date;
}
