import type { TrustStore } from "./trust-store.js";

/** Where the answer to the trust question is remembered, and the folder it is for. */
export interface TrustMemory {
  folder: string;
  store: TrustStore;
}
