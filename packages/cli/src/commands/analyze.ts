// qualis analyze
import path from "node:path";
import { parseArgs } from "node:util";
import { analyze, loadConfig, writeReport, type ProgressEvent } from "@qualis/core";
import { bold, dim, issueLines, quietNotices, securityWarnings, summary } from "../format.js";
import { decideTrust, trustRequest, type TrustRequest } from "../trust.js";
import { canAsk, decideLayout, runSolution } from "../solution.js";
import { layoutFlags, CLI_DIR, EXIT, isCI, logger } from "../common.js";

export async function runAnalyze(args: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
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
  const baseDir = path.resolve(positionals[0] ?? ".");
  const verbose = Boolean(values.verbose);
  const quiet = Boolean(values.quiet);
  const progress = (event: ProgressEvent) => {
    if (quiet) {
      return;
    }

    if (event.type === "command") {
      const clear = process.stderr.isTTY ? "\r\x1b[K" : "";

      process.stderr.write(`${clear}${bold(`$ ${event.command}`)}${dim(` (tests.run ${event.index}/${event.total})`)}\n`);

      return;
    }

    if (!process.stderr.isTTY) {
      return;
    }

    if (event.type === "file-analyzed") {
      process.stderr.write(`\r${dim(`Analysing ${event.done}/${event.total}`)}\x1b[K`);
    } else if (event.type === "phase") {
      process.stderr.write(`\r${dim(`Computing ${event.name}…`)}\x1b[K`);
    }
  };
  const overrides: NonNullable<Parameters<typeof analyze>[0]["overrides"]> = {};

  if (values["no-new-code"]) {
    overrides.newCodeReference = null;
  } else if (values["new-code"]) {
    overrides.newCodeReference = values["new-code"];
  }

  if (values.coverage) {
    overrides.coverageReports = values.coverage;
  }

  if (values.tests) {
    overrides.testReports = values.tests;
  }

  if (values["no-run-tests"]) {
    overrides.testCommands = [];
  } else if (values["run-tests"]) {
    overrides.testCommands = values["run-tests"];
  }

  if (values.external) {
    overrides.externalIssueReports = values.external;
  }

  if (values["include-sources"]) {
    overrides.includeSources = true;
  }

  if (values["no-dependencies"] || values.offline) {
    overrides.dependencies = { ...(values["no-dependencies"] && { enabled: false }), ...(values.offline && { offline: true }) };
  }

  if (values.strict && values["no-strict"]) {
    throw new Error("--strict and --no-strict cannot be used together");
  }

  if (values.strict) {
    overrides.onNoData = "fail";
  } else if (values["no-strict"]) {
    overrides.onNoData = "warn";
  } else if (isCI()) {
    // In CI nobody reads the warnings of a passing run: conditions without data fail the gate there, unless the
    // configuration sets qualityGate.onNoData or --no-strict is given.
    overrides.onNoDataDefault = "fail";
  }

  // One folder, several projects: one report for the folder, or one per project (design/cli-parity.md, section 7).
  const layout = await decideLayout(baseDir, { ...(values.config && { configFile: values.config }), ...layoutFlags(values), interactive: canAsk() });

  if (layout.kind === "exit") {
    return layout.code;
  }

  // Trust: the project's own code (tests.run, plugins it provides) runs only when the project is trusted.
  const commandsOverridden = overrides.testCommands !== undefined;
  const requests: TrustRequest[] = [];

  if (!values.trust && canAsk()) {
    const targets =
      layout.kind === "solution"
        ? layout.plan.members.map((m) => ({ project: m.path, config: loadConfig(m.absolutePath, undefined, { parent: layout.parent }) }))
        : [{ project: "", config: loadConfig(baseDir, values.config) }];

    for (const t of targets) {
      const request = trustRequest(t.project, t.config, { resolveFrom: [CLI_DIR], commandsOverridden });

      if (request) {
        requests.push(request);
      }
    }
  }

  const trustProject = await decideTrust(requests, { flag: Boolean(values.trust), interactive: canAsk() });

  if (layout.kind === "solution") {
    return runSolution({
      plan: layout.plan,
      parent: layout.parent,
      analyzeOptions: {
        overrides,
        resolvePluginsFrom: [CLI_DIR],
        trustProject,
        strictPlugins: Boolean(values["strict-plugins"]),
        log: logger(verbose),
        onProgress: progress,
        ...(!quiet && { onCommandOutput: (chunk: string) => void process.stderr.write(chunk) }),
      },
      ...(values.format && { format: values.format }),
      ...(values.output && { output: values.output }),
      ...(values.history && { history: values.history }),
      issues: Boolean(values.issues),
      quiet,
      noFail: Boolean(values["no-fail"]),
    });
  }

  const report = await analyze({
    baseDir,
    ...(values.config && { configFile: values.config }),
    overrides,
    resolvePluginsFrom: [CLI_DIR],
    trustProject,
    strictPlugins: Boolean(values["strict-plugins"]),
    log: logger(verbose),
    onProgress: progress,
    // The test commands' output goes to stderr, so that stdout keeps only the summary.
    ...(!quiet && { onCommandOutput: (chunk: string) => void process.stderr.write(chunk) }),
  });

  if (!quiet && process.stderr.isTTY) {
    process.stderr.write("\r\x1b[K");
  }

  process.stderr.write(securityWarnings(report));

  if (quiet) {
    process.stderr.write(quietNotices(report));
  }

  const config = loadConfig(baseDir, values.config);
  const formats = (values.format?.split(",").map((f) => f.trim()) ?? config.output.formats) as ("json" | "sarif")[];

  for (const f of formats) {
    if (f !== "json" && f !== "sarif") {
      throw new Error(`Unknown format "${String(f)}"`);
    }
  }

  const outputDir = path.resolve(baseDir, values.output ?? config.output.dir);
  const history = values.history === undefined ? config.output.history : Number(values.history);

  if (!Number.isInteger(history) || history < 0) {
    throw new Error("--history must be a non-negative integer");
  }

  // The output folder named by an untrusted project's configuration must stay inside it; --output is the caller's choice.
  const written = await writeReport(report, outputDir, formats, history, { ...(values.output === undefined && !trustProject && { confineTo: baseDir }) });

  if (!quiet) {
    if (values.issues && report.issues.length) {
      process.stdout.write(issueLines(report) + "\n");
    }

    process.stdout.write(summary(report, written.map((w) => path.relative(process.cwd(), w))));
  }

  return report.qualityGate.status === "failed" && !values["no-fail"] ? EXIT.gateFailed : EXIT.ok;
}
