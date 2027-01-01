import { parseArgs } from "node:util";

export type AnalyzeValues = ReturnType<typeof AnalyzeFlags.parse>["values"];

/** The command line of `qualis analyze`. */
export class AnalyzeFlags {
  static parse(args: string[]) {
    return parseArgs({
      args,
      allowPositionals: true,
      options: {
        as: { type: "string" },
        projects: { type: "string" },
        config: { type: "string", short: "c" },
        output: { type: "string", short: "o" },
        format: { type: "string", short: "f" },
        "new-code": { type: "string" },
        "no-new-code": { type: "boolean" },
        coverage: { type: "string", multiple: true },
        tests: { type: "string", multiple: true },
        "run-tests": { type: "string", multiple: true },
        "no-run-tests": { type: "boolean" },
        trust: { type: "boolean" },
        external: { type: "string", multiple: true },
        "include-sources": { type: "boolean" },
        "no-dependencies": { type: "boolean" },
        offline: { type: "boolean" },
        force: { type: "boolean" },
        history: { type: "string" },
        issues: { type: "boolean" },
        "no-fail": { type: "boolean" },
        strict: { type: "boolean" },
        "no-strict": { type: "boolean" },
        "strict-plugins": { type: "boolean" },
        quiet: { type: "boolean", short: "q" },
        verbose: { type: "boolean", short: "v" },
      },
    });
  }
}
