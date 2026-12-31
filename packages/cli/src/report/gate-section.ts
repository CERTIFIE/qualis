import type { QualityGateConditionResult, QualityGateResult } from "@qualis/schema";
import { SafeText } from "../terminal/safe-text.js";
import { Style } from "../terminal/style.js";

/** The quality gate in the summary of a report: its status, and each condition with its value. */
export class GateSection {
  private static readonly OPERATOR = { gt: ">", lt: "<" };

  static lines(gate: QualityGateResult): string[] {
    const status = gate.status === "passed" ? Style.green(Style.bold("PASSED")) : Style.red(Style.bold("FAILED"));
    const lines = [`Quality gate "${SafeText.line(gate.name)}": ${status}`];

    for (const condition of gate.conditions) {
      lines.push(GateSection.condition(condition));
    }

    const unchecked = gate.conditions.filter((c) => c.reason !== undefined && c.onNoData === "warn").length;

    if (unchecked > 0) {
      lines.push(
        Style.yellow(`  ${unchecked} condition(s) not evaluated for lack of data: the gate cannot fail on them.`) +
          Style.dim(' Use --strict or qualityGate.onNoData: "fail" in CI.'),
      );
    }

    return lines;
  }

  private static condition(c: QualityGateConditionResult): string {
    const scope = c.scope === "new" ? "new code" : "overall";
    const limit = Style.dim(`fails when ${GateSection.OPERATOR[c.operator]} ${c.threshold}`);
    const line = `  ${GateSection.mark(c.status)} ${c.metric} (${scope}) = ${GateSection.actual(c.actual)}  ${limit}`;

    return c.reason ? `${line}\n      ${GateSection.why(c, c.reason)}` : line;
  }

  private static mark(status: QualityGateConditionResult["status"]): string {
    if (status === "failed") {
      return Style.red("✗");
    }

    return status === "passed" ? Style.green("✓") : Style.dim("–");
  }

  private static actual(value: QualityGateConditionResult["actual"]): string {
    if (value === null) {
      return "no data";
    }

    return typeof value === "number" ? String(Math.round(value * 10) / 10) : value;
  }

  /** Why data is missing, wholly or in part, and what the policy of the gate makes of it. */
  private static why(c: QualityGateConditionResult, reason: string): string {
    const nothing = c.actual === null;

    if (c.onNoData === "fail") {
      return Style.red(`${nothing ? "no data" : "incomplete data"}: ${reason}`);
    }

    if (c.onNoData === "warn") {
      return Style.yellow(`${nothing ? "not evaluated" : "incomplete data, not failed"}: ${reason}`);
    }

    return Style.dim(reason);
  }
}
