import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiRequest } from "../components/header/HeaderSearch/lib/api-request";

afterEach(() => vi.unstubAllGlobals());

describe("ApiRequest", () => {
  it("resolves with a 2xx response", async () => {
    vi.stubGlobal("fetch", () => Promise.resolve(new Response("{}", { status: 200 })));

    expect((await ApiRequest.send("/api/x")).status).toBe(200);
  });

  it("rejects an answer that is not 2xx with its status and message", async () => {
    vi.stubGlobal("fetch", () =>
      Promise.resolve(new Response("project not found", { status: 404, statusText: "Not Found" })),
    );

    await expect(ApiRequest.send("/api/x", { method: "DELETE" })).rejects.toThrow("404 Not Found: project not found");
  });

  it("rejects when the request cannot be sent", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("fetch failed")));

    await expect(ApiRequest.send("/api/x")).rejects.toThrow("fetch failed");
  });
});
