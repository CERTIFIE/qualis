// HTTP helpers of the vulnerability sources: requests with retries, errors and a concurrency pool.
import { SourceError } from "./source-common.js";
import type { FetchLike } from "./source-common.js";

export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export interface HttpContext {
  fetch: FetchLike;
  /** Time (ms since epoch) after which the source gives up. */
  deadline: number;
}

function networkHint(error: Error): string {
  const proxy = process.env["HTTPS_PROXY"] ?? process.env["https_proxy"];
  const cause = (error as Error & { cause?: { message?: string; code?: string } }).cause;
  const detail = cause?.code ?? cause?.message;
  const hint = proxy && !process.env["NODE_USE_ENV_PROXY"] ? " (HTTPS_PROXY is set: Node.js uses it only with NODE_USE_ENV_PROXY=1)" : "";

  return `${error.message}${detail ? ` (${detail})` : ""}${hint}`;
}

/** One HTTP request, retried on 429 and 5xx within the deadline. */
export async function request(ctx: HttpContext, url: string, init: Parameters<FetchLike>[1] = {}): Promise<Awaited<ReturnType<FetchLike>>> {
  for (let attempt = 0; ; attempt++) {
    const left = ctx.deadline - Date.now();

    if (left <= 0) {
      throw new SourceError("time limit reached");
    }

    let response;

    try {
      response = await ctx.fetch(url, { ...init, signal: AbortSignal.timeout(Math.min(left, 30_000)) });
    } catch (error) {
      if (attempt < 2 && ctx.deadline - Date.now() > 2000) {
        await sleep(1000 * (attempt + 1));
        continue;
      }

      throw new SourceError(`not reachable: ${networkHint(error as Error)}`);
    }

    if (response.ok) {
      return response;
    }

    const retryAfter = Number(response.headers.get("retry-after"));
    const wait = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 2000 * (attempt + 1);

    if ((response.status === 429 || response.status >= 500) && attempt < 3 && Date.now() + wait < ctx.deadline) {
      await sleep(wait);
      continue;
    }

    return response;
  }
}

export async function failure(response: Awaited<ReturnType<FetchLike>>, what: string): Promise<SourceError> {
  let body = "";

  try {
    body = (await response.text()).slice(0, 200).replace(/\s+/g, " ");
  } catch {
    // no body
  }

  return new SourceError(`${what} answered HTTP ${response.status}${body ? `: ${body}` : ""}`);
}

/** Runs `work` over the items with at most `limit` in flight. */
export async function pool<T>(items: T[], limit: number, work: (item: T) => Promise<void>): Promise<void> {
  let next = 0;

  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        await work(items[next++]!);
      }
    }),
  );
}
