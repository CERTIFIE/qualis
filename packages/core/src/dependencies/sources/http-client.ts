import type { Clock } from "./clock.js";
import type { FetchInit, FetchLike, FetchResponse } from "./fetch-like.js";
import { SourceError } from "./source-error.js";

/** The requests of one source: retried on 429 and 5xx, and given up at the source's deadline. */
export class HttpClient {
  /** Time (ms since epoch) after which the source gives up. */
  readonly deadline: number;

  constructor(
    private readonly fetch: FetchLike,
    readonly clock: Clock,
    timeoutMs: number,
  ) {
    this.deadline = clock.now() + timeoutMs;
  }

  /** The error of an answer that is not OK, with the start of its body. */
  static async failure(response: FetchResponse, what: string): Promise<SourceError> {
    let body = "";

    try {
      body = (await response.text()).slice(0, 200).replace(/\s+/g, " ");
    } catch {
      // No body.
    }

    const detail = body ? `: ${body}` : "";

    return new SourceError(`${what} answered HTTP ${response.status}${detail}`);
  }

  /** What a network error says, with a hint when a proxy is set but Node.js does not use it. */
  private static networkHint(error: Error): string {
    const proxy = process.env["HTTPS_PROXY"] ?? process.env["https_proxy"];
    const cause = (error as Error & { cause?: { message?: string; code?: string } }).cause;
    const detail = cause?.code ?? cause?.message;
    const hint =
      proxy && !process.env["NODE_USE_ENV_PROXY"]
        ? " (HTTPS_PROXY is set: Node.js uses it only with NODE_USE_ENV_PROXY=1)"
        : "";

    return detail ? `${error.message} (${detail})${hint}` : `${error.message}${hint}`;
  }

  /** One request, retried on 429 and 5xx within the deadline; an answer that is not OK is returned as it is. */
  async request(url: string, init: FetchInit = {}): Promise<FetchResponse> {
    for (let attempt = 0; ; attempt++) {
      const left = this.deadline - this.clock.now();

      if (left <= 0) {
        throw new SourceError("time limit reached");
      }

      let response: FetchResponse;

      try {
        response = await this.fetch(url, { ...init, signal: AbortSignal.timeout(Math.min(left, 30_000)) });
      } catch (error) {
        if (attempt < 2 && this.deadline - this.clock.now() > 2000) {
          await this.clock.sleep(1000 * (attempt + 1));
          continue;
        }

        throw new SourceError(`not reachable: ${HttpClient.networkHint(error as Error)}`);
      }

      const wait = this.retryWait(response, attempt);

      if (wait === null) {
        return response;
      }

      await this.clock.sleep(wait);
    }
  }

  /** How long to wait before retrying an answer (its `retry-after`, else longer each time); null: no retry. */
  private retryWait(response: FetchResponse, attempt: number): number | null {
    if (response.ok || !(response.status === 429 || response.status >= 500) || attempt >= 3) {
      return null;
    }

    const retryAfter = Number(response.headers.get("retry-after"));
    const wait = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 2000 * (attempt + 1);

    return this.clock.now() + wait < this.deadline ? wait : null;
  }
}
