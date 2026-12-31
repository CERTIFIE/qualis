import { createInterface } from "node:readline";
import type { AnalyzeFileRequest, EnabledRule, LogLevel, PluginFile, QualisPlugin } from "./plugin.js";
import { manifestOf, PLUGIN_API_VERSION } from "./plugin.js";
import { ERROR_CODES, METHODS, type JsonRpcError, type JsonRpcRequest, type JsonRpcResponse } from "./protocol.js";

interface PrepareParams {
  baseDir: string;
  files: PluginFile[];
  options: Record<string, unknown>;
  rules?: EnabledRule[];
}

type Send = (message: object) => void;

/** An error answered with its own JSON-RPC code. */
function protocolError(code: number, message: string): Error {
  return Object.assign(new Error(message), { code });
}

function initialize(plugin: QualisPlugin, params: { apiVersion?: number } | undefined): unknown {
  if (params?.apiVersion !== PLUGIN_API_VERSION) {
    throw protocolError(ERROR_CODES.invalidParams, `Unsupported plugin API version ${String(params?.apiVersion)}`);
  }

  return manifestOf(plugin);
}

async function prepare(plugin: QualisPlugin, params: PrepareParams, send: Send): Promise<null> {
  const log = (level: LogLevel, message: string) =>
    send({ jsonrpc: "2.0", method: METHODS.log, params: { level, message } });

  await plugin.prepare?.({ ...params, rules: params.rules ?? [], log: { log } });

  return null;
}

/** The result of a request; throws what is answered as an error. */
async function handle(plugin: QualisPlugin, request: JsonRpcRequest, send: Send): Promise<unknown> {
  switch (request.method) {
    case METHODS.initialize:
      return initialize(plugin, request.params as { apiVersion?: number } | undefined);
    case METHODS.prepare:
      return await prepare(plugin, request.params as PrepareParams, send);
    case METHODS.analyzeFile:
      return await plugin.analyzeFile(request.params as AnalyzeFileRequest);
    case METHODS.shutdown:
      await plugin.dispose?.();

      return null;
    default:
      throw protocolError(ERROR_CODES.methodNotFound, `Unknown method ${request.method}`);
  }
}

/** The answer to anything a plugin throws, `null` and `undefined` included. */
function errorOf(error: unknown): JsonRpcError {
  const code = (error as { code?: unknown } | null | undefined)?.code;

  return {
    code: typeof code === "number" ? code : ERROR_CODES.internalError,
    message: error instanceof Error ? error.message : String(error),
  };
}

async function respond(plugin: QualisPlugin, request: JsonRpcRequest, send: Send): Promise<void> {
  const response: JsonRpcResponse = { jsonrpc: "2.0", id: request.id };

  try {
    response.result = await handle(plugin, request, send);
  } catch (error) {
    response.error = errorOf(error);
  }

  send(response);
}

/** The message of a line; one that cannot be served is answered here, and the next ones are still served. */
function readMessage(line: string, send: Send): JsonRpcRequest | undefined {
  let parsed: unknown;

  try {
    parsed = JSON.parse(line);
  } catch {
    send({ jsonrpc: "2.0", id: null, error: { code: ERROR_CODES.parseError, message: "Invalid JSON" } });

    return undefined;
  }

  // JSON that is not an object (null, a number, a list) is an invalid request.
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    send({ jsonrpc: "2.0", id: null, error: { code: ERROR_CODES.invalidRequest, message: "Invalid request" } });

    return undefined;
  }

  return parsed as JsonRpcRequest;
}

/** Serves one line; `exit` is called for the notification that ends the conversation. */
async function serveLine(plugin: QualisPlugin, line: string, send: Send, exit: () => void): Promise<void> {
  const message = readMessage(line, send);

  if (message === undefined) {
    return;
  }

  if (message.method === METHODS.exit) {
    exit();

    return;
  }

  // Without an id it is a notification, and this one is unknown.
  if (message.id !== undefined) {
    await respond(plugin, message, send);
  }
}

/**
 * Serves a JavaScript plugin over the stdio protocol. Useful to run a plugin
 * out of process, and as a reference implementation of the plugin side of the
 * protocol for authors using other languages.
 */
export function runStdioPlugin(
  plugin: QualisPlugin,
  input: NodeJS.ReadableStream = process.stdin,
  output: NodeJS.WritableStream = process.stdout,
): Promise<void> {
  const send = (message: object) => {
    output.write(JSON.stringify(message) + "\n");
  };

  return new Promise((resolve) => {
    const lines = createInterface({ input, crlfDelay: Infinity });
    // Requests are processed one at a time, in order.
    let queue = Promise.resolve();

    lines.on("line", (line) => {
      if (line.trim() !== "") {
        queue = queue.then(() => serveLine(plugin, line, send, () => lines.close()));
      }
    });

    lines.on("close", () => {
      void queue.then(() => resolve());
    });
  });
}
