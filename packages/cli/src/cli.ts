import { spawn } from "node:child_process";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import {
  analyze,
  CONFIG_FILE_NAMES,
  DEFAULT_QUALITY_GATE,
  detectProjects,
  hasSeveralProjects,
  planLayout,
  loadConfig,
  loadPlugin,
  resolveRules,
  validate,
  writeReport,
  type ProgressEvent,
} from "@qualis/core";
import type { LogLevel } from "@qualis/plugin-api";
import type { QualisConfig, Report } from "@qualis/schema";
import { bold, dim, errorLine, issueLines, quietNotices, red, securityWarnings, summary } from "./format.js";
import { decideTrust, trustRequest, type TrustRequest } from "./trust.js";
import { applyChoice, askLayout, canAsk, decideLayout, describeProjects, findSolution, runSolution, solutionResult, terminalPrompt, validateSolution } from "./solution.js";

/** `--as` and `--projects` as `decideLayout` takes them. */
function layoutFlags(values: { as?: string; projects?: string }): { as?: string; projects?: string[] } {
  const projects = values.projects?.split(",").map((p) => p.trim()).filter(Boolean);

  return { ...(values.as !== undefined && { as: values.as }), ...(projects && { projects }) };
}

const MANIFEST = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as {
  version: string;
  /** Written by the release packing: the published name of the web UI package (@<owner>/qualis-ui). */
  qualis?: { ui?: string };
};

export const VERSION: string = MANIFEST.version;

/** Where the bundled plugins are installed (next to the CLI). */
const CLI_DIR = path.dirname(fileURLToPath(import.meta.url));

/** The configuration schema as published with the documentation (a global install puts nothing in node_modules). */
const CONFIG_SCHEMA_URL = "https://certifie.github.io/qualis/schemas/config.schema.json";

export const EXIT = { ok: 0, gateFailed: 1, error: 2 } as const;

/** Whether qualis runs in a CI pipeline: CI set to anything but false/0 (GitHub Actions, GitLab, Azure, Jenkins…). */
export function isCI(env: NodeJS.ProcessEnv = process.env): boolean {
  const ci = env["CI"]?.trim().toLowerCase();

  if (ci !== undefined && ci !== "" && ci !== "false" && ci !== "0") {
    return true;
  }

  return Boolean(env["TF_BUILD"] || env["JENKINS_URL"] || env["BUILDKITE"] || env["TEAMCITY_VERSION"]);
}

const HELP = `qualis ${VERSION} – static code analysis with an open report format

Usage:
  qualis analyze [dir]       Analyse a project and evaluate the quality gate
  qualis rules [dir]         List the rules of the configured plugins
  qualis init [dir]          Create a qualis.config.json with the defaults
  qualis validate [path]     Validate a report against the published JSON Schema
  qualis result [path]       Print the result of the latest analysis from its report
  qualis ui [dir]            Start the web UI and import dir (needs the qualis-ui package)

Options for analyze:
      --as <layout>          project: one report for the whole folder; solution: one
                             report per project found in it (default: as configured,
                             otherwise asked when the folder contains several projects)
      --projects <globs>     Solution projects, comma-separated (implies --as solution)
  -c, --config <file>        Configuration file (default: qualis.config.json in dir)
  -o, --output <dir>         Output directory (default: .qualis)
  -f, --format <list>        Comma-separated output formats: json, sarif (default: json)
      --new-code <ref>       Git reference new code is compared with (default: auto)
      --no-new-code          Disable new-code detection
      --coverage <glob>      Coverage report (LCOV, Cobertura, OpenCover, JaCoCo, Clover or Go); repeatable
      --tests <glob>         Test report (JUnit XML or TRX); repeatable
      --trust                Trust the analysed project: run the tests.run commands of
                             its configuration and load the plugins it provides
                             (also QUALIS_TRUST=1; on a terminal qualis asks instead)
      --run-tests <command>  Shell command run before the analysis, replaces
                             tests.run of the configuration; repeatable
      --no-run-tests         Do not run the tests.run commands
      --external <glob>      Linter report to import (SARIF or ESLint JSON); repeatable
      --include-sources      Embed file contents in the report (for viewers)
      --no-dependencies      Do not check the dependencies for known vulnerabilities
      --offline              Check the dependencies with the advisory cache only (no network)
      --history <n>          Analyses kept in <output>/history (default: 20, 0 = off)
      --issues               Print every issue
      --no-fail              Exit with 0 even when the quality gate fails
      --strict               Quality gate conditions without data fail the gate
                             (qualityGate.onNoData: "fail"). The default in CI
                             (CI set) when the configuration sets no onNoData
      --no-strict            Conditions without data only warn, also in CI
      --strict-plugins       Validate in-process plugin results against the schema
  -q, --quiet                Print only errors, security warnings, files not
                             analysed and gate conditions without data
  -v, --verbose              Print progress and plugin logs

Options for init:
      --as <layout>, --projects <globs>   Answer the project/solution question

Options for rules:
      --json                 Print rule definitions as JSON
      --trust                Load the plugins the project provides (as for analyze)

Options for validate:
  [path] is a report file or a folder (default: the current folder). In a folder
  qualis looks for report.json, then for <output>/report.json, where <output> is
  output.dir of the folder's configuration (default: .qualis). The root of a
  solution (with <output>/solution.json) validates solution.json and every
  project's report.
  -c, --config <file>        Configuration file (default: qualis.config.json in the folder)

Options for result (finds the report like validate; on a solution root, the
solution summary from every project's latest report):
  -c, --config <file>        Configuration file (default: qualis.config.json in the folder)
      --issues               Print every issue
      --json                 Print the quality gate and measures as JSON
      --no-fail              Exit with 0 even when the quality gate failed

Exit codes: 0 gate passed, 1 gate failed, 2 error.
`;

function logger(verbose: boolean) {
  return {
    log(level: LogLevel, message: string) {
      if (level === "error") {
        process.stderr.write(red(`error: ${message}`) + "\n");
      } else if (verbose) {
        process.stderr.write(dim(`${level}: ${message}`) + "\n");
      }
    },
  };
}

async function runAnalyze(args: string[]): Promise<number> {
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

async function runRules(args: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { json: { type: "boolean" }, config: { type: "string", short: "c" }, trust: { type: "boolean" } },
  });
  const baseDir = path.resolve(positionals[0] ?? ".");
  const config = loadConfig(baseDir, values.config);
  const log = logger(false);
  const request = trustRequest("", config, { resolveFrom: [CLI_DIR], commandsOverridden: true });
  const trustProject = await decideTrust(request ? [request] : [], { flag: Boolean(values.trust), interactive: canAsk() });
  const manifests = [];

  for (const reference of config.plugins) {
    const plugin = await loadPlugin(reference, { baseDir, resolveFrom: [CLI_DIR], trustProject, log });

    manifests.push(plugin.manifest);
    await plugin.dispose();
  }

  const { active } = resolveRules(manifests, config.rules);

  if (values.json) {
    process.stdout.write(JSON.stringify(manifests.flatMap((m) => m.rules.map((r) => ({ ...r, enabled: active.has(r.id) }))), null, 2) + "\n");

    return EXIT.ok;
  }

  for (const m of manifests) {
    process.stdout.write(`\n${bold(m.name)} ${dim(`(${m.id} ${m.version}, ${m.rules.length} rules)`)}\n`);

    for (const r of m.rules) {
      const state = active.has(r.id) ? " " : dim("off");

      process.stdout.write(`  ${state.padEnd(3)} ${r.id.padEnd(42)} ${r.type.padEnd(13)} ${(active.get(r.id)?.severity ?? r.severity).padEnd(8)} ${r.name}\n`);
    }
  }

  process.stdout.write("\n");

  return EXIT.ok;
}

async function runInit(args: string[]): Promise<number> {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { as: { type: "string" }, projects: { type: "string" } } });
  const baseDir = path.resolve(positionals[0] ?? ".");
  const existing = CONFIG_FILE_NAMES.map((n) => path.join(baseDir, n)).find((f) => existsSync(f));

  if (existing) {
    process.stderr.write(`${existing} already exists.\n`);

    return EXIT.error;
  }

  const file = path.join(baseDir, CONFIG_FILE_NAMES[0]);
  let config: QualisConfig = {
    $schema: CONFIG_SCHEMA_URL,
    project: { name: path.basename(baseDir) },
    exclude: [],
    coverage: { reports: ["coverage/lcov.info", "**/coverage.cobertura.xml", "**/coverage.opencover.xml", "**/jacoco.xml", "**/jacocoTestReport.xml", "coverage.out"] },
    tests: { reports: ["**/junit.xml", "**/TestResults/*.trx"] },
    newCode: { reference: "auto" },
    rules: {},
    qualityGate: DEFAULT_QUALITY_GATE,
    output: { dir: ".qualis", formats: ["json", "sarif"] },
  };
  // Several projects in the folder: the same question as analyze, answered here once (design/cli-parity.md, 7.3).
  const flags = layoutFlags(values);

  if (flags.as !== undefined && flags.as !== "project" && flags.as !== "solution") {
    throw new Error(`--as must be "project" or "solution", not "${flags.as}"`);
  }

  if (flags.as === "project" && flags.projects) {
    throw new Error("--projects needs --as solution (or no --as)");
  }

  let note = "";

  if (flags.as === "project") {
    config = applyChoice(config, { as: "project" });
  } else if (flags.as === "solution" || flags.projects) {
    const plan = await planLayout(baseDir, {}, { as: "solution", ...(flags.projects && { projects: flags.projects }) });

    if (plan.kind === "solution") {
      config = applyChoice(config, { as: "solution", name: plan.name, ...(flags.projects && { projects: flags.projects }) });
    }
  } else {
    const detection = await detectProjects(baseDir);

    if (hasSeveralProjects(detection)) {
      if (canAsk()) {
        const prompt = terminalPrompt();

        try {
          config = applyChoice(config, (await askLayout(detection, prompt, { askSave: false })).choice);
        } finally {
          prompt.close();
        }
      } else {
        note =
          `This folder contains several projects:\n${describeProjects(detection)}\n` +
          `Set "layout": "project" or a "solution" section in ${CONFIG_FILE_NAMES[0]}, or run qualis init --as project | --as solution.\n`;
      }
    }
  }

  writeFileSync(file, JSON.stringify(config, null, 2) + "\n");
  process.stdout.write(`Created ${path.relative(process.cwd(), file)}${config.solution ? ` (solution "${config.solution.name}")` : ""}\n`);

  if (note) {
    process.stderr.write(note);
  }

  return EXIT.ok;
}

/**
 * Finds the report `qualis validate` checks: the file itself, or in a folder `report.json`,
 * then `<output.dir>/report.json` (output.dir from the folder's configuration, default `.qualis`).
 */
export function findReport(target: string, configFile?: string): string {
  const resolved = path.resolve(target);

  if (!existsSync(resolved)) {
    throw new Error(`No such file or folder: ${target}`);
  }

  if (!statSync(resolved).isDirectory()) {
    return resolved;
  }

  const own = path.join(resolved, "report.json");
  const candidates = [own];

  if (!existsSync(own)) {
    const outputDir = loadConfig(resolved, configFile).output.dir;

    candidates.push(path.join(path.resolve(resolved, outputDir), "report.json"));

    if (path.resolve(resolved, outputDir) !== path.join(resolved, ".qualis")) {
      candidates.push(path.join(resolved, ".qualis", "report.json"));
    }
  }

  const found = candidates.find((f) => existsSync(f) && statSync(f).isFile());

  if (found) {
    return found;
  }

  const tried = candidates.map((f) => path.relative(process.cwd(), f) || f).join(", ");

  throw new Error(`No report.json found in ${path.relative(process.cwd(), resolved) || "."} (looked for ${tried}). Run "qualis analyze" first or pass the report file.`);
}

function runValidate(args: string[]): number {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { config: { type: "string", short: "c" } } });

  if (positionals.length > 1) {
    throw new Error("Usage: qualis validate [report.json | folder]");
  }

  const solution = findSolution(positionals[0] ?? ".", values.config);

  if (solution) {
    return validateSolution(solution);
  }

  const file = findReport(positionals[0] ?? ".", values.config);
  const shown = path.relative(process.cwd(), file) || file;
  const report = JSON.parse(readFileSync(file, "utf8")) as Report;
  const result = validate("report", report);

  if (result.valid) {
    process.stdout.write(`${shown}: valid Qualis report (schema ${report.schemaVersion})\n`);

    return EXIT.ok;
  }

  process.stderr.write(`${shown}: invalid report\n  ${result.errors.join("\n  ")}\n`);

  return EXIT.error;
}

/** `qualis ui [args]`: runs `qualis-ui start [args]` of the web UI package, installed next to the CLI. */
async function runUi(args: string[]): Promise<number> {
  const name = MANIFEST.qualis?.ui ?? "@qualis/ui";
  let bin: string;

  try {
    const require = createRequire(import.meta.url);
    const manifestFile = require.resolve(`${name}/package.json`);
    const { bin: bins } = JSON.parse(readFileSync(manifestFile, "utf8")) as { bin?: Record<string, string> };

    if (!bins?.["qualis-ui"]) {
      throw new Error("no qualis-ui command");
    }

    bin = path.resolve(path.dirname(manifestFile), bins["qualis-ui"]);
  } catch {
    if (!MANIFEST.qualis?.ui) {
      process.stderr.write("The web UI is not installed next to this build of qualis: in a checkout of the repository, run pnpm ui.\n");

      return EXIT.error;
    }

    process.stderr.write(
      `The web UI is a separate package. Install it next to qualis, then run qualis ui again (or qualis-ui start):\n\n` +
        `  npm install --global ${name}      (or --save-dev in a project)\n\n` +
        `Without installing it: npx ${name} start\n`,
    );

    return EXIT.error;
  }

  const child = spawn(process.execPath, [bin, "start", ...args], { stdio: "inherit" });

  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, () => child.kill(signal));
  }

  return await new Promise<number>((resolve) => child.on("exit", (code) => resolve(code ?? EXIT.ok)));
}

function runResult(args: string[]): number {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      config: { type: "string", short: "c" },
      issues: { type: "boolean" },
      json: { type: "boolean" },
      "no-fail": { type: "boolean" },
    },
  });

  if (positionals.length > 1) {
    throw new Error("Usage: qualis result [report.json | folder]");
  }

  const solution = findSolution(positionals[0] ?? ".", values.config);

  if (solution) {
    return solutionResult(solution, { issues: Boolean(values.issues), json: Boolean(values.json), noFail: Boolean(values["no-fail"]) });
  }

  const file = findReport(positionals[0] ?? ".", values.config);
  const shown = path.relative(process.cwd(), file) || file;
  const report = JSON.parse(readFileSync(file, "utf8")) as Report;

  if (!report || typeof report !== "object" || !report.qualityGate || !report.measures) {
    throw new Error(`${shown} is not a Qualis report (run "qualis validate ${shown}" for details)`);
  }

  const exit = report.qualityGate.status === "failed" && !values["no-fail"] ? EXIT.gateFailed : EXIT.ok;

  if (values.json) {
    const { project, analysis, qualityGate, measures } = report;

    process.stdout.write(JSON.stringify({ report: shown, project, analysis, qualityGate, measures }, null, 2) + "\n");

    return exit;
  }

  if (values.issues && report.issues.length) {
    process.stdout.write(issueLines(report) + "\n");
  }

  const vcs = report.analysis.vcs;
  const where = vcs ? ` · ${[vcs.branch, vcs.revision?.slice(0, 7)].filter(Boolean).join(" ")}${vcs.dirty ? " (uncommitted changes)" : ""}` : "";

  process.stdout.write(`\n${dim(`Analysis of ${new Date(report.analysis.finishedAt).toLocaleString()}${where}`)}\n`);
  process.stdout.write(summary(report, [shown]));

  return exit;
}

/** Entry point; returns the process exit code. */
export async function main(argv: string[]): Promise<number> {
  const [command, ...rest] = argv;

  try {
    switch (command) {
      case "analyze":
        return await runAnalyze(rest);
      case "rules":
        return await runRules(rest);
      case "init":
        return await runInit(rest);
      case "validate":
        return runValidate(rest);
      case "ui":
        return await runUi(rest);
      case "result":
        return runResult(rest);
      case "--version":
      case "-V":
        process.stdout.write(VERSION + "\n");

        return EXIT.ok;
      case undefined:
      case "help":
      case "--help":
      case "-h":
        process.stdout.write(HELP);

        return EXIT.ok;
      default:
        process.stderr.write(`Unknown command "${command}".\n\n${HELP}`);

        return EXIT.error;
    }
  } catch (error) {
    process.stderr.write(errorLine((error as Error).message));

    return EXIT.error;
  }
}
