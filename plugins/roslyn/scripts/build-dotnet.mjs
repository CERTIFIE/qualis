// Publishes the .NET helper into bin/ when the .NET SDK is available; skips otherwise.
import { spawnSync } from "node:child_process";
import { accessSync, constants, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/**
 * The absolute path of `dotnet` in the absolute folders of PATH, or null. Empty and relative entries of PATH would
 * mean the current folder, so they are skipped.
 */
function findDotnet() {
  const name = process.platform === "win32" ? "dotnet.exe" : "dotnet";

  for (const dir of (process.env["PATH"] ?? "").split(path.delimiter)) {
    if (!dir || !path.isAbsolute(dir)) {
      continue;
    }

    const candidate = path.join(dir, name);

    try {
      if (statSync(candidate).isFile()) {
        accessSync(candidate, constants.X_OK);

        return candidate;
      }
    } catch {
      // not in this folder
    }
  }

  return null;
}

const dotnet = findDotnet();

if (dotnet === null || spawnSync(dotnet, ["--version"], { stdio: "ignore" }).status !== 0) {
  console.log("@qualis/plugin-roslyn: .NET SDK not found, the Roslyn rule pack is not built.");
  process.exit(0);
}

const project = path.join(root, "dotnet/Qualis.Roslyn/Qualis.Roslyn.csproj");
const output = path.join(root, "bin");
const result = spawnSync(dotnet, ["publish", project, "-c", "Release", "-o", output, "--nologo", "-v", "q"], {
  stdio: "inherit",
});

process.exit(result.status ?? 1);
