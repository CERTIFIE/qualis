// Tests that do not check what they seem to: RSpec, Minitest and the tests of Rails.
import type { Node } from "web-tree-sitter";
import { REF } from "../references.js";
import type { Rule } from "../rule.js";
import { contains, METHODS, statementsOf, walk } from "../syntax.js";
import { define } from "./define.js";
import { callOf, literalText, option } from "./expressions.js";

const EXAMPLES = /^[fx]?(it|specify|example|scenario|test|its)$|^focus$/;
const GROUPS = /^[fx]?(describe|context|feature)$/;

interface TestCall {
  node: Node;
  name: string;
  args: Node[];
  isGroup: boolean;
  title: string | undefined;
  body: Node | null;
}

/** A call with a block that declares an example or a group of them. */
function testCall(node: Node): TestCall | undefined {
  const block = node.type === "call" ? node.childForFieldName("block") : null;
  const { receiver, name = "", args } = callOf(node);
  const isGroup = GROUPS.test(name);

  if (!block || (receiver !== null && receiver.text !== "RSpec") || (!isGroup && !EXAMPLES.test(name))) {
    return undefined;
  }

  const [title] = args;

  return { node, name, args, isGroup, title: title && literalText(title), body: block.childForFieldName("body") };
}

/** Whether an example has a tag: `:focus`, or `focus: true`. */
function hasTag({ args }: TestCall, tag: string): boolean {
  const value = option(args, tag);

  return args.some((arg) => arg.text === `:${tag}`) || (value !== undefined && !["false", "nil"].includes(value.type));
}

/** Where the issue of a test is: its name, and not its whole body. */
const headOf = ({ node }: TestCall): Node => node.childForFieldName("method") ?? node;

export const focusedTest: Rule = {
  definition: define("focused-test", {
    name: "A test should not exclude the others",
    type: "bug",
    severity: "critical",
    scope: "test",
    tags: ["tests"],
    effortMinutes: 2,
    description: "Reports `fit`, `fdescribe`, the tag `:focus` and the `focus` of Minitest.",
    rationale:
      "Only that test runs: the others are left out without a word, and the results stay green while the code breaks.",
    noncompliantExample: 'fit "adds" do\n  expect(1 + 1).to eq(2)\nend',
    compliantExample: 'it "adds" do\n  expect(1 + 1).to eq(2)\nend',
    references: [REF.rspecFocus],
  }),
  visit(node, ctx) {
    const test = testCall(node);
    // Minitest: `focus` on the line before the test.
    const isMark = node.type === "identifier" && node.text === "focus" && node.parent?.type === "body_statement";

    if (isMark || (test && (/^f(?!eature)/.test(test.name) || hasTag(test, "focus")))) {
      ctx.report(test ? headOf(test) : node, "Only this runs, and all the other tests are left out.");
    }
  },
};

/** `skip` or `pending "…"` as the first thing a test does. */
const startsWithSkip = (body: Node | null): Node | undefined => {
  const [first] = body ? statementsOf(body) : [];
  const { receiver, name = "" } =
    first && ["call", "identifier"].includes(first.type) ? callOf(first) : { receiver: null };

  return receiver === null && /^(skip|pending)$/.test(name) ? first : undefined;
};

/** The body of a test: of an example, or of a method called `test_…`. */
function testBody(node: Node): Node | null {
  if (METHODS.has(node.type)) {
    return node.childForFieldName("name")?.text.startsWith("test_") ? node.childForFieldName("body") : null;
  }

  const test = testCall(node);

  return test && !test.isGroup ? test.body : null;
}

export const skippedTest: Rule = {
  definition: define("skipped-test", {
    name: "Tests should not stay switched off",
    type: "code-smell",
    severity: "minor",
    scope: "test",
    tags: ["tests"],
    effortMinutes: 15,
    description: "Reports `xit`, `xdescribe`, the tags `:skip` and `:pending`, and tests that start with `skip`.",
    rationale:
      "A test that is switched off protects nothing, and is soon forgotten. Repair it, or remove it with what it tested.",
    exceptions: "`skip if …`, which leaves a test out only in some conditions, is ignored.",
    noncompliantExample: 'xit "adds" do\n  expect(1 + 1).to eq(2)\nend',
    compliantExample: 'it "adds" do\n  expect(1 + 1).to eq(2)\nend',
    references: [REF.rspecPending],
  }),
  visit(node, ctx) {
    const test = testCall(node);
    const isOff = test && (test.name.startsWith("x") || hasTag(test, "skip") || hasTag(test, "pending"));
    const reported = isOff ? headOf(test) : startsWithSkip(testBody(node));

    if (reported) {
      ctx.report(reported, "This test does not run; repair it or remove it.");
    }
  },
};

/** Calls that fail when something is not as it should: also the finders of Capybara. */
const CHECKS =
  /expect|assert|refute|should|verify|snapshot|^(must|wont|check|have)_|^(flunk|fail|raise|find|within|click_\w+|it_behaves_like|include_examples)$/;
/** A test that runs some code to see that nothing is raised says it in its name. */
const SMOKE = /(not|without|never|no)[ _].*(rais|crash|fail|error)/i;

const nameOfCall = (node: Node): string =>
  node.type === "call" || node.type === "identifier" ? (callOf(node).name ?? "") : "";

/** The names of the methods of the file that check something, also through each other. */
function checkingMethods(root: Node): Set<string> {
  const methods: [name: string, body: Node][] = [];
  const found = new Set<string>();
  let size = -1;

  walk(root, (node) => {
    const name = METHODS.has(node.type) ? node.childForFieldName("name")?.text : undefined;
    const body = node.childForFieldName("body");

    if (name !== undefined && body) {
      methods.push([name, body]);
    }
  });

  while (size !== found.size) {
    size = found.size;

    for (const [name] of methods.filter(([, body]) => checksSomething(body, found))) {
      found.add(name);
    }
  }

  return found;
}

const checksSomething = (body: Node, methods: ReadonlySet<string>) =>
  contains(body, (node) => {
    const name = nameOfCall(node);

    return name !== "" && (CHECKS.test(name) || methods.has(name));
  });

export const testWithoutCheck: Rule = {
  definition: define("test-without-check", {
    name: "A test should check something",
    type: "code-smell",
    severity: "major",
    scope: "test",
    tags: ["tests"],
    effortMinutes: 10,
    description: "Reports tests that never call `expect`, `assert`, `refute` or a method of the file that does.",
    rationale: "Such a test passes whatever the code does: it gives a green result, and coverage, without checking.",
    exceptions: "Tests whose name says that the code must not fail (“does not raise”) are ignored.",
    noncompliantExample: 'it "adds" do\n  add(1, 1)\nend',
    compliantExample: 'it "adds" do\n  expect(add(1, 1)).to eq(2)\nend',
    references: [REF.rspecExpectations],
  }),
  visit(node, ctx) {
    const body = testBody(node);
    const title = testCall(node)?.title ?? node.childForFieldName("name")?.text ?? "";

    if (!body || SMOKE.test(title) || startsWithSkip(body)) {
      return;
    }

    if (!checksSomething(body, checkingMethods(node.tree.rootNode))) {
      const head = node.childForFieldName("method") ?? node.childForFieldName("name") ?? node;

      ctx.report(head, "This test checks nothing: it passes whatever the code does.");
    }
  },
};

const isExpect = (node: Node) =>
  node.type === "call" && callOf(node).receiver === null && callOf(node).name === "expect";

/** `expect(value)` alone, or `expect(value).to` without what it should be. */
function isUnfinished(statement: Node): boolean {
  if (isExpect(statement)) {
    return true;
  }

  const { receiver, name = "", args } = statement.type === "call" ? callOf(statement) : { receiver: null, args: [] };

  return receiver !== null && isExpect(receiver) && /^(to|not_to|to_not)$/.test(name) && args.length === 0;
}

export const unfinishedCheck: Rule = {
  definition: define("unfinished-check", {
    name: "An assertion should be complete",
    type: "bug",
    severity: "critical",
    scope: "test",
    tags: ["tests"],
    effortMinutes: 5,
    description: "Reports `expect(value)` with nothing after it, and `expect(value).to` without a matcher.",
    rationale: "Nothing is compared, so the test passes also when the value is wrong.",
    noncompliantExample: 'it "adds" do\n  expect(add(1, 1) == 2)\nend',
    compliantExample: 'it "adds" do\n  expect(add(1, 1)).to eq(2)\nend',
    references: [REF.rspecExpectations],
  }),
  visit(node, ctx) {
    for (const statement of statementsOf(node).filter(isUnfinished)) {
      ctx.report(statement, "This compares nothing; finish the assertion, for example with .to eq(value).");
    }
  },
};

export const duplicateTestName: Rule = {
  definition: define("duplicate-test-name", {
    name: "Two tests should not have the same name",
    type: "code-smell",
    severity: "minor",
    scope: "test",
    tags: ["tests"],
    effortMinutes: 5,
    description: "Reports a test with the name of another one of the same group.",
    rationale:
      "When one fails, the report does not say which. Often the second is a copy that was never finished, and checks the same thing.",
    noncompliantExample:
      'it "adds" do\n  expect(add(1, 1)).to eq(2)\nend\nit "adds" do\n  expect(add(2, 2)).to eq(4)\nend',
    compliantExample:
      'it "adds" do\n  expect(add(1, 1)).to eq(2)\nend\nit "adds larger numbers" do\n  expect(add(2, 2)).to eq(4)\nend',
    references: [REF.rspecGroups],
  }),
  visit(node, ctx) {
    const titles = new Set<string>();

    for (const statement of statementsOf(node)) {
      const test = testCall(statement);

      if (!test || test.isGroup || test.title === undefined) {
        continue;
      }

      if (titles.has(test.title)) {
        ctx.report(headOf(test), `Another test of this group is called “${test.title}”.`);
      }

      titles.add(test.title);
    }
  },
};
