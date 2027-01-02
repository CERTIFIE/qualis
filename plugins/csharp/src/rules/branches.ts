import type { Node } from "web-tree-sitter";
import { REF } from "../references.js";
import type { Rule, RuleContext } from "../rule.js";
import { childrenOf, isElseIf, namedChildrenOf } from "../syntax.js";
import { unwrap } from "./expressions.js";
import { define } from "./define.js";
import { codeOf, statementsOf } from "./values.js";

interface Branch {
  node: Node;
  code: string;
  statements: number;
}

const branchOf = (node: Node, statements: readonly Node[]): Branch => ({
  node,
  code: statements.map(codeOf).join(" "),
  statements: statements.length,
});

interface Chain {
  conditions: Node[];
  branches: Branch[];
  /** Whether one of the branches always runs. */
  complete: boolean;
}

/** The conditions and the branches of an `if` and of the `else if` after it. */
function chainOfIf(node: Node): Chain {
  const condition = node.childForFieldName("condition");
  const consequence = node.childForFieldName("consequence");
  const alternative = node.childForFieldName("alternative");
  const conditions = condition ? [condition] : [];
  const branches = consequence ? [branchOf(consequence, statementsOf(consequence))] : [];

  if (alternative?.type === "if_statement") {
    const rest = chainOfIf(alternative);

    return {
      conditions: [...conditions, ...rest.conditions],
      branches: [...branches, ...rest.branches],
      complete: rest.complete,
    };
  }

  const last = alternative ? [branchOf(alternative, statementsOf(alternative))] : [];

  return { conditions, branches: [...branches, ...last], complete: alternative !== null };
}

const isStatement = (node: Node) => node.type.endsWith("_statement") || node.type === "block";

/** The sections of a `switch` that hold code, without the `break` that ends them. */
function chainOfSwitch(node: Node): Chain {
  const sections = namedChildrenOf(node.childForFieldName("body")).filter((c) => c.type === "switch_section");
  const filled = sections.filter((section) => namedChildrenOf(section).some(isStatement));
  const branches = filled.map((section) => {
    const statements = namedChildrenOf(section).filter(isStatement);
    const [only] = statements;
    const inside = statements.length === 1 && only ? statementsOf(only) : statements;

    return branchOf(
      section,
      inside.filter((s) => s.type !== "break_statement"),
    );
  });

  return {
    conditions: [],
    branches,
    complete: filled.some((section) => childrenOf(section)[0]?.type === "default"),
  };
}

function reportDuplicates({ branches, complete }: Chain, whole: Node, ctx: RuleContext): void {
  const [first] = branches;

  if (first && complete && first.code !== "" && branches.length > 1 && branches.every((b) => b.code === first.code)) {
    ctx.report(childrenOf(whole)[0] ?? whole, "Every branch runs the same code, so the condition has no effect.");

    return;
  }

  const seen = new Map<string, Branch>();

  for (const branch of branches) {
    const same = seen.get(branch.code);

    // One line repeated is often clearer than the conditions joined.
    if (same && branch.statements > 1) {
      const line = same.node.startPosition.row + 1;

      ctx.report(branch.node, `This branch repeats the code of the one at line ${line}.`);
    } else if (!same) {
      seen.set(branch.code, branch);
    }
  }
}

const sameSides = (node: Node) => {
  const [yes, no] = ["consequence", "alternative"].map((side) => node.childForFieldName(side));

  return yes && no && codeOf(unwrap(yes)) === codeOf(unwrap(no));
};

export const duplicateBranches: Rule = {
  definition: define("duplicate-branches", {
    name: "Branches should not have the same code",
    type: "bug",
    severity: "minor",
    effortMinutes: 10,
    description:
      "Reports an `if` or a `switch` in which every branch runs the same code, and the branches of two or more statements that repeat an earlier one.",
    rationale:
      "Two branches with the same code are usually a copy and paste in which the second was not changed. When they are right, joining their conditions says so.",
    exceptions: "A branch of one statement is ignored unless all the branches are the same.",
    noncompliantExample: "if (member) { price = full; } else { price = full; }",
    compliantExample: "if (member) { price = reduced; } else { price = full; }",
    references: [REF.cwe1041],
  }),
  visit(node, ctx) {
    if (node.type === "if_statement" && !isElseIf(node)) {
      reportDuplicates(chainOfIf(node), node, ctx);
    } else if (node.type === "switch_statement") {
      reportDuplicates(chainOfSwitch(node), node, ctx);
    } else if (node.type === "conditional_expression" && sameSides(node)) {
      ctx.report(node, "Both sides of this condition give the same value.");
    }
  },
};

export const duplicateCondition: Rule = {
  definition: define("duplicate-condition", {
    name: "A chain of else if should not repeat a condition",
    type: "bug",
    severity: "major",
    effortMinutes: 5,
    description: "Reports an `else if` whose condition is already tested earlier in the same chain.",
    rationale:
      "The first branch with that condition is the one that runs, so the second never does. It is usually a copy and paste in which the condition was not changed (CWE-561).",
    noncompliantExample: "if (size == 1) { Small(); } else if (size == 1) { Large(); }",
    compliantExample: "if (size == 1) { Small(); } else if (size == 2) { Large(); }",
    references: [REF.cwe561],
  }),
  visit(node, ctx) {
    if (node.type !== "if_statement" || isElseIf(node)) {
      return;
    }

    const seen = new Set<string>();

    for (const condition of chainOfIf(node).conditions) {
      const code = codeOf(unwrap(condition));

      if (seen.has(code)) {
        ctx.report(condition, "An earlier branch of this chain already tests this condition.");
      }

      seen.add(code);
    }
  },
};

/** The `Type.Member` a label of a `switch` names. */
function memberOf(pattern: Node): [type: string, member: string] | undefined {
  const [value] = pattern.type === "constant_pattern" ? namedChildrenOf(pattern) : [];
  const match = value && /^(?:\w+\.)*(\w+)\.(\w+)$/.exec(value.text);

  return match?.[1] && match[2] ? [match[1], match[2]] : undefined;
}

export const incompleteSwitch: Rule = {
  definition: define("incomplete-switch", {
    name: "A switch on an enum should handle every value",
    type: "bug",
    severity: "minor",
    effortMinutes: 10,
    description:
      "Reports a `switch` statement without `default` that leaves out some values of an enum declared in the project.",
    rationale:
      "A value without a case is skipped in silence. It happens when somebody adds a value to the enum and does not find all the places that use it (CWE-478). Add the case, or a `default` that says what to do.",
    noncompliantExample:
      "enum State { Open, Closed }\nclass Door { void Show(State state) { switch (state) { case State.Open: Open(); break; } } }",
    compliantExample:
      "enum State { Open, Closed }\nclass Door { void Show(State state) { switch (state) { case State.Open: Open(); break; case State.Closed: Close(); break; } } }",
    references: [REF.cwe478],
  }),
  visit(node, ctx) {
    if (node.type !== "switch_statement") {
      return;
    }

    const sections = namedChildrenOf(node.childForFieldName("body")).filter((c) => c.type === "switch_section");
    const labels = sections.flatMap((section) => namedChildrenOf(section).filter((c) => !isStatement(c)));
    const members = labels.map(memberOf);
    const [type] = members[0] ?? [];
    const values = ctx.project.enums.get(type ?? "");
    const hasDefault = sections.some((section) => childrenOf(section)[0]?.type === "default");

    if (!values || hasDefault || members.some((m) => m?.[0] !== type)) {
      return;
    }

    const handled = new Set(members.map((m) => m?.[1]));
    const missing = values.filter((value) => !handled.has(value));

    if (missing.length > 0) {
      const names = missing.slice(0, 5).join(", ");

      ctx.report(childrenOf(node)[0] ?? node, `This switch does not handle ${names} of ${type}.`);
    }
  },
};
