import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { CliManifest } from "../cli-manifest.js";
import { ExitCodes } from "../exit-codes.js";

/** `qualis ui [args]`: runs `qualis-ui start [args]` of the web UI package, installed next to the CLI. */
export class UiCommand {
  private static readonly SIGNALS = ["SIGINT", "SIGTERM"] as const;

  /** `published` is the name of the released web UI package; `from` is the file it is looked up from. */
  constructor(
    private readonly published: string | undefined = CliManifest.UI_PACKAGE,
    private readonly from: string = import.meta.url,
  ) {}

  /** Runs the command until the UI ends; returns the exit code. */
  async run(args: string[]): Promise<number> {
    const bin = this.findBin();

    if (bin === null) {
      process.stderr.write(this.notInstalled());

      return ExitCodes.error;
    }

    const child = spawn(process.execPath, [bin, "start", ...args], { stdio: "inherit" });

    for (const signal of UiCommand.SIGNALS) {
      process.on(signal, () => child.kill(signal));
    }

    // A UI ended by a signal (code null) did not end well.
    return await new Promise<number>((resolve) => child.on("exit", (code) => resolve(code ?? ExitCodes.error)));
  }

  /** The `qualis-ui` program of the web UI package; null when it is not installed. */
  private findBin(): string | null {
    try {
      const manifest = createRequire(this.from).resolve(`${this.published ?? "@qualis/ui"}/package.json`);
      const { bin } = JSON.parse(readFileSync(manifest, "utf8")) as { bin?: Record<string, string> };
      const file = bin?.["qualis-ui"];

      return file ? path.resolve(path.dirname(manifest), file) : null;
    } catch {
      return null;
    }
  }

  private notInstalled(): string {
    const name = this.published;

    if (!name) {
      return "The web UI is not installed next to this build of qualis: in a checkout of the repository, run pnpm ui.\n";
    }

    return (
      `The web UI is a separate package. Install it next to qualis, then run qualis ui again (or qualis-ui start):\n\n` +
      `  npm install --global ${name}      (or --save-dev in a project)\n\n` +
      `Without installing it: npx ${name} start\n`
    );
  }
}
