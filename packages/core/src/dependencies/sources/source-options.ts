import type { AdvisoryCache } from "./advisory-cache.js";
import type { Clock } from "./clock.js";
import type { FetchLike } from "./fetch-like.js";

/** What every source is queried with. */
export interface SourceOptions {
  fetch: FetchLike;
  clock: Clock;
  cache: AdvisoryCache;
  offline: boolean;
  timeoutMs: number;
}
