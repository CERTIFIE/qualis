import type { ResolvedConfig } from "../config/resolved-config.js";
import { FileDiscovery } from "../file-discovery.js";
import { GitRepository } from "../git/git-repository.js";
import { RuleResolver } from "../rule-resolver.js";
import { SensitiveFile } from "../sensitive/sensitive-file.js";
import { SensitiveRules } from "../sensitive/sensitive-rules.js";
import { SensitiveScanner } from "../sensitive/sensitive-scanner.js";
import { PluginsPhase } from "./plugins-phase.js";
import { SensitivePhase } from "./sensitive-phase.js";

/**
 * The files of a solution that belong to none of its projects, such as a `.env` in the root: no report covers them, so
 * the secrets and the personal data in them are only told.
 */
export class UncoveredFiles {
  /** Where the enabled rules find something, as `path:line: name of the rule`; `members` are folders of the solution. */
  static async sensitiveData(config: ResolvedConfig, members: readonly string[]): Promise<string[]> {
    if (!(await GitRepository.isWorkTree(config.baseDir))) {
      return [];
    }

    const { active, excludes } = RuleResolver.resolve([SensitiveRules.MANIFEST], config.rules);
    const isTest = FileDiscovery.matcher(config.testSources);
    const { files } = await SensitivePhase.discover(config.baseDir, config);
    const found = new Set<string>();

    for (const file of files.filter(({ path }) => !UncoveredFiles.isCovered(path, members))) {
      const sensitive = new SensitiveFile(file.path, await SensitivePhase.textOf(file));

      for (const { rule, start } of SensitiveScanner.scan(sensitive)) {
        const known = active.get(`${SensitiveRules.PLUGIN_ID}:${rule}`);
        const isExcluded = known && FileDiscovery.matcher(excludes.get(known.id) ?? [])(file.path);

        if (known && !isExcluded && PluginsPhase.inScope(known, isTest(file.path))) {
          found.add(`${file.path}:${sensitive.lines.lineOf(start)}: ${known.name} (${known.id})`);
        }
      }
    }

    return [...found];
  }

  private static isCovered(file: string, members: readonly string[]): boolean {
    return members.some((member) => member === "." || file.startsWith(`${member}/`));
  }
}
