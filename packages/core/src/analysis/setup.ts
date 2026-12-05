import path from "node:path";
import type { NewCodeStatus, PluginInfo, VcsInfo } from "@qualis/schema";
import { runShellCommand } from "../commands.js";
import { changedLines, detectNewCode, vcsInfo, type NewCodeBaseline } from "../git.js";
import { toPosix } from "../paths.js";
import { kindOf, loadPlugin, shadowedInProject, type PluginHandle } from "../plugins/host.js";
import { olderThan, seconds, type RunContext } from "./context.js";

/** Warns about reports that the `tests.run` commands did not rewrite. */
export type FreshnessCheck = (files: string[], kind: string) => Promise<void>;

export interface CommandRun {
  checkFreshness: FreshnessCheck;
  /** Commands of the configuration not run because the project is not trusted. */
  skipped: string[];
  /** Commands that could not run or exited with an error. */
  failed: string[];
}

/**
 * Runs the `tests.run` commands, first, so that the analysis reads the reports (and build logs) they write. The
 * commands of an untrusted project's configuration are not run: reading a repository must not execute it.
 */
export async function runTestCommands(ctx: RunContext, configCommands: string[]): Promise<CommandRun> {
  const { config, overrides: o, options, diag, baseDir } = ctx;
  const skipped = !o.testCommands && !options.trustProject ? configCommands : [];
  const failed: string[] = [];

  if (!o.testCommands && !options.trustProject && configCommands.length > 0) {
    config.testCommands = [];
    diag(
      "warning",
      "security",
      `tests.run not run, because the project is not trusted: ${configCommands.map((c) => `"${c}"`).join(", ")}. ` +
        "Pass --trust (or QUALIS_TRUST=1) to run the commands of the configuration, or --run-tests <command>.",
    );
  }

  const commandsStarted = Date.now();

  for (const [i, command] of config.testCommands.entries()) {
    ctx.progress({ type: "command", command, index: i + 1, total: config.testCommands.length });
    const result = await runShellCommand(command, { cwd: baseDir, ...(options.onCommandOutput && { onOutput: options.onCommandOutput }) });

    if (result.error !== undefined || result.exitCode !== 0) {
      failed.push(command);
    }

    if (result.error !== undefined) {
      diag("error", "tests.run", `Cannot run "${command}": ${result.error}`);
    } else if (result.exitCode !== 0) {
      const how = result.signal ? `was ended by ${result.signal}` : `exited with code ${result.exitCode}`;
      const last = result.tail.slice(-10);

      diag(
        "warning",
        "tests.run",
        `"${command}" ${how} after ${seconds(result.durationMs)}; the analysis goes on with the reports it wrote` +
          (last.length > 0 ? `. Last output:\n${last.join("\n")}` : ""),
      );
    } else {
      diag("info", "tests.run", `"${command}" succeeded in ${seconds(result.durationMs)}`);
    }
  }

  const checkFreshness: FreshnessCheck = async (files, kind) => {
    if (config.testCommands.length === 0) {
      return;
    }

    const old = await olderThan(files, commandsStarted);

    if (old.length > 0) {
      const names = old.map((f) => toPosix(path.relative(baseDir, f))).join(", ");

      diag("warning", "core", `${old.length} ${kind} report(s) were not rewritten by tests.run and may be stale: ${names}`);
    }
  };

  return { checkFreshness, skipped, failed };
}

export interface NewCode {
  vcs: VcsInfo | null;
  baseline: NewCodeBaseline | null;
  /** Changed lines per file since the baseline (`all` for a new file); null when new code is unknown. */
  changed: Map<string, number[] | "all"> | null;
  /** Why there is no new code, when there is none. */
  status: NewCodeStatus | null;
}

/** Version control information and the lines changed since the new code reference. */
export async function detectChanges(ctx: RunContext): Promise<NewCode> {
  const { baseDir, config, diag } = ctx;
  const vcs = await vcsInfo(baseDir);

  try {
    const detection = await detectNewCode(baseDir, config.newCodeReference);

    if (detection.status === "detected") {
      return { vcs, baseline: detection.baseline, changed: await changedLines(baseDir, detection.baseline.baseRevision), status: null };
    }

    if (detection.status === "unavailable") {
      diag("warning", "core", `New code cannot be determined: ${detection.message}`);
    } else {
      diag("info", "core", `No new code: ${detection.message}`);
    }

    return { vcs, baseline: null, changed: null, status: { status: detection.status, message: detection.message } };
  } catch (error) {
    if (config.newCodeReference !== "auto") {
      throw error;
    }

    diag("warning", "core", `New code cannot be determined: ${(error as Error).message}`);

    return { vcs, baseline: null, changed: null, status: { status: "unavailable", message: (error as Error).message } };
  }
}

/**
 * Loads the configured plugins into `plugins` (the caller disposes of them, also on failure) and returns their
 * description for the report.
 */
export async function loadPlugins(ctx: RunContext, plugins: PluginHandle[]): Promise<PluginInfo[]> {
  const { config, options, baseDir, diag } = ctx;

  for (const reference of config.plugins) {
    const label = typeof reference === "string" ? reference : "module" in reference ? reference.module : reference.command;

    if (!options.trustProject) {
      const copy = shadowedInProject(reference, { baseDir, resolveFrom: options.resolvePluginsFrom ?? [] });

      if (copy !== null) {
        diag(
          "warning",
          "security",
          `The project contains its own copy of the plugin ${label} (${copy}); it was not loaded, because the project is not trusted: ` +
            "Qualis used the copy it is installed with. A plugin copy in a repository can run any code: check where it comes from.",
          copy,
        );
      }
    }

    const plugin = await loadPlugin(reference, {
      baseDir,
      resolveFrom: options.resolvePluginsFrom ?? [],
      trustProject: options.trustProject ?? false,
      validateModuleResults: options.strictPlugins ?? false,
      log: ctx.pluginLog(label),
    });

    if (plugins.some((p) => p.manifest.id === plugin.manifest.id)) {
      await plugin.dispose();

      throw new Error(`Two plugins share the id "${plugin.manifest.id}"`);
    }

    plugins.push(plugin);
  }

  const infos: PluginInfo[] = plugins.map((p) => ({
    id: p.manifest.id,
    name: p.manifest.name,
    version: p.manifest.version,
    apiVersion: p.manifest.apiVersion,
    transport: p.transport,
    kind: kindOf(p.manifest),
    languages: p.manifest.languages.map((l) => l.id),
  }));

  ctx.progress({ type: "plugins-loaded", plugins: infos });

  return infos;
}
