import type { LockedPackage } from "../locked-package.js";
import { Registries } from "../registries.js";
import { LockedPackages } from "./locked-packages.js";

type Line = { text: string; number: number };

/** Gemfile.lock (also named gems.locked), the lockfile of Bundler. */
export class GemfileLock {
  /** `    nokogiri (1.16.4-x86_64-linux)`: a locked gem; what it asks for has two more spaces. */
  private static readonly GEM = /^ {4}(\S+) \(([^)\s]+)\)$/;
  private static readonly DEPENDENCY = /^ {2}([^\s!]+)/;
  private static readonly REMOTE = /^ {2}remote: (\S+)$/;

  /** The gems of the `GEM` sections: those from git and from a folder are not published packages. */
  static parse(text: string, manifest: string): LockedPackage[] {
    const sections = GemfileLock.sections(text);
    const direct = new Set(
      sections
        .filter(([title]) => title?.text === "DEPENDENCIES")
        .flatMap(([, ...lines]) => lines.flatMap((l) => GemfileLock.DEPENDENCY.exec(l.text)?.[1] ?? [])),
    );
    const gems = sections
      .filter(([title]) => title?.text === "GEM")
      .flatMap(([, ...lines]) => GemfileLock.gems(lines, manifest, direct));

    return LockedPackages.unique(gems);
  }

  /** The lines of each section, its title first. */
  private static sections(text: string): Line[][] {
    const sections: Line[][] = [];

    for (const [i, raw] of text.split("\n").entries()) {
      const line = { text: raw.trimEnd(), number: i + 1 };

      if (/^\S/.test(line.text)) {
        sections.push([line]);
      } else if (line.text !== "") {
        sections.at(-1)?.push(line);
      }
    }

    return sections;
  }

  private static gems(lines: Line[], manifest: string, direct: ReadonlySet<string>): LockedPackage[] {
    // Old versions of Bundler list more sources for a section, without saying which one a gem comes from.
    const registry = lines
      .map((l) => Registries.privateRegistry(GemfileLock.REMOTE.exec(l.text)?.[1]))
      .find((host) => host !== undefined);

    return lines.flatMap(({ text, number }) => {
      const [, name, locked] = GemfileLock.GEM.exec(text) ?? [];

      // The platform of a gem with compiled code follows its version, which has no hyphen.
      const version = locked?.split("-")[0];

      return name && version
        ? [
            {
              ecosystem: "RubyGems" as const,
              name,
              version,
              manifest,
              line: number,
              direct: direct.has(name),
              ...(registry !== undefined && { registry }),
            },
          ]
        : [];
    });
  }
}
