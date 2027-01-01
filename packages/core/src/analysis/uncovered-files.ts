import type { ResolvedConfig } from "../config/resolved-config.js";
import { FileDiscovery } from "../file-discovery.js";
import { GitRepository } from "../git/git-repository.js";
import { RuleResolver } from "../rule-resolver.js";
import { SensitiveFile } from "../sensitive/sensitive-file.js";
import { SensitiveRules } from "../sensitive/sensitive-rules.js";
import { SensitiveScanner } from "../sensitive/sensitive-scanner.js";
import { HistoryScan } from "./history-scan.js";
import { PluginsPhase } from "./plugins-phase.js";
import { VersionedFiles } from "./versioned-files.js";

/**
 * The files of a solution that belong to none of its projects, such as a `.env` in the root: no report covers them, so
 * the secrets and the personal data in them, now or in the git history, are only told.
 */
export class UncoveredFiles {
  private readonly rules: ReturnType<typeof RuleResolver.resolve>;
  private readonly ruleExcluded: ReadonlyMap<string, (file: string) => boolean>;
  private readonly isTest: (file: string) => boolean;
  private readonly isExcluded: (file: string) => boolean;

  private constructor(
    private readonly config: ResolvedConfig,
    private readonly members: readonly string[],
  ) {
    this.rules = RuleResolver.resolve([SensitiveRules.MANIFEST], config.rules);

    this.ruleExcluded = new Map(
      [...this.rules.excludes].map(([id, patterns]) => [id, FileDiscovery.matcher(patterns)] as const),
    );

    this.isTest = FileDiscovery.matcher(config.testSources);
    this.isExcluded = FileDiscovery.matcher(VersionedFiles.excluded(config));
  }

  /** Where the enabled rules find something, as `path:line: name of the rule`; `members` are folders of the solution. */
  static async sensitiveData(config: ResolvedConfig, members: readonly string[]): Promise<string[]> {
    if (!(await GitRepository.isWorkTree(config.baseDir))) {
      return [];
    }

    return [...new Set(await new UncoveredFiles(config, members).places())];
  }

  private async places(): Promise<string[]> {
    const { baseDir } = this.config;
    const { files } = await VersionedFiles.discover(baseDir, this.config);
    const places: string[] = [];

    for (const file of files.filter(({ path }) => !this.isCovered(path))) {
      const sensitive = new SensitiveFile(file.path, await VersionedFiles.textOf(file));
      const found = SensitiveScanner.scan(sensitive).filter(({ rule }) => this.applies(this.idOf(rule), file.path));

      places.push(
        ...found.map((f) => `${file.path}:${sensitive.lines.lineOf(f.start)}: ${this.nameOf(this.idOf(f.rule))}`),
      );
    }

    const { findings } = await HistoryScan.run(
      baseDir,
      files,
      (rule, path) =>
        !this.isCovered(path) &&
        !this.isExcluded(path) &&
        this.applies(this.idOf(rule), path) &&
        this.applies(SensitiveRules.historyRule(rule), path),
    );

    return [
      ...places,
      ...findings.map(({ path, rule, commit }) => {
        const where = commit ? `commit ${commit.name}` : "an earlier commit";

        return `${path} in ${where}: ${this.nameOf(SensitiveRules.historyRule(rule))}`;
      }),
    ];
  }

  private idOf(rule: string): string {
    return `${SensitiveRules.PLUGIN_ID}:${rule}`;
  }

  private nameOf(id: string): string {
    return `${this.rules.active.get(id)?.name ?? id} (${id})`;
  }

  /** Whether a rule is enabled for a file: in its scope, and not excluded. */
  private applies(id: string, file: string): boolean {
    const rule = this.rules.active.get(id);

    return rule !== undefined && PluginsPhase.inScope(rule, this.isTest(file)) && !this.ruleExcluded.get(id)?.(file);
  }

  private isCovered(file: string): boolean {
    return this.members.some((member) => member === "." || file.startsWith(`${member}/`));
  }
}
