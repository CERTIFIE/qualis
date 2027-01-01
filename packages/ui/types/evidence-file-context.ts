/** What Next.js gives to the address of a file of a compliance evidence. */
export interface EvidenceFileContext {
  params: Promise<{ project: string; id: string; file: string }>;
}
