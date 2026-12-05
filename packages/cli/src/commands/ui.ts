// qualis ui
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { MANIFEST, EXIT } from "../common.js";

/** `qualis ui [args]`: runs `qualis-ui start [args]` of the web UI package, installed next to the CLI. */
export async function runUi(args: string[]): Promise<number> {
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
