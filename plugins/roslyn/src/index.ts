import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  definePlugin,
  findExecutable,
  PLUGIN_API_VERSION,
  type PluginFactoryContext,
  type ProcessPluginDescriptor,
  type RulePackPlugin,
} from "@qualis/plugin-api";

/** Minimum major version of the .NET runtime needed by the helper. */
const DOTNET_MAJOR = 10;

const HELPER = fileURLToPath(new URL("../bin/Qualis.Roslyn.dll", import.meta.url));
/** The helper runs from its own folder, never from the analysed project (on Windows a dotnet.exe there would run). */
const HELPER_DIR = path.dirname(HELPER);

/**
 * Why the pack is off for a project that is not trusted. The helper restores the project (`dotnet restore`) and
 * loads it with MSBuild: Directory.Build.props/.targets, targets, property functions, NuGet feeds of nuget.config,
 * the build files of its packages and its source generators all run code of the repository.
 */
export const UNTRUSTED_REASON =
  "the project is not trusted, and the Roslyn analysis restores and loads it with MSBuild, which runs code of the repository " +
  "(Directory.Build.props/.targets, targets, NuGet packages and feeds, source generators). The syntactic C# rules ran instead. " +
  "Pass --trust (or QUALIS_TRUST=1) for a repository you trust to run the Roslyn rules";
const VERSION: string = (
  JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }
).version;

const DOTNET_NOT_FOUND = "the `dotnet` command was not found";

/** Why the helper cannot run here with `dotnet` (its absolute path, undefined when not found), or undefined when it can. */
export function unavailableReason(dotnet = findExecutable("dotnet")): string | undefined {
  if (!existsSync(HELPER)) {
    return "the .NET helper is not built (run `pnpm --filter @qualis/plugin-roslyn build:dotnet`)";
  }

  const runtimes =
    dotnet === undefined ? undefined : spawnSync(dotnet, ["--list-runtimes"], { encoding: "utf8", cwd: HELPER_DIR });

  if (runtimes?.status !== 0) {
    return DOTNET_NOT_FOUND;
  }

  const majors = [...runtimes.stdout.matchAll(/^Microsoft\.NETCore\.App (\d+)\./gm)].map((m) => Number(m[1]));

  if (!majors.some((m) => m >= DOTNET_MAJOR)) {
    return `the .NET runtime ${DOTNET_MAJOR} or later is required (found ${majors.join(", ") || "none"})`;
  }

  return undefined;
}

/**
 * The Roslyn rule pack runs as a .NET process speaking the stdio protocol. When
 * it cannot run, a stand-in pack reports why during prepare, so that the rules
 * it would supersede keep running.
 */
export default function createPlugin(context?: PluginFactoryContext): ProcessPluginDescriptor | RulePackPlugin {
  // A host that says nothing about trust (an older one) gets the safe answer.
  if (!context?.trustProject) {
    return unavailablePack(UNTRUSTED_REASON);
  }

  const dotnet = findExecutable("dotnet");

  if (dotnet === undefined) {
    return unavailablePack(DOTNET_NOT_FOUND);
  }

  const reason = unavailableReason(dotnet);

  return reason === undefined ? { command: dotnet, args: [HELPER], cwd: HELPER_DIR } : unavailablePack(reason);
}

/** Stand-in rule pack used when the helper cannot run: it fails in prepare with the reason. */
export function unavailablePack(reason: string): RulePackPlugin {
  return definePlugin({
    apiVersion: PLUGIN_API_VERSION,
    kind: "rule-pack",
    id: "roslyn",
    name: "Roslyn (.NET code analysis)",
    version: VERSION,
    description: `Unavailable: ${reason}.`,
    languages: [{ id: "csharp", name: "C#", extensions: [".cs"] }],
    rules: [],
    prepare() {
      throw new Error(`Roslyn rules skipped: ${reason}`);
    },
    analyzeFile() {
      return { issues: [] };
    },
  });
}
