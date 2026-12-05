import { pluginNeedsTrust, projectBuilds, type ResolvedConfig } from "@qualis/core";
import { bold, dim, safeText, yellow } from "./format.js";
import { terminalPrompt, type Prompt } from "./solution.js";

// Analysing a repository must not run it. The code of the analysed project (the tests.run commands of its
// configuration, the plugins it names by path or command, the plugin packages installed in it) runs only when the
// person running qualis says the project is trusted: --trust, QUALIS_TRUST=1, or "y" at the question on a terminal.

/** What the analysed project's configuration asks to run. */
export interface TrustRequest {
  /** Folder of the project, relative to the analysed folder ("" for the folder itself). */
  project: string;
  commands: string[];
  plugins: string[];
  /** Bundled plugins that would build the project, running its build files (e.g. Roslyn with MSBuild). */
  builds?: string[];
}

/** QUALIS_TRUST set to 1, true or yes. */
export function trustFromEnv(env: NodeJS.ProcessEnv = process.env): boolean {
  return /^(1|true|yes)$/i.test(env["QUALIS_TRUST"]?.trim() ?? "");
}

/** The project code a configuration asks to run; null when it asks for none. */
export function trustRequest(
  project: string,
  config: ResolvedConfig,
  options: { resolveFrom: string[]; commandsOverridden: boolean },
): TrustRequest | null {
  const commands = options.commandsOverridden ? [] : config.testCommands;
  const plugins = config.plugins
    .filter((reference) => pluginNeedsTrust(reference, { baseDir: config.baseDir, resolveFrom: options.resolveFrom }))
    .map((reference) =>
      typeof reference === "string"
        ? `${reference} (installed in the project)`
        : "module" in reference
          ? reference.module.startsWith(".") || reference.module.startsWith("/")
            ? reference.module
            : `${reference.module} (installed in the project)`
          : [reference.command, ...(reference.args ?? [])].map((a) => JSON.stringify(a)).join(" "),
    );
  const builds = projectBuilds(config);

  return commands.length > 0 || plugins.length > 0 || builds.length > 0 ? { project, commands, plugins, ...(builds.length > 0 && { builds }) } : null;
}

/**
 * Decides whether the analysed project is trusted: --trust or QUALIS_TRUST, otherwise the question on a terminal
 * when its configuration asks to run something. Not trusted when nobody can answer (CI, pipes).
 */
export async function decideTrust(
  requests: TrustRequest[],
  options: { flag: boolean; interactive: boolean; prompt?: () => Prompt },
): Promise<boolean> {
  if (options.flag || trustFromEnv()) {
    return true;
  }

  if (requests.length === 0 || !options.interactive) {
    return false;
  }

  const prompt = (options.prompt ?? terminalPrompt)();

  try {
    const lines = [yellow(bold("The configuration of the analysed project asks to run its own code:"))];

    for (const r of requests) {
      // Exactly what would run: quoted, with control characters shown, so that the text cannot hide part of itself.
      const where = r.project ? `${safeText(r.project, true)}: ` : "";

      for (const c of r.commands) {
        lines.push(`  ${where}tests.run   ${safeText(JSON.stringify(c), true)}`);
      }

      for (const p of r.plugins) {
        lines.push(`  ${where}plugin      ${safeText(p, true)}`);
      }

      for (const b of r.builds ?? []) {
        lines.push(`  ${where}build       ${safeText(b, true)}`);
      }
    }

    lines.push(dim("It runs with your permissions. Allow it only for a repository you trust (--trust skips this question)."));
    prompt.write(lines.join("\n") + "\n");
    const answer = await prompt.ask("Run it? [y/N] ");

    return /^\s*y(es)?\s*$/i.test(answer);
  } finally {
    prompt.close();
  }
}
