import path from "node:path";
import { ConfigDefaults, LinterDetector, PluginFiles, PluginLoader, type ResolvedConfig } from "@qualis/core";
import type { Prompt } from "./terminal/prompt.js";
import { Style } from "./terminal/style.js";
import { TerminalPrompt } from "./terminal/terminal-prompt.js";
import type { TrustMemory } from "./trust-memory.js";
import { TrustQuestion } from "./trust-question.js";
import type { TrustPlugin } from "./trust-plugin.js";
import type { TrustRequest } from "./trust-request.js";

/**
 * Whether the code of the analysed project may run. Analysing a repository must not run it: the tests.run commands of
 * its configuration, the plugins it names by path or command and the plugin packages installed in it run only when
 * the person running qualis says the project is trusted: --trust, QUALIS_TRUST=1, or "y" at the question on a
 * terminal. The executable configurations of its linters (eslint.config.js, oxlint.config.ts) are part of the same
 * question.
 */
export class Trust {
  /** The project code a configuration asks to run; null when it asks for none. */
  static request(
    project: string,
    config: ResolvedConfig,
    options: { resolveFrom: string[]; commandsOverridden: boolean; readsLinters?: boolean },
  ): TrustRequest | null {
    const commands = options.commandsOverridden ? [] : config.testCommands;
    const plugins = config.plugins
      .filter((reference) =>
        PluginLoader.needsTrust(reference, { baseDir: config.baseDir, resolveFrom: options.resolveFrom }),
      )
      .map((reference) => Trust.describePlugin(reference));
    const builds = ConfigDefaults.projectBuilds(config);
    const linters = options.readsLinters === false ? [] : Trust.executableLinters(config.baseDir);

    if ([commands, plugins, builds, linters].every((list) => list.length === 0)) {
      return null;
    }

    const pluginCode = Trust.pluginCode(config, options.resolveFrom);

    return {
      project,
      commands,
      plugins,
      ...(pluginCode.length > 0 && { pluginCode }),
      ...(builds.length > 0 && { builds }),
      ...(linters.length > 0 && { linters }),
    };
  }

  /**
   * Decides whether the analysed project is trusted: --trust or QUALIS_TRUST, otherwise the answer remembered for the
   * folder while what would run is unchanged, otherwise the question on a terminal, whose answer is remembered. Not
   * trusted when nobody can answer (CI, pipes, an input that ends before the answer); then nothing is remembered.
   */
  static async decide(
    requests: TrustRequest[],
    options: {
      flag: boolean;
      interactive: boolean;
      prompt?: () => Prompt;
      memory?: TrustMemory;
      notice?: (text: string) => void;
    },
  ): Promise<boolean> {
    if (options.flag || Trust.fromEnv()) {
      return true;
    }

    if (requests.length === 0) {
      return false;
    }

    const { memory } = options;
    const write = options.notice ?? ((text: string) => void process.stderr.write(text));
    const notice = (text: string) => write(Style.dim(`${text}\n`));
    const remembered = memory?.store.find(memory.folder, requests) ?? null;

    if (remembered !== null) {
      const answer = remembered ? "Trusted" : "Not trusted";

      notice(`${answer}: remembered answer (qualis trust revoke forgets it).`);

      return remembered;
    }

    if (!options.interactive) {
      return false;
    }

    const open = options.prompt ?? (() => new TerminalPrompt());
    // What the person is asked about: not what is there when the answer comes.
    const asked = memory?.store.fingerprint(memory.folder, requests) ?? null;
    const answer = await TrustQuestion.ask(requests, open, asked !== null);

    if (answer === null) {
      notice("Not trusted: the input ended before an answer.");

      return false;
    }

    if (memory && asked !== null) {
      if (memory.store.fingerprint(memory.folder, requests) !== asked) {
        notice("Not trusted: what would run changed while the question was open.");

        return false;
      }

      memory.store.save(memory.folder, asked, answer);
    }

    return answer;
  }

  /** QUALIS_TRUST set to 1, true or yes. */
  private static fromEnv(): boolean {
    return /^(1|true|yes)$/i.test(process.env["QUALIS_TRUST"]?.trim() ?? "");
  }

  /** The code of the plugins the project provides, also where it does not need trust to load Qualis's own instead. */
  private static pluginCode(config: ResolvedConfig, resolveFrom: string[]): TrustPlugin[] {
    return config.plugins.flatMap((reference) => {
      const files = PluginFiles.of(reference, { baseDir: config.baseDir, resolveFrom });

      return files === null ? [] : { reference, files: files.map((file) => path.relative(config.baseDir, file)) };
    });
  }

  private static executableLinters(baseDir: string): string[] {
    return LinterDetector.detect(baseDir)
      .filter((c) => c.executable)
      .map((c) => c.file);
  }

  /** How the trust question shows a plugin the project names: its path, its package or its command. */
  private static describePlugin(reference: ResolvedConfig["plugins"][number]): string {
    if (typeof reference === "string") {
      return `${reference} (installed in the project)`;
    }

    if (!("module" in reference)) {
      const env = Object.entries(reference.env ?? {}).map(([name, value]) => `${name}=${JSON.stringify(value)}`);
      const command = [reference.command, ...(reference.args ?? [])].map((a) => JSON.stringify(a));
      const where = reference.cwd === undefined ? [] : [`(in ${JSON.stringify(reference.cwd)})`];

      return [...env, ...command, ...where].join(" ");
    }

    const local = reference.module.startsWith(".") || reference.module.startsWith("/");

    return local ? reference.module : `${reference.module} (installed in the project)`;
  }
}
