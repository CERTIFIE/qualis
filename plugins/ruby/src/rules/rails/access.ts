import type { Node } from "web-tree-sitter";
import { REF } from "../../references.js";
import type { Rule } from "../../rule.js";
import { contains, namedChildrenOf, walk } from "../../syntax.js";
import { define } from "../define.js";
import { callOf, constantName, literalText } from "../expressions.js";

const CHANGES = new Set(["create", "update", "destroy"]);
/** Controllers that somebody uses before signing in. */
const ENTRANCES = /(Session|Registration|Password|Login|Auth|Confirmation|Unlock|Signup|Webhook|Callback|Health)/;

/** The public methods of a class that change data. */
function actionsOf(declaration: Node): string[] {
  const names: string[] = [];

  for (const child of namedChildrenOf(declaration.childForFieldName("body"))) {
    if (child.type === "identifier" && /^(private|protected)$/.test(child.text)) {
      break;
    }

    names.push(...(child.type === "method" ? [child.childForFieldName("name")?.text ?? ""] : []));
  }

  return names.filter((name) => CHANGES.has(name));
}

export const railsMissingAuthorization: Rule = {
  definition: define("rails-missing-authorization", {
    name: "Who can change the data should be reviewed",
    type: "security-hotspot",
    severity: "major",
    tags: ["rails"],
    effortMinutes: 15,
    description:
      "Reports controllers with `create`, `update` or `destroy` when nothing in them, or in the controllers they extend, speaks of a user who signed in.",
    rationale:
      "An action without authorization can be called by anybody who knows its address (CWE-862). Add a `before_action` that asks for a user.",
    exceptions:
      "Controllers that extend one of a gem, those used to sign in, and projects that ask for a user in the routes (`authenticate :user do`) are ignored.",
    noncompliantExample:
      "class OrdersController < ActionController::Base\n  def destroy\n    Order.find(params[:id]).destroy\n  end\nend",
    compliantExample:
      "class OrdersController < ActionController::Base\n  before_action :authenticate_user!\n  def destroy\n    Order.find(params[:id]).destroy\n  end\nend",
    references: [REF.railsCallbacks, REF.cwe862],
  }),
  visit(node, ctx) {
    const name = node.type === "class" ? node.childForFieldName("name") : null;

    if (!name?.text.endsWith("Controller") || ENTRANCES.test(name.text) || actionsOf(node).length === 0) {
      return;
    }

    if (ctx.project.isOpen(name.text)) {
      ctx.report(
        name,
        "Nothing says who can call the actions that change data; add a before_action that asks for a user.",
      );
    }
  },
};

/** `Rails.root.join("public", …)`, `Rails.public_path`, `"public/…"`. */
const isPublic = (node: Node) =>
  (node.type === "string" && /^(\.?\/)?public(\/|$)/.test(literalText(node) ?? "")) ||
  (node.type === "call" && callOf(node).name === "public_path");

const isUpload = (node: Node) => node.type === "call" && /^(original_filename|tempfile)$/.test(callOf(node).name ?? "");

/** An uploader of CarrierWave that accepts any type of file. */
function acceptsAll(declaration: Node): boolean {
  const [base] = namedChildrenOf(declaration.childForFieldName("superclass"));

  return (
    constantName(base) === "CarrierWave::Uploader::Base" &&
    !contains(
      declaration,
      (n) =>
        n.type === "method" &&
        /^(extension|content_type)_(allowlist|whitelist)$/.test(n.childForFieldName("name")?.text ?? ""),
    )
  );
}

export const railsUnrestrictedUpload: Rule = {
  definition: define("rails-unrestricted-upload", {
    name: "Uploaded files should have a known type and stay out of the public folder",
    type: "security-hotspot",
    severity: "major",
    tags: ["rails"],
    effortMinutes: 20,
    description:
      "Reports uploaded files saved in `public`, and CarrierWave uploaders without `extension_allowlist` or `content_type_allowlist`.",
    rationale:
      "A file that everybody can open can be a page with a script, which the site then serves as its own (CWE-434). Accept only the types you need and save the files outside of `public`.",
    noncompliantExample: "class AvatarUploader < CarrierWave::Uploader::Base\n  storage :file\nend",
    compliantExample:
      "class AvatarUploader < CarrierWave::Uploader::Base\n  storage :file\n  def extension_allowlist\n    %w[jpg png]\n  end\nend",
    references: [REF.railsUploads, REF.owaspUpload, REF.cwe434],
  }),
  visit(node, ctx) {
    if (node.type === "class" && acceptsAll(node)) {
      ctx.report(node.childForFieldName("name") ?? node, "List the types of file that this uploader accepts.");
    }

    if (node.type !== "method" || !contains(node, isUpload)) {
      return;
    }

    walk(node, (n) => {
      if (isPublic(n)) {
        ctx.report(n, "These files are saved in a folder served to everybody; save them elsewhere.");
      }
    });
  },
};
