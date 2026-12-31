import { PassThrough } from "node:stream";
import { describe, expect, it } from "vitest";
import { definePlugin, runStdioPlugin, type QualisPlugin } from "../src/index.js";

const plugin = definePlugin({
  apiVersion: 1,
  kind: "rule-pack",
  id: "demo",
  name: "Demo",
  version: "1.0.0",
  languages: [{ id: "demo", name: "Demo", extensions: [".demo"] }],
  rules: [],
  analyzeFile: () => ({ issues: [] }),
});

/** Sends the lines to the plugin and returns the messages it answered. */
async function converse(lines: string[], served: QualisPlugin = plugin): Promise<unknown[]> {
  const input = new PassThrough();
  const output = new PassThrough();
  let written = "";

  output.on("data", (chunk: Buffer) => (written += chunk.toString("utf8")));
  const done = runStdioPlugin(served, input, output);

  input.end(lines.join("\n") + "\n");
  await done;

  return written
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line) as unknown);
}

describe("runStdioPlugin", () => {
  it("answers JSON that is not an object as an invalid request and goes on", async () => {
    const replies = await converse(["null", "42", "[1]", '{"jsonrpc":"2.0","id":1,"method":"shutdown"}']);

    expect(replies).toEqual([
      { jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid request" } },
      { jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid request" } },
      { jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid request" } },
      { jsonrpc: "2.0", id: 1, result: null },
    ]);
  });

  it("answers a line that is not JSON as a parse error", async () => {
    const replies = await converse(["{oops", '{"jsonrpc":"2.0","method":"exit"}']);

    expect(replies).toEqual([{ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Invalid JSON" } }]);
  });

  it("answers an unknown method and a wrong API version with their codes", async () => {
    const replies = await converse([
      '{"jsonrpc":"2.0","id":1,"method":"rename"}',
      '{"jsonrpc":"2.0","id":2,"method":"initialize","params":{"apiVersion":9}}',
    ]);

    expect(replies).toEqual([
      { jsonrpc: "2.0", id: 1, error: { code: -32601, message: "Unknown method rename" } },
      { jsonrpc: "2.0", id: 2, error: { code: -32602, message: "Unsupported plugin API version 9" } },
    ]);
  });

  it("serves a whole analysis: initialize, prepare with its logs, analyzeFile, shutdown, exit", async () => {
    const events: string[] = [];
    const served = definePlugin({
      ...plugin,
      prepare: ({ files, log }) => {
        events.push(`prepare ${files.length}`);
        log.log("info", "ready");
      },
      analyzeFile: ({ content }) => ({ issues: [], diagnostics: [{ level: "info", message: content }] }),
      dispose: () => void events.push("dispose"),
    });
    const input = new PassThrough();
    const output = new PassThrough();
    let written = "";

    output.on("data", (chunk: Buffer) => (written += chunk.toString("utf8")));
    const done = runStdioPlugin(served, input, output);
    const file = { path: "a.demo", absolutePath: "/a.demo", language: "demo" };

    input.end(
      [
        '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"apiVersion":1,"host":{"name":"t","version":"1"}}}',
        JSON.stringify({
          jsonrpc: "2.0",
          id: 2,
          method: "prepare",
          params: { baseDir: "/", files: [file], options: {} },
        }),
        JSON.stringify({ jsonrpc: "2.0", id: 3, method: "analyzeFile", params: { file, content: "hello", rules: [] } }),
        '{"jsonrpc":"2.0","method":"progress","params":{}}',
        '{"jsonrpc":"2.0","id":4,"method":"shutdown","params":{}}',
        '{"jsonrpc":"2.0","method":"exit"}',
      ].join("\n") + "\n",
    );

    await done;

    const replies = written
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line) as Record<string, unknown>);

    expect(replies.map((r) => r["id"] ?? r["method"])).toEqual([1, "log", 2, 3, 4]);
    expect(replies[3]).toMatchObject({ result: { diagnostics: [{ message: "hello" }] } });
    expect(events).toEqual(["prepare 1", "dispose"]);
  });
});

describe("the answers of runStdioPlugin", () => {
  it("answers a plugin that throws null or undefined, and serves the next request", async () => {
    const thrown: unknown[] = [null, undefined];
    const throwing: QualisPlugin = {
      ...plugin,
      analyzeFile: () => {
        throw thrown.shift();
      },
    };
    const analyze = (id: number) => JSON.stringify({ jsonrpc: "2.0", id, method: "analyzeFile", params: {} });

    expect(await converse([analyze(1), analyze(2), '{"jsonrpc":"2.0","id":3,"method":"shutdown"}'], throwing)).toEqual([
      { jsonrpc: "2.0", id: 1, error: { code: -32603, message: "null" } },
      { jsonrpc: "2.0", id: 2, error: { code: -32603, message: "undefined" } },
      { jsonrpc: "2.0", id: 3, result: null },
    ]);
  });

  it("answers what the plugin throws, with its code when it is a number", async () => {
    const thrown: unknown[] = [
      Object.assign(new Error("busy"), { code: -32001 }),
      Object.assign(new Error("no file"), { code: "ENOENT" }),
      "a text",
    ];

    const failing = definePlugin({
      ...plugin,
      analyzeFile: () => {
        throw thrown.shift();
      },
    });

    const request = (id: number) => JSON.stringify({ jsonrpc: "2.0", id, method: "analyzeFile", params: {} });

    expect(await converse([request(1), request(2), request(3)], failing)).toEqual([
      { jsonrpc: "2.0", id: 1, error: { code: -32001, message: "busy" } },
      { jsonrpc: "2.0", id: 2, error: { code: -32603, message: "no file" } },
      { jsonrpc: "2.0", id: 3, error: { code: -32603, message: "a text" } },
    ]);
  });

  it("answers initialize with the manifest, and refuses it without a version", async () => {
    const replies = await converse([
      '{"jsonrpc":"2.0","id":"a","method":"initialize"}',
      '{"jsonrpc":"2.0","id":"b","method":"initialize","params":{"apiVersion":1}}',
    ]);

    expect(replies[0]).toEqual({
      jsonrpc: "2.0",
      id: "a",
      error: { code: -32602, message: "Unsupported plugin API version undefined" },
    });

    expect(replies[1]).toMatchObject({ id: "b", result: { id: "demo", rules: [] } });
  });

  it("answers null to prepare and shutdown when the plugin has neither", async () => {
    const replies = await converse([
      '{"jsonrpc":"2.0","id":1,"method":"prepare","params":{"baseDir":"/","files":[],"options":{}}}',
      '{"jsonrpc":"2.0","id":2,"method":"shutdown"}',
    ]);

    expect(replies).toEqual([
      { jsonrpc: "2.0", id: 1, result: null },
      { jsonrpc: "2.0", id: 2, result: null },
    ]);
  });

  it("gives the plugin the enabled rules, none when the host names none", async () => {
    const seen: unknown[] = [];
    const served = definePlugin({ ...plugin, prepare: ({ rules }) => void seen.push(rules) });
    const rules = [{ id: "demo:a", options: {} }];
    const prepare = (params: object) => JSON.stringify({ jsonrpc: "2.0", id: 1, method: "prepare", params });

    await converse([prepare({ rules }), prepare({})], served);
    expect(seen).toEqual([rules, []]);
  });

  it("answers in the order of the requests, and skips empty lines", async () => {
    const slowFirst = definePlugin({
      ...plugin,
      analyzeFile: async ({ content }) => {
        await new Promise((resolve) => setTimeout(resolve, content === "slow" ? 20 : 0));

        return { issues: [], diagnostics: [{ level: "info", message: content }] };
      },
    });

    const request = (id: number, content: string) =>
      JSON.stringify({ jsonrpc: "2.0", id, method: "analyzeFile", params: { content } });

    const replies = await converse(["", request(1, "slow"), "  \r", request(2, "fast")], slowFirst);

    expect(replies).toMatchObject([
      { id: 1, result: { diagnostics: [{ message: "slow" }] } },
      { id: 2, result: { diagnostics: [{ message: "fast" }] } },
    ]);
  });
});
