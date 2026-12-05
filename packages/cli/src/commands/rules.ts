// qualis rules
import path from "node:path";
import { parseArgs } from "node:util";
import { loadConfig, loadPlugin, resolveRules } from "@qualis/core";
import { bold, dim } from "../format.js";
import { decideTrust, trustRequest } from "../trust.js";
import { canAsk } from "../solution.js";
import { CLI_DIR, EXIT, logger } from "../common.js";

export async function runRules(args: string[]): Promise<number> {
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
