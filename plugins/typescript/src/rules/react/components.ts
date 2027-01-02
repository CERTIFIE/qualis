// Mistakes in the components of React that the compiler does not see.
import ts from "typescript";
import { REF } from "../../references.js";
import { skipParens } from "../../syntax.js";
import type { Rule, RuleContext } from "../context.js";
import { define } from "../define.js";
import { simpleName } from "../expressions.js";
import { bindingOf } from "../scopes.js";
import { containsNode, methodCall, writtenBy } from "../values.js";
import {
  attributeOf,
  componentAround,
  componentName,
  elementsIn,
  hasSpread,
  openingOf,
  returnedBy,
  valueOf,
  type JsxOpening,
} from "./jsx.js";

const isFunctionValue = (node: ts.Node | undefined): node is ts.ArrowFunction | ts.FunctionExpression =>
  node !== undefined && (ts.isArrowFunction(node) || ts.isFunctionExpression(node));

/** The function that makes the elements of a list: of `rows.map(…)` and of `Array.from(rows, …)`. */
function rowMaker(node: ts.Node): ts.ArrowFunction | ts.FunctionExpression | undefined {
  const call = methodCall(node);

  if (!call) {
    return undefined;
  }

  const isFrom = call.name === "from" && simpleName(call.object) === "Array";
  const maker = call.name === "map" || call.name === "flatMap" ? call.args[0] : isFrom && call.args[1];

  return maker && isFunctionValue(maker) ? maker : undefined;
}

export const missingListKey: Rule = {
  definition: define("missing-list-key", {
    equivalents: { eslint: ["react/jsx-key"] },
    name: "The elements of a list should have a key",
    type: "bug",
    severity: "major",
    tags: ["react"],
    effortMinutes: 5,
    description: "Reports elements made by `map()` or written in an array without the `key` attribute.",
    rationale:
      "Without keys React tells the elements apart by their position. When one is added or removed in the middle, the others get the state of their neighbour: a text typed in a field moves to another row.",
    noncompliantExample: "const list = <ul>{rows.map((row) => <li>{row.name}</li>)}</ul>;",
    compliantExample: "const list = <ul>{rows.map((row) => <li key={row.id}>{row.name}</li>)}</ul>;",
    references: [REF.reactKeys],
  }),
  visit(node, ctx) {
    const maker = rowMaker(node);
    const isInJsx = ts.isArrayLiteralExpression(node) && ts.isJsxExpression(node.parent);
    const values = maker ? returnedBy(maker) : isInJsx && node.elements;

    for (const element of (values || []).flatMap(elementsIn)) {
      const opening = ts.isJsxFragment(element) ? undefined : openingOf(element);

      if (!opening) {
        ctx.report(element, "Give this element a key; a fragment needs <Fragment key={…}>.");
      } else if (!hasSpread(opening) && !attributeOf(opening, "key")) {
        ctx.report(opening, "Give this element a key that says which row it is.");
      }
    }
  },
};

/** Whether a key is made only with the position: `index`, `` `row-${index}` ``, `String(index)`. */
function isPosition(key: ts.Expression, index: string): boolean {
  const names: string[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isIdentifier(node)) {
      names.push(node.text);
    }

    ts.forEachChild(node, visit);
  };

  visit(key);

  return names.includes(index) && names.every((name) => name === index || name === "String" || name === "toString");
}

export const indexAsKey: Rule = {
  definition: define("index-as-key", {
    equivalents: { eslint: ["react/no-array-index-key"] },
    name: "The position should not be the key of an element",
    type: "code-smell",
    severity: "minor",
    tags: ["react"],
    effortMinutes: 10,
    description: "Reports elements of a list whose `key` is their index.",
    rationale:
      "The index is what React already uses without a key: when the order changes, the state of a row goes to another one. It is right only for a list that never changes.",
    noncompliantExample: "const list = <ul>{rows.map((row, index) => <li key={index}>{row.name}</li>)}</ul>;",
    compliantExample: "const list = <ul>{rows.map((row) => <li key={row.id}>{row.name}</li>)}</ul>;",
    references: [REF.reactKeys],
  }),
  visit(node, ctx) {
    const maker = rowMaker(node);
    const index = maker?.parameters[1]?.name;

    if (!maker || !index || !ts.isIdentifier(index)) {
      return;
    }

    for (const element of returnedBy(maker).flatMap(elementsIn)) {
      const key = ts.isJsxFragment(element) ? undefined : attributeOf(openingOf(element), "key");
      const value = valueOf(key);

      if (key && value && isPosition(value, index.text)) {
        ctx.report(key, "Use something of the row as its key: its index changes when the order does.");
      }
    }
  },
};

const ARRAY_CHANGES = new Set("push pop shift unshift splice sort reverse fill copyWithin".split(" "));
const COLLECTION_CHANGES = new Set("set add delete clear".split(" "));

/** The value at the start of `state.a[0].b`. */
function rootOf(node: ts.Expression): ts.Expression {
  const e = skipParens(node);

  return ts.isPropertyAccessExpression(e) || ts.isElementAccessExpression(e) || ts.isNonNullExpression(e)
    ? rootOf(e.expression)
    : e;
}

/** The first value `useState()` or `useReducer()` gives, when a name is that. */
function stateHook(name: ts.Identifier, ctx: RuleContext): ts.CallExpression | undefined {
  const binding = bindingOf(name, ctx);
  const pattern = binding && ts.isBindingElement(binding) ? binding.parent : undefined;
  const source = pattern && ts.isVariableDeclaration(pattern.parent) ? pattern.parent.initializer : undefined;
  const isFirst = pattern !== undefined && ts.isArrayBindingPattern(pattern) && pattern.elements[0] === binding;

  return isFirst &&
    source &&
    ts.isCallExpression(source) &&
    /^use(State|Reducer)$/.test(simpleName(source.expression) ?? "")
    ? source
    : undefined;
}

const isNewCollection = (hook: ts.CallExpression) =>
  containsNode(hook, (n) => ts.isNewExpression(n) && /^(Map|Set)$/.test(simpleName(n.expression) ?? ""));

/** `this.state`, in a class. */
const isClassState = (node: ts.Expression): boolean => {
  const e = skipParens(node);

  return (
    ts.isPropertyAccessExpression(e) &&
    (e.expression.kind === ts.SyntaxKind.ThisKeyword ? e.name.text === "state" : isClassState(e.expression))
  );
};

/** What a node changes in place: the object of `a.b = 1`, of `a.push(1)` and of `delete a.b`. */
function changedBy(node: ts.Node): { target: ts.Expression; method?: string } | undefined {
  const call = methodCall(node);

  if (call) {
    return ARRAY_CHANGES.has(call.name) || COLLECTION_CHANGES.has(call.name)
      ? { target: call.object, method: call.name }
      : undefined;
  }

  const written = ts.isDeleteExpression(node) ? node.expression : writtenBy(node);

  return written && !ts.isIdentifier(skipParens(written)) ? { target: written } : undefined;
}

function changesState(node: ts.Node, ctx: RuleContext): boolean {
  const { target, method } = changedBy(node) ?? {};

  if (!target) {
    return false;
  }

  const root = rootOf(target);
  const isCollection = method !== undefined && COLLECTION_CHANGES.has(method);

  if (ts.isIdentifier(root)) {
    const hook = stateHook(root, ctx);

    return hook !== undefined && (!isCollection || isNewCollection(hook));
  }

  const component = ts.findAncestor(node, ts.isClassLike)?.heritageClauses?.[0]?.types[0]?.expression;
  const isComponent = component !== undefined && /^(Pure)?Component$/.test(simpleName(component) ?? "");

  return isComponent && !isCollection && isClassState(target) && !ts.findAncestor(node, ts.isConstructorDeclaration);
}

export const directStateChange: Rule = {
  definition: define("direct-state-change", {
    equivalents: { eslint: ["react/no-direct-mutation-state"] },
    name: "The state of a component should not be changed in place",
    type: "bug",
    severity: "major",
    tags: ["react"],
    effortMinutes: 10,
    description:
      "Reports assignments and methods such as `push()` and `sort()` on the value of `useState()`, of `useReducer()` or of `this.state`.",
    rationale:
      "React does not see the change: the page keeps showing the old value, or changes later when something else updates it. Give a new object to the function that sets the state.",
    noncompliantExample:
      "function List() { const [rows, setRows] = useState([]); const add = (row) => { rows.push(row); setRows(rows); }; return <Form onAdd={add} />; }",
    compliantExample:
      "function List() { const [rows, setRows] = useState([]); const add = (row) => { setRows([...rows, row]); }; return <Form onAdd={add} />; }",
    references: [REF.reactState],
  }),
  visit(node, ctx) {
    if (changesState(node, ctx)) {
      ctx.report(node, "React does not see this change; give a new value to the function that sets the state.");
    }
  },
};

export const nestedComponent: Rule = {
  definition: define("nested-component", {
    equivalents: { eslint: ["react/no-unstable-nested-components"] },
    name: "A component should not be defined inside another one",
    type: "bug",
    severity: "major",
    tags: ["react"],
    effortMinutes: 15,
    description: "Reports components declared in the body of a component or of a hook.",
    rationale:
      "At every render the inner component is a new one, so React throws away what it had shown: the fields lose the focus and what was typed, and the effects run again.",
    noncompliantExample: "function Page() { function Row() { return <li>Row</li>; } return <ul><Row /></ul>; }",
    compliantExample: "function Row() { return <li>Row</li>; }\nfunction Page() { return <ul><Row /></ul>; }",
    references: [REF.reactNested],
  }),
  visit(node, ctx) {
    const name = componentName(node);

    if (name && componentAround(node)) {
      ctx.report(name, "Move this component out: here it is a new one at every render, and loses its state.");
    }
  },
};

/** The types of what React does not show. */
const EMPTY_TYPES = ts.TypeFlags.Undefined | ts.TypeFlags.Null | ts.TypeFlags.BooleanLike;

/** Whether an expression is a number: a length, or what the type checker says is one. */
function isNumber(node: ts.Expression, { checker }: RuleContext): boolean {
  const e = skipParens(node);

  if (ts.isPropertyAccessExpression(e) && /^(length|size)$/.test(e.name.text)) {
    return true;
  }

  const type =
    checker && (ts.isIdentifier(e) || ts.isPropertyAccessExpression(e)) ? checker.getTypeAtLocation(e) : undefined;
  const types = (type?.isUnion() ? type.types : [type]).filter((t) => t !== undefined && (t.flags & EMPTY_TYPES) === 0);

  // What can also be a text or an element, such as `children`, is there to be shown: its 0 is meant.
  return types.length > 0 && types.every((t) => t !== undefined && (t.flags & ts.TypeFlags.NumberLike) !== 0);
}

/** The values that decide an `&&`: `a` and `b` of `a && b && <X />`. */
function operandsOf(node: ts.Expression): ts.Expression[] {
  const e = skipParens(node);
  const isAnd = ts.isBinaryExpression(e) && e.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken;

  return isAnd ? [...operandsOf(e.left), ...operandsOf(e.right)] : [e];
}

export const shownZero: Rule = {
  definition: define("shown-zero", {
    equivalents: { eslint: ["react/jsx-no-leaked-render"] },
    name: "A number should not decide whether an element is shown",
    type: "bug",
    severity: "minor",
    tags: ["react"],
    effortMinutes: 2,
    description: "Reports `{list.length && <List />}` and the other elements that a number shows or hides.",
    rationale:
      "When the number is 0 the expression is 0, and React writes it in the page: instead of nothing, the user sees a zero.",
    noncompliantExample: "const page = <main>{rows.length && <ul>{rows}</ul>}</main>;",
    compliantExample: "const page = <main>{rows.length > 0 && <ul>{rows}</ul>}</main>;",
    references: [REF.reactConditional],
  }),
  visit(node, ctx) {
    const e = ts.isJsxExpression(node) && !ts.isJsxAttribute(node.parent) ? node.expression : undefined;
    const operands = e ? operandsOf(e) : [];
    const last = operands.at(-1);

    if (!last || operands.length < 2 || elementsIn(last).length === 0) {
      return;
    }

    for (const operand of operands.slice(0, -1).filter((o) => isNumber(o, ctx))) {
      ctx.report(operand, "When this is 0 the page shows a zero; compare it with > 0.");
    }
  },
};

/** An object, an array or a function written there: a new one at every render. */
function isNewValue(node: ts.Expression | undefined, ctx: RuleContext, depth = 0): boolean {
  const e = node && skipParens(node);

  if (e && ts.isIdentifier(e) && depth === 0) {
    const declaration = bindingOf(e, ctx);
    const isLocal =
      declaration !== undefined && ts.isVariableDeclaration(declaration) && componentAround(declaration) !== undefined;

    return isLocal && isNewValue(declaration.initializer, ctx, 1);
  }

  return e !== undefined && (ts.isObjectLiteralExpression(e) || ts.isArrayLiteralExpression(e) || isFunctionValue(e));
}

/** `<Theme.Provider>`, and `<ThemeContext>` from React 19. */
const isProvider = (opening: JsxOpening) => /(\.Provider|Context)$/.test(opening.tagName.getText());

export const newContextValue: Rule = {
  definition: define("new-context-value", {
    equivalents: { eslint: ["react/jsx-no-constructed-context-values"] },
    name: "The value of a context should not be a new object at every render",
    type: "code-smell",
    severity: "minor",
    tags: ["react", "performance"],
    effortMinutes: 10,
    description:
      "Reports providers of a context whose `value` is an object, an array or a function made in the component.",
    rationale:
      "React compares the value with the previous one: a new object is always different, so every component that uses the context renders again. Keep the object with `useMemo()`.",
    noncompliantExample:
      "function App({ user, children }) { return <Session.Provider value={{ user }}>{children}</Session.Provider>; }",
    compliantExample:
      "function App({ user, children }) { const value = useMemo(() => ({ user }), [user]); return <Session.Provider value={value}>{children}</Session.Provider>; }",
    references: [REF.reactContext],
  }),
  visit(node, ctx) {
    const isOpening = ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node);
    const value = isOpening && isProvider(node) ? attributeOf(node, "value") : undefined;

    if (value && componentAround(node) && isNewValue(valueOf(value), ctx)) {
      ctx.report(value, "Keep this value with useMemo(): a new one renders again everything that uses the context.");
    }
  },
};
