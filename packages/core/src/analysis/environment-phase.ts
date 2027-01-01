import { readFile } from "node:fs/promises";
import { stripBom } from "@qualis/plugin-api";
import type { EnvironmentReference, EnvironmentReport, EnvironmentVariable } from "@qualis/schema";
import type { EnvironmentRead } from "../environment/environment-read.js";
import { EnvironmentScanner } from "../environment/environment-scanner.js";
import { FileDiscovery } from "../file-discovery.js";
import { GitRepository } from "../git/git-repository.js";
import { Strings } from "../strings.js";
import type { RunContext } from "./run-context.js";
import type { NewCode } from "./setup-phase.js";

type Place = EnvironmentRead & { path: string };

/** Lists the environment variables to set where the project is deployed: their names and places, never a value. */
export class EnvironmentPhase {
  static async run(ctx: RunContext, newCode: NewCode): Promise<EnvironmentReport> {
    const places = await EnvironmentPhase.places(ctx);
    const byName = new Map<string, Place[]>();

    for (const place of places) {
      if (place.name !== null) {
        byName.set(place.name, [...(byName.get(place.name) ?? []), place]);
      }
    }

    const added = await EnvironmentPhase.added(ctx, byName, newCode);
    const variables = [...byName].map(([name, found]) => EnvironmentPhase.variable(name, found, added.has(name)));

    return {
      variables: variables.sort((a, b) => Strings.compare(a.name, b.name)),
      unnamedReads: EnvironmentPhase.references(places.filter(({ name }) => name === null)),
    };
  }

  /** Every read in the files of the project, less the test code: no deploy runs it. */
  private static async places(ctx: RunContext): Promise<Place[]> {
    const { config, baseDir } = ctx;
    const isInProject = EnvironmentPhase.filter(ctx);
    const { files } = await FileDiscovery.discover(baseDir, {
      include: [...EnvironmentScanner.PATTERNS],
      exclude: config.exclude,
      respectGitignore: config.respectGitignore,
    });
    const places: Place[] = [];

    for (const { path, absolutePath } of files.filter((file) => isInProject(file.path))) {
      const content = stripBom(await readFile(absolutePath, "utf8"));

      places.push(...EnvironmentScanner.scan(path, content).map((read) => ({ ...read, path })));
    }

    return places;
  }

  private static filter({ config }: RunContext): (file: string) => boolean {
    const isScanned = FileDiscovery.matcher([...EnvironmentScanner.PATTERNS]);
    const isIncluded = FileDiscovery.matcher(config.include);
    const isExcluded = FileDiscovery.matcher([...config.exclude, ...config.testSources]);

    return (file) => isScanned(file) && isIncluded(file) && !isExcluded(file);
  }

  private static variable(name: string, places: readonly Place[], isNew: boolean): EnvironmentVariable {
    const code = places.filter(({ kind }) => kind === "code");

    return {
      name,
      hasDefault: code.length > 0 && code.every(({ hasDefault }) => hasDefault),
      isNew,
      // The code first: it says what the variable is for.
      references: EnvironmentPhase.references([...code, ...places.filter(({ kind }) => kind !== "code")]),
    };
  }

  /** The places, each line once. */
  private static references(places: readonly Place[]): EnvironmentReference[] {
    return [...new Map(places.map(({ path, line }) => [`${path}:${line}`, { path, line }])).values()];
  }

  /**
   * The variables the new code adds. One read on an old line is not new; the others are looked for in the files of the
   * new code reference, because a line that changed or moved can read a variable that was already there.
   */
  private static async added(
    ctx: RunContext,
    byName: ReadonlyMap<string, Place[]>,
    { baseline, changed }: NewCode,
  ): Promise<Set<string>> {
    const isChanged = ({ path, line }: Place) => {
      const lines = changed?.get(path);

      return lines === "all" || (lines?.includes(line) ?? false);
    };
    const added = new Set([...byName].filter(([, places]) => places.every(isChanged)).map(([name]) => name));

    if (!baseline || added.size === 0) {
      return new Set();
    }

    const { baseRevision } = baseline;
    const isInProject = EnvironmentPhase.filter(ctx);
    const files = await GitRepository.filesWithWords(ctx.baseDir, baseRevision, [...added]);

    for (const file of files.filter(isInProject)) {
      const content = await GitRepository.fileAt(ctx.baseDir, baseRevision, file);

      for (const { name } of EnvironmentScanner.scan(file, content ?? "")) {
        added.delete(name ?? "");
      }
    }

    return added;
  }
}
