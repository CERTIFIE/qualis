import type { LockedPackage } from "../locked-package.js";
import { LockText } from "../lock-text.js";
import { Registries } from "../registries.js";
import { Versions } from "../versions.js";
import { LockedPackages } from "./locked-packages.js";

type YarnEntry = { name: string; line: number; skip: boolean };

/** yarn.lock, classic (v1) and Berry. */
export class YarnLock {
  private readonly out: LockedPackage[] = [];
  /** The entry whose version is not read yet. */
  private entry: YarnEntry | null = null;
  /** The package of the entry read last, for its `resolved` field. */
  private last: LockedPackage | null = null;

  private constructor(private readonly manifest: string) {}

  static parse(text: string, manifest: string): LockedPackage[] {
    const reader = new YarnLock(manifest);

    for (const [i, raw] of text.split(/\r?\n/).entries()) {
      if (raw.startsWith("#") || raw.trim() === "") {
        continue;
      }

      if (/^\S/.test(raw)) {
        reader.readHeader(raw, i + 1);
      } else {
        reader.readField(raw);
      }
    }

    return LockedPackages.unique(reader.out);
  }

  /** The first descriptor of an entry (`"name@^1.0.0", name@^1.2.0:`) names its package. */
  private readHeader(raw: string, line: number): void {
    this.entry = null;
    this.last = null;

    if (raw.startsWith("__metadata")) {
      return;
    }

    const first = (raw.replace(/:\s*$/, "").split(",")[0] ?? "").trim().replace(/^"|"$/g, "");
    const at = first.indexOf("@", 1);

    if (at <= 0) {
      return;
    }

    const spec = first.slice(at + 1);

    this.entry = {
      // `alias@npm:name@range`: the package is the one the alias stands for.
      name: LockText.npmAlias(spec)?.name ?? first.slice(0, at),
      line,
      skip: /^(workspace|file|link|portal|git|github|https?):/.test(spec) || spec.includes("#"),
    };
  }

  private readField(raw: string): void {
    const version = /^ {2}version:?\s+"?([^"\s]+)"?\s*$/.exec(raw)?.[1];

    if (this.entry && version !== undefined) {
      if (!this.entry.skip && Versions.isVersion(version)) {
        this.last = {
          ecosystem: "npm",
          name: this.entry.name,
          version,
          manifest: this.manifest,
          line: this.entry.line,
        };

        this.out.push(this.last);
      }

      this.entry = null;

      return;
    }

    // Classic: resolved "https://host/…"; Berry: resolution: "name@npm:1.0.0" (registry in .yarnrc.yml).
    const registry = Registries.privateRegistry(/^ {2}resolved:?\s+"?([^"\s#]+)/.exec(raw)?.[1]);

    if (this.last && registry) {
      this.last.registry = registry;
    }
  }
}
