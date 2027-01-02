// Tests that do not check what they seem to: xUnit, NUnit and MSTest.
import type { Node } from "web-tree-sitter";
import { REF } from "../references.js";
import type { Rule } from "../rule.js";
import { bodyOf, contains, nameNode, namedChildrenOf, walk } from "../syntax.js";
import { attributeName, attributesOf } from "./security/request.js";
import { define } from "./define.js";
import { args, invocation, unwrap } from "./expressions.js";

const TESTS = /^(Fact|Theory|Test|TestCase|TestCaseSource|TestMethod|DataTestMethod|\w+(Fact|Theory|TestMethod))$/;

/** The attribute that makes a method a test. */
const testAttribute = (node: Node): Node | undefined =>
  node.type === "method_declaration" ? attributesOf(node).find((a) => TESTS.test(attributeName(a) ?? "")) : undefined;

/** The value of a named argument of an attribute: `Skip` of `[Fact(Skip = "…")]`. */
function argumentOf(attribute: Node, name: string): Node | undefined {
  const list = namedChildrenOf(attribute).find((child) => child.type === "attribute_argument_list");
  const argument = namedChildrenOf(list).find((child) => child.childForFieldName("name")?.text === name);

  return argument && namedChildrenOf(argument).at(-1);
}

/** The attribute that switches a test, or a class of tests, off. */
function switchOff(node: Node): Node | undefined {
  const attributes = attributesOf(node);
  const skipped = attributes.find((a) => TESTS.test(attributeName(a) ?? "") && isOn(argumentOf(a, "Skip")));

  return skipped ?? attributes.find((a) => attributeName(a) === "Ignore" && !argumentOf(a, "Until"));
}

const isOn = (value: Node | undefined) => value !== undefined && value.type !== "null_literal";

export const skippedTest: Rule = {
  definition: define("skipped-test", {
    name: "Tests should not stay switched off",
    type: "code-smell",
    severity: "minor",
    scope: "test",
    tags: ["tests"],
    effortMinutes: 15,
    description: "Reports tests with `Skip` (xUnit) or `[Ignore]` (NUnit, MSTest).",
    rationale:
      "A test that is switched off protects nothing, and is soon forgotten. Repair it, or remove it with what it tested.",
    exceptions: "`[Ignore]` with `Until`, a date after which the test runs again, is ignored.",
    noncompliantExample:
      'public class PriceTests {\n    [Fact(Skip = "fails")]\n    public void Adds() => Assert.Equal(2, Add(1, 1));\n}',
    compliantExample: "public class PriceTests {\n    [Fact]\n    public void Adds() => Assert.Equal(2, Add(1, 1));\n}",
    references: [REF.xunitStarted, REF.unitTesting],
  }),
  visit(node, ctx) {
    const attribute = ["method_declaration", "class_declaration"].includes(node.type) ? switchOff(node) : undefined;

    if (attribute) {
      ctx.report(attribute, "This test does not run; repair it or remove it.");
    }
  },
};

/** The names of what fails when something is not as it should: assertions, mocks, snapshots. */
const CHECKS = /Assert|Should|Verif|Expect|Throw|Received|MustHaveHappened|^(Must|Check|Ensure|Approve|Match|Fail)/;
/** A test that runs some code to see that nothing is thrown says it in its name. */
const SMOKE = /(not|without|never|no).*(throw|crash|fail|error)/i;

/** The names said by a call: of `Assert.That(x)`, `Assert` and `That`. */
function namesIn(call: Node): string[] {
  const { receiver, name = "" } = invocation(call);
  const first = receiver?.type === "identifier" ? receiver.text : "";

  return [name, first];
}

/** The methods of the file by their name. */
function methodsOf(root: Node): Map<string, Node> {
  const methods = new Map<string, Node>();

  walk(root, (node) => {
    if (node.type === "method_declaration" || node.type === "local_function_statement") {
      methods.set(nameNode(node).text, node);
    }
  });

  return methods;
}

/** Whether a method checks something by itself, or calls one of the file that does. */
function checksSomething(method: Node, methods: ReadonlyMap<string, Node>, seen: Set<number>): boolean {
  const body = bodyOf(method);

  if (!body || seen.has(method.id)) {
    return false;
  }

  seen.add(method.id);

  return contains(body, (node) => {
    if (node.type === "throw_statement" || node.type === "throw_expression") {
      return true;
    }

    const names = node.type === "invocation_expression" ? namesIn(node) : [];
    const called = methods.get(names[0] ?? "");

    return names.some((name) => CHECKS.test(name)) || (!!called && checksSomething(called, methods, seen));
  });
}

export const testWithoutCheck: Rule = {
  definition: define("test-without-check", {
    name: "A test should check something",
    type: "code-smell",
    severity: "major",
    scope: "test",
    tags: ["tests"],
    effortMinutes: 10,
    description:
      "Reports tests of xUnit, NUnit and MSTest that never call an assertion, the check of a mock or a method of the file that does.",
    rationale: "Such a test passes whatever the code does: it gives a green result, and coverage, without checking.",
    exceptions:
      "Tests whose name says that the code must not fail (`DoesNotThrow`), that expect an exception by their attribute or that return a value to compare are ignored.",
    noncompliantExample:
      "public class PriceTests {\n    [Fact]\n    public void Adds() {\n        Add(1, 1);\n    }\n}",
    compliantExample:
      "public class PriceTests {\n    [Fact]\n    public void Adds() {\n        Assert.Equal(2, Add(1, 1));\n    }\n}",
    references: [REF.unitTesting],
  }),
  visit(node, ctx) {
    const attribute = testAttribute(node);
    const name = nameNode(node);

    if (!attribute || SMOKE.test(name.text) || switchOff(node)) {
      return;
    }

    const isExpected = attributesOf(node).some(
      (a) => attributeName(a)?.startsWith("Expected") || argumentOf(a, "ExpectedResult") !== undefined,
    );

    if (!isExpected && !checksSomething(node, methodsOf(ctx.root), new Set())) {
      ctx.report(name, "This test checks nothing: it passes whatever the code does.");
    }
  },
};

/** `value.Should()` with nothing after it. */
function isUnfinished(statement: Node): boolean {
  const [value] = statement.type === "expression_statement" ? namedChildrenOf(statement) : [];
  const call = value && unwrap(value);

  return call?.type === "invocation_expression" && invocation(call).name === "Should" && args(call).length === 0;
}

export const unfinishedCheck: Rule = {
  definition: define("unfinished-check", {
    name: "An assertion should be complete",
    type: "bug",
    severity: "critical",
    scope: "test",
    tags: ["tests"],
    effortMinutes: 5,
    description: "Reports `value.Should()` with nothing after it.",
    rationale: "Nothing is compared, so the test passes also when the value is wrong.",
    noncompliantExample:
      "public class PriceTests {\n    [Fact]\n    public void Adds() {\n        (Add(1, 1) == 2).Should();\n    }\n}",
    compliantExample:
      "public class PriceTests {\n    [Fact]\n    public void Adds() {\n        Add(1, 1).Should().Be(2);\n    }\n}",
    references: [REF.fluentAssertions],
  }),
  visit(node, ctx) {
    if (isUnfinished(node)) {
      ctx.report(node, "This compares nothing; finish the assertion, for example with .Be(value).");
    }
  },
};
