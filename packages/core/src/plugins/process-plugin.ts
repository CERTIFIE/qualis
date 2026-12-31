import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import path from "node:path";
import { createInterface } from "node:readline";
import type { FileAnalysis, PluginManifest, ProcessPluginReference, RulePackAnalysis } from "@qualis/schema";
import {
  METHODS,
  PLUGIN_API_VERSION,
  type AnalyzeFileRequest,
  type EnabledRule,
  type JsonRpcMessage,
  type Logger,
  type LogLevel,
  type PluginFile,
} from "@qualis/plugin-api";
import { CoreVersion } from "../core-version.js";
import { PluginChecks } from "./plugin-checks.js";
import { PluginError } from "./plugin-error.js";
import type { PluginHandle } from "./plugin-handle.js";

/** A request waiting for its answer. */
type Pending = {
  resolve(value: unknown): void;
  reject(error: Error): void;
  timer: NodeJS.Timeout;
};

/** A plugin running as a separate process, speaking JSON-RPC 2.0 over stdio (NDJSON). */
export class ProcessPlugin implements PluginHandle {
  private static readonly TIMEOUTS = { initialize: 30_000, prepare: 1_800_000, analyzeFile: 120_000, shutdown: 10_000 };

  readonly transport = "process" as const;
  private child: ChildProcessWithoutNullStreams | undefined;
  private nextId = 1;
  private readonly pending = new Map<number, Pending>();
  private stderr = "";
  private exited: Error | undefined;
  private _manifest: PluginManifest | undefined;

  constructor(
    private readonly reference: ProcessPluginReference,
    private readonly baseDir: string,
    private readonly log: Logger,
  ) {}

  get manifest(): PluginManifest {
    if (!this._manifest) {
      throw new PluginError("Plugin process not initialized");
    }

    return this._manifest;
  }

  private get label(): string {
    return [this.reference.command, ...(this.reference.args ?? [])].join(" ");
  }

  async start(): Promise<void> {
    const cwd = this.reference.cwd ? path.resolve(this.baseDir, this.reference.cwd) : this.baseDir;
    const child = spawn(this.reference.command, this.reference.args ?? [], {
      cwd,
      env: { ...process.env, ...this.reference.env },
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });

    this.child = child;
    child.stderr.setEncoding("utf8");

    child.stderr.on("data", (chunk: string) => {
      this.stderr = (this.stderr + chunk).slice(-8192);
    });

    child.on("error", (error) => this.fail(new PluginError(`Cannot start plugin "${this.label}": ${error.message}`)));

    child.on("exit", (code, signal) => {
      const tail = this.stderr.trim() ? `\n${this.stderr.trim()}` : "";

      this.fail(
        new PluginError(`Plugin "${this.label}" exited (code ${code ?? "null"}, signal ${signal ?? "none"})${tail}`),
      );
    });

    child.stdin.on("error", () => undefined); // reported through "exit"
    const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });

    lines.on("line", (line) => this.onLine(line));

    const manifest = await this.request(
      METHODS.initialize,
      {
        apiVersion: PLUGIN_API_VERSION,
        host: { name: "qualis", version: CoreVersion.VALUE },
      },
      ProcessPlugin.TIMEOUTS.initialize,
    );

    this._manifest = PluginChecks.manifest(manifest, `"${this.label}"`);
  }

  private fail(error: Error): void {
    if (this.exited) {
      return;
    }

    this.exited = error;

    for (const [id, pending] of this.pending) {
      clearTimeout(pending.timer);
      pending.reject(error);
      this.pending.delete(id);
    }
  }

  private onLine(line: string): void {
    if (line.trim() === "") {
      return;
    }

    let parsed: unknown;

    try {
      parsed = JSON.parse(line);
    } catch {
      this.log.log("warning", `Plugin "${this.label}" wrote a non-JSON line to stdout: ${line.slice(0, 200)}`);

      return;
    }

    // JSON that is not an object (null, a number, a list) is no message: ignored, never a crash of the host.
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      this.log.log("warning", `Plugin "${this.label}" wrote JSON that is not a message: ${line.slice(0, 200)}`);

      return;
    }

    const message = parsed as JsonRpcMessage;

    if ("method" in message) {
      if (message.method === METHODS.log) {
        const params = message.params as { level?: LogLevel; message?: string } | undefined;

        this.log.log(params?.level ?? "info", `[${this._manifest?.id ?? this.label}] ${params?.message ?? ""}`);
      }

      return;
    }

    const response = message;
    const id = typeof response.id === "number" ? response.id : undefined;
    const pending = id === undefined ? undefined : this.pending.get(id);

    if (id === undefined || !pending) {
      return;
    }

    clearTimeout(pending.timer);
    this.pending.delete(id);

    if (response.error) {
      pending.reject(new PluginError(`Plugin "${this._manifest?.id ?? this.label}": ${response.error.message}`));
    } else {
      pending.resolve(response.result ?? null);
    }
  }

  private request(method: string, params: unknown, timeoutMs: number): Promise<unknown> {
    if (this.exited) {
      return Promise.reject(this.exited);
    }

    const id = this.nextId++;

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new PluginError(`Plugin "${this.label}" did not answer "${method}" within ${timeoutMs / 1000}s`));
      }, timeoutMs);

      if (!this.child) {
        clearTimeout(timer);
        reject(new PluginError(`Plugin "${this.label}" is not started`));

        return;
      }

      this.pending.set(id, { resolve, reject, timer });
      this.child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
    });
  }

  async prepare(baseDir: string, files: PluginFile[], rules: EnabledRule[]): Promise<void> {
    await this.request(
      METHODS.prepare,
      { baseDir, files, options: this.reference.options ?? {}, rules },
      ProcessPlugin.TIMEOUTS.prepare,
    );
  }

  async analyzeFile(request: AnalyzeFileRequest): Promise<FileAnalysis | RulePackAnalysis> {
    const result = await this.request(METHODS.analyzeFile, request, ProcessPlugin.TIMEOUTS.analyzeFile);

    return PluginChecks.fileAnalysis(result, this.manifest.id, request.file.path, PluginChecks.kindOf(this.manifest));
  }

  async dispose(): Promise<void> {
    if (!this.child || this.exited) {
      return;
    }

    try {
      await this.request(METHODS.shutdown, {}, ProcessPlugin.TIMEOUTS.shutdown);
      this.child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: METHODS.exit }) + "\n");
      this.child.stdin.end();
    } catch {
      // fall through to kill
    }

    const child = this.child;

    await new Promise<void>((resolve) => {
      if (child.exitCode !== null || child.signalCode !== null) {
        return resolve();
      }

      const timer = setTimeout(() => {
        child.kill();
        resolve();
      }, 2000);

      child.once("exit", () => {
        clearTimeout(timer);
        resolve();
      });
    });
  }
}
