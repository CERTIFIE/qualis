import type { AnalyzeOptions } from "@qualis/core";
import { CiEnvironment } from "../ci-environment.js";
import type { AnalyzeValues } from "./analyze-flags.js";

type Overrides = NonNullable<AnalyzeOptions["overrides"]>;

/** What the options of `qualis analyze` replace in the configuration of the project. */
export class AnalyzeOverrides {
  static of(values: AnalyzeValues): Overrides {
    return {
      ...AnalyzeOverrides.newCode(values),
      ...(values.coverage && { coverageReports: values.coverage }),
      ...(values.tests && { testReports: values.tests }),
      ...AnalyzeOverrides.testCommands(values),
      ...(values.external && { externalIssueReports: values.external }),
      ...(values["include-sources"] && { includeSources: true }),
      ...AnalyzeOverrides.dependencies(values),
      ...AnalyzeOverrides.noData(values),
    };
  }

  private static newCode(values: AnalyzeValues): Overrides {
    if (values["no-new-code"]) {
      return { newCodeReference: null };
    }

    return values["new-code"] ? { newCodeReference: values["new-code"] } : {};
  }

  private static testCommands(values: AnalyzeValues): Overrides {
    if (values["no-run-tests"]) {
      return { testCommands: [] };
    }

    return values["run-tests"] ? { testCommands: values["run-tests"] } : {};
  }

  private static dependencies(values: AnalyzeValues): Overrides {
    if (!values["no-dependencies"] && !values.offline) {
      return {};
    }

    return {
      dependencies: {
        ...(values["no-dependencies"] && { enabled: false }),
        ...(values.offline && { offline: true }),
      },
    };
  }

  /**
   * In CI nobody reads the warnings of a passing run: conditions without data fail the gate there, unless the
   * configuration sets qualityGate.onNoData or --no-strict is given. Missing tests and coverage only warn there too.
   */
  private static noData(values: AnalyzeValues): Overrides {
    if (values.strict && values["no-strict"]) {
      throw new Error("--strict and --no-strict cannot be used together");
    }

    if (values.strict) {
      return { onNoData: "fail" };
    }

    if (values["no-strict"]) {
      return { onNoData: "warn" };
    }

    return CiEnvironment.detected() ? { onNoDataDefault: "fail" } : {};
  }
}
