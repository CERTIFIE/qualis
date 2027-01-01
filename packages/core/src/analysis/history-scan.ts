import type { DiscoveredFile } from "../discovered-file.js";
import type { FileVersion } from "../git/file-version.js";
import { GitVersions } from "../git/git-versions.js";
import { SensitiveFile } from "../sensitive/sensitive-file.js";
import { SensitiveRules } from "../sensitive/sensitive-rules.js";
import { SensitiveScanner } from "../sensitive/sensitive-scanner.js";
import type { HistoryFinding } from "./history-finding.js";
import { VersionedFiles } from "./versioned-files.js";

/** Whether a rule on the files, without the id of its plugin, applies to a path. */
type Applies = (rule: string, path: string) => boolean;

/** A finding before its commit is known. */
type Candidate = Omit<HistoryFinding, "commit">;

/** Looks for the secrets and the personal data the commits behind the current revision hold, and the files no longer do. */
export class HistoryScan {
  /** As for the files. */
  private static readonly MAX_FILE_SIZE = 2 * 1024 * 1024;

  /** How much is read, from the most recent commit: about half a minute of work. */
  private static readonly MAX_BYTES = 256 * 1024 * 1024;

  /** What to look for: a certificate is public, and one of the past asks for nothing. */
  private static readonly RULES = [
    "private-key",
    "api-token",
    "written-credential",
    "secret-file",
    "personal-identifier",
    "personal-record",
    "contact-data",
  ];

  /** By rule and path, or by value: the values stay in memory, to compare them, and go nowhere else. */
  private readonly candidates = new Map<string, Candidate>();

  private constructor(
    private readonly baseDir: string,
    private readonly applies: Applies,
  ) {}

  /** `current` are the files as they are now. `isPartial` tells that part of the history was too large to read. */
  static async run(
    baseDir: string,
    current: readonly DiscoveredFile[],
    applies: Applies,
  ): Promise<{ findings: HistoryFinding[]; isPartial: boolean }> {
    const scan = new HistoryScan(baseDir, applies);
    const isPartial = await scan.readVersions();

    await scan.dropCurrent(current);

    return { findings: await scan.findings(), isPartial };
  }

  /** What was found, with its commit: git looks for each version once, however many secrets it holds. */
  private async findings(): Promise<HistoryFinding[]> {
    const commits = new Map<string, HistoryFinding["commit"]>();
    const findings: HistoryFinding[] = [];

    for (const candidate of this.candidates.values()) {
      const { blob } = candidate;
      const commit = commits.get(blob) ?? (await GitVersions.commitOf(this.baseDir, candidate));

      commits.set(blob, commit);
      findings.push({ ...candidate, commit });
    }

    return findings;
  }

  /** Scans the versions of the files that some rule applies to; returns whether the limit left some out. */
  private async readVersions(): Promise<boolean> {
    const versions = (await GitVersions.list(this.baseDir)).filter(({ path }) =>
      HistoryScan.RULES.some((rule) => this.applies(rule, path)),
    );
    const sizes = await GitVersions.sizes(this.baseDir, versions);
    const chosen: FileVersion[] = [];
    let bytes = 0;

    for (const version of versions) {
      const size = sizes.get(version.blob);

      if (size !== undefined && size <= HistoryScan.MAX_FILE_SIZE) {
        bytes += size;

        if (bytes > HistoryScan.MAX_BYTES) {
          break;
        }

        chosen.push(version);
      }
    }

    for await (const { version, content } of GitVersions.read(this.baseDir, chosen, sizes)) {
      this.scanVersion(version, VersionedFiles.decode(content));
    }

    return bytes > HistoryScan.MAX_BYTES;
  }

  private scanVersion({ blob, path }: FileVersion, text: string): void {
    const file = new SensitiveFile(path, text);
    const found = SensitiveScanner.scan(file).filter(
      ({ rule }) => HistoryScan.RULES.includes(rule) && this.applies(rule, path),
    );
    const hasValues = found.some(({ rule }) => rule !== "secret-file" && !SensitiveRules.isPersonal(rule));
    const inVersion = new Map<string, Candidate>();

    for (const { rule, what, start, end } of found) {
      const key = HistoryScan.keyOf(rule, path, text.slice(start, end));
      const known = inVersion.get(key);

      // The secrets of the file say more than its name.
      if (rule === "secret-file" && hasValues) {
        continue;
      }

      if (known) {
        known.count += SensitiveRules.isPersonal(rule) ? 1 : 0;
      } else {
        inVersion.set(key, { rule, what, path, line: file.lines.lineOf(start), blob, count: 1 });
      }
    }

    // The versions come from the most recent one.
    for (const [key, candidate] of inVersion) {
      if (!this.candidates.has(key)) {
        this.candidates.set(key, candidate);
      }
    }
  }

  /** Leaves what the files still hold, accepted or not, to the rules on the files. */
  private async dropCurrent(files: readonly DiscoveredFile[]): Promise<void> {
    for (const found of this.candidates.size > 0 ? files : []) {
      const text = await VersionedFiles.textOf(found);

      for (const { rule, start, end } of SensitiveScanner.find(new SensitiveFile(found.path, text))) {
        this.candidates.delete(HistoryScan.keyOf(rule, found.path, text.slice(start, end)));
      }
    }
  }

  /** A secret is the same in every file; personal data are counted by file, and a file that holds secrets is one. */
  private static keyOf(rule: string, path: string, value: string): string {
    const isOfFile = rule === "secret-file" || SensitiveRules.isPersonal(rule);

    return isOfFile ? `${rule}\0${path}` : `secret\0${value}`;
  }
}
