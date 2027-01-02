// What Ruby lets a program share or answer without saying it: globals, class variables, method_missing.
import { REF } from "../references.js";
import type { Rule } from "../rule.js";
import { contains, METHODS, statementsOf } from "../syntax.js";
import { define } from "./define.js";

/** The globals that Ruby itself reads, and that programs are meant to set. */
const OF_RUBY = new Set(
  '$stdout $stderr $stdin $, $/ $; $\\ $_ $~ $! $@ $0 $PROGRAM_NAME $VERBOSE $DEBUG $LOAD_PATH $LOADED_FEATURES $-w $-v $: $" $FILENAME $SAFE $KCODE $-0'.split(
    " ",
  ),
);

export const globalVariable: Rule = {
  definition: define("global-variable", {
    name: "Values should not be kept in global variables",
    type: "code-smell",
    severity: "major",
    tags: ["design"],
    effortMinutes: 20,
    description: "Reports assignments to global variables (`$name`).",
    rationale:
      "Any file can change it, so nobody can say what it holds; two requests or two tests that run together change it for each other. A constant, a parameter or an object says who owns the value.",
    exceptions: "The variables of Ruby, such as `$stdout` and `$PROGRAM_NAME`, are ignored.",
    noncompliantExample: "$rate = 0.22",
    compliantExample: "RATE = 0.22",
    references: [REF.cwe1108],
  }),
  visit(node, ctx) {
    const isWrite = node.type === "assignment" || node.type === "operator_assignment";
    const left = isWrite ? node.childForFieldName("left") : null;

    if (left?.type === "global_variable" && !OF_RUBY.has(left.text)) {
      ctx.report(left, `Any file can change ${left.text}; keep the value in a constant or in an object.`);
    }
  },
};

export const classVariable: Rule = {
  definition: define("class-variable", {
    name: "Classes should not use class variables",
    type: "code-smell",
    severity: "minor",
    tags: ["design"],
    effortMinutes: 15,
    description: "Reports assignments to class variables (`@@name`).",
    rationale:
      "A class shares it with every class that extends it: when one of them sets it, it changes for all. An instance variable of the class (`@name` in `class << self`) belongs to one class only.",
    noncompliantExample: "class Order\n  @@count = 0\nend",
    compliantExample: "class Order\n  @count = 0\n\n  class << self\n    attr_accessor :count\n  end\nend",
    references: [REF.rubyClassVariables],
  }),
  visit(node, ctx) {
    const isWrite = node.type === "assignment" || node.type === "operator_assignment";
    const left = isWrite ? node.childForFieldName("left") : null;

    if (left?.type === "class_variable") {
      ctx.report(left, `The classes that extend this one share ${left.text}; use an instance variable of the class.`);
    }
  },
};

const isMethod = (name: string) => (node: Parameters<typeof contains>[0]) =>
  METHODS.has(node.type) && node.childForFieldName("name")?.text === name;

export const methodMissingAlone: Rule = {
  definition: define("method-missing-alone", {
    name: "method_missing should come with respond_to_missing?",
    type: "code-smell",
    severity: "major",
    effortMinutes: 10,
    description: "Reports `method_missing` in a class or a module that does not define `respond_to_missing?`.",
    rationale:
      "The object answers to a method and says with `respond_to?` that it does not. Code that asks first, as `method` and many libraries do, then does not call it.",
    noncompliantExample:
      "class Settings\n  def method_missing(name, *args)\n    @values.key?(name) ? @values[name] : super\n  end\nend",
    compliantExample:
      "class Settings\n  def method_missing(name, *args)\n    @values.key?(name) ? @values[name] : super\n  end\n\n  def respond_to_missing?(name, include_private = false)\n    @values.key?(name) || super\n  end\nend",
    references: [REF.rubyRespondToMissing],
  }),
  visit(node, ctx) {
    const missing = statementsOf(node).find(isMethod("method_missing"));
    // `private def method_missing` is an argument of a call.
    const hasAnswer = missing && contains(node, isMethod("respond_to_missing?"));

    if (missing && !hasAnswer) {
      ctx.report(missing.childForFieldName("name") ?? missing, "Define respond_to_missing? too, with the same names.");
    }
  },
};
