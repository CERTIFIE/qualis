// Local ESLint rule: the UI shows no text written in the code. Text in JSX and in the attributes a person reads
// (title, aria-label, placeholder, alt) comes from the dictionaries in apps/ui/i18n/messages, through next-intl.

// Words that are the same in every language: names and technical terms.
const ALLOWED = new Set(["Qualis", "CVSS", "CC", "MI", "JSON", "SARIF"]);
const READ_ATTRIBUTES = new Set(["title", "aria-label", "placeholder", "alt", "label"]);
const WORD = /\p{L}{2,}/gu;
// Elements whose text is code (commands, paths), the same in every language.
const CODE_ELEMENTS = new Set(["code", "pre", "kbd", "samp"]);

function insideCode(node) {
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (parent.type === "JSXElement" && parent.openingElement.name.type === "JSXIdentifier" && CODE_ELEMENTS.has(parent.openingElement.name.name)) {
      return true;
    }
  }

  return false;
}

function isText(value) {
  return (value.match(WORD) ?? []).some((word) => !ALLOWED.has(word));
}

const noLiteralText = {
  meta: {
    type: "problem",
    docs: { description: "Text shown in the UI comes from the language dictionaries, not from the code." },
    schema: [],
    messages: {
      text: "Text \"{{text}}\" is written in the code: add a key to i18n/messages/{en,it} and use t(...).",
    },
  },
  create(context) {
    const report = (node, value) => {
      if (isText(value)) {
        context.report({ node, messageId: "text", data: { text: value.trim().slice(0, 40) } });
      }
    };

    return {
      JSXText(node) {
        if (!insideCode(node)) {
          report(node, node.value);
        }
      },
      JSXAttribute(node) {
        const name = node.name.type === "JSXIdentifier" ? node.name.name : "";
        const value = node.value;

        if (!READ_ATTRIBUTES.has(name) || !value) {
          return;
        }

        if (value.type === "Literal" && typeof value.value === "string") {
          report(value, value.value);
        } else if (value.type === "JSXExpressionContainer" && value.expression.type === "Literal" && typeof value.expression.value === "string") {
          report(value, value.expression.value);
        } else if (value.type === "JSXExpressionContainer" && value.expression.type === "TemplateLiteral") {
          report(value, value.expression.quasis.map((q) => q.value.cooked).join(" "));
        }
      },
    };
  },
};

export default noLiteralText;
