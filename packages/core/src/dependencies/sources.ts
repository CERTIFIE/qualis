// Vulnerability sources (OSV.dev, GitHub Advisory Database, NVD). Each source lives in its own module;
// this module re-exports them with the shared types, the cache and the HTTP helpers.

export { fromOsv, queryOsv } from "./osv.js";
export { fromGithub, nextPage, queryGithub } from "./github.js";
export { fromNvd, queryNvd } from "./nvd.js";
export { SOURCE_NAMES, SourceError, AdvisoryCache, packageKey } from "./source-common.js";
export type { SourceId, AdvisorySeverity, Advisory, NvdRecord, FetchLike, SourceResult, SourceOptions } from "./source-common.js";
export type { HttpContext } from "./http.js";
