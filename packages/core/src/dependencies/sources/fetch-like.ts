/** The answer of a request, as much of the Fetch API's Response as the sources read. */
export type FetchResponse = {
  ok: boolean;
  status: number;
  headers: { get(name: string): string | null };
  json(): Promise<unknown>;
  text(): Promise<string>;
};

/** The options of a request, as much of the Fetch API's RequestInit as the sources set. */
export type FetchInit = { method?: string; headers?: Record<string, string>; body?: string; signal?: AbortSignal };

/** The Fetch API, or a stand-in of a test. */
export interface FetchLike {
  (url: string, init?: FetchInit): Promise<FetchResponse>;
}
