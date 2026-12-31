import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { DemoWorkspace } from "../kit/demo-workspace.ts";

// Writes the demo projects in QUALIS_SMOKE_ROOT and starts the built UI on them, on this computer only.

const [port = "4318"] = process.argv.slice(2);
const root = process.env.QUALIS_SMOKE_ROOT;

if (!root) {
  throw new Error("QUALIS_SMOKE_ROOT is not set: run the smoke test with `pnpm --filter @qualis/ui test:smoke`.");
}

new DemoWorkspace(root).write();

const next = createRequire(import.meta.url).resolve("next/dist/bin/next");
const server = spawn(process.execPath, [next, "start", "-H", "127.0.0.1", "-p", port], {
  stdio: "inherit",
  env: { ...process.env, QUALIS_FOLDERS: "", QUALIS_BROWSE_ROOT: root, NEXT_TELEMETRY_DISABLED: "1" },
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => server.kill(signal));
}

server.on("exit", (code) => {
  process.exitCode = code ?? 0;
});
