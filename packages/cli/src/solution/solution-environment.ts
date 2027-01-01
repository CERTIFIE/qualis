import type { EnvironmentReference, EnvironmentReport, EnvironmentVariable } from "@qualis/schema";
import type { MemberResult } from "./member-result.js";

/** The environment variables of all the projects of a solution, with the places relative to its root. */
export class SolutionEnvironment {
  static of(results: readonly MemberResult[]): EnvironmentReport {
    const variables = new Map<string, EnvironmentVariable>();
    const unnamedReads: EnvironmentReference[] = [];

    for (const { path, report } of results) {
      for (const variable of report?.environment?.variables ?? []) {
        const references = SolutionEnvironment.inRoot(path, variable.references);
        const known = variables.get(variable.name);

        variables.set(variable.name, {
          name: variable.name,
          hasDefault: variable.hasDefault && (known?.hasDefault ?? true),
          // New for one project is enough: it is to be set where that project runs.
          isNew: variable.isNew || (known?.isNew ?? false),
          references: [...(known?.references ?? []), ...references],
        });
      }

      unnamedReads.push(...SolutionEnvironment.inRoot(path, report?.environment?.unnamedReads ?? []));
    }

    return {
      variables: [...variables.values()].sort((a, b) => (a.name < b.name ? -1 : 1)),
      unnamedReads,
    };
  }

  private static inRoot(folder: string, references: readonly EnvironmentReference[]): EnvironmentReference[] {
    return references.map(({ path, line }) => ({ path: folder === "." ? path : `${folder}/${path}`, line }));
  }
}
