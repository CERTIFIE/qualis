import type { Node } from "web-tree-sitter";
import { REF } from "../../references.js";
import { LANGUAGES, type Rule, WITH_TEMPLATES } from "../../rule.js";
import {
  callOf,
  constantName,
  insertedInto,
  isBuiltFromInput,
  isConstantValue,
  isText,
  isUserInput,
  option,
  positional,
} from "../expressions.js";

export const railsNoMassAssignment: Rule = {
  definition: {
    id: "ruby:rails-no-mass-assignment",
    name: "Parameters should be permitted one by one",
    languages: LANGUAGES,
    type: "vulnerability",
    severity: "major",
    tags: ["rails", "cwe-915"],
    enabledByDefault: true,
    effortMinutes: 20,
    description: "Reports `permit!`, which allows every parameter of the request.",
    rationale:
      "With `permit!` a request can set any attribute of the model, also those the form does not show, such as `admin` or `user_id`. MITRE describes the weakness, known as mass assignment, as CWE-915.",
    noncompliantExample: "user.update(params[:user].permit!)",
    compliantExample: "user.update(params.require(:user).permit(:name, :email))",
    references: [REF.railsPermitAll, REF.cwe915],
  },
  visit(node, ctx) {
    const method = node.type === "call" ? node.childForFieldName("method") : null;

    if (method?.text === "permit!") {
      ctx.report(method, "List the parameters to accept with permit(:name, …) instead of permit!.");
    }
  },
};

const SKIPS = new Set(["skip_before_action", "skip_before_filter"]);

/** Whether a controller or the configuration turns the protection from forged requests off. */
function disablesForgeryProtection(node: Node, path: string): boolean {
  if (node.type === "assignment") {
    const left = node.childForFieldName("left");

    return (
      left?.type === "call" &&
      callOf(left).name === "allow_forgery_protection" &&
      node.childForFieldName("right")?.type === "false" &&
      !/(?:^|\/)test\.rb$/.test(path)
    );
  }

  const { receiver, name, args } = callOf(node);

  // The name of a call is an identifier of its own: only the call counts.
  const isCall = node.type === "call" || (node.type === "identifier" && node.parent?.type !== "call");

  if (receiver !== null || !isCall) {
    return false;
  }

  return (
    name === "skip_forgery_protection" ||
    (SKIPS.has(name ?? "") && args.some((arg) => arg.text === ":verify_authenticity_token"))
  );
}

export const railsNoCsrfBypass: Rule = {
  definition: {
    id: "ruby:rails-no-csrf-bypass",
    name: "Turning off the protection from forged requests should be reviewed",
    languages: LANGUAGES,
    type: "security-hotspot",
    severity: "major",
    tags: ["rails", "csrf", "cwe-352"],
    enabledByDefault: true,
    effortMinutes: 15,
    description:
      "Reports `skip_forgery_protection`, `skip_before_action :verify_authenticity_token` and `allow_forgery_protection = false` outside the test environment.",
    rationale:
      "Without the authenticity token another site can make the browser of a signed-in user send requests that change data (CWE-352).",
    exceptions:
      "An API or a webhook that does not use the cookies of the browser to recognise who calls does not need the token: this is why the rule reports a hotspot to review.",
    noncompliantExample:
      "class OrdersController < ApplicationController\n  skip_before_action :verify_authenticity_token\nend",
    compliantExample: "class OrdersController < ApplicationController\n  protect_from_forgery with: :exception\nend",
    references: [REF.railsCsrf, REF.railsSkipForgery, REF.cwe352],
  },
  visit(node, ctx) {
    if (disablesForgeryProtection(node, ctx.path)) {
      ctx.report(node, "Check that these actions do not rely on the session cookie; otherwise keep the protection.");
    }
  },
};

export const railsNoOpenRedirect: Rule = {
  definition: {
    id: "ruby:rails-no-open-redirect",
    name: "Redirects should not go where the request says",
    languages: LANGUAGES,
    type: "vulnerability",
    severity: "major",
    tags: ["rails", "redirect", "cwe-601"],
    enabledByDefault: true,
    effortMinutes: 20,
    description: "Reports `redirect_to` and `redirect_back_or_to` when the address is a request parameter.",
    rationale:
      "A link to your site that leads to another one is a tool for phishing (CWE-601). Recent versions of Rails refuse other hosts, unless the application turns that off or passes `allow_other_host: true`; the Rails security guide asks to check the address against a list.",
    exceptions: "Calls with `allow_other_host: false` and addresses checked with `url_from` are ignored.",
    noncompliantExample: "redirect_to params[:return_to]",
    compliantExample: "redirect_to url_from(params[:return_to]) || root_path",
    references: [REF.railsRedirection, REF.railsRedirectTo, REF.cwe601],
  },
  visit(node, ctx) {
    const { name, args } = node.type === "call" ? callOf(node) : { name: undefined, args: [] };
    const [address] = positional(args);

    if (!address || !["redirect_to", "redirect_back_or_to"].includes(name ?? "")) {
      return;
    }

    const [start] = isText(address, ctx) ? insertedInto(address, ctx) : [address];
    // "/orders/#{params[:id]}" stays on the site; "#{params[:url]}" does not.
    const leads = start !== undefined && isUserInput(start) && (start.id === address.id || startsWith(address, start));

    if (leads && option(args, "allow_other_host")?.type !== "false") {
      ctx.report(address, "Check this address with url_from or against a list before redirecting to it.");
    }
  },
};

/** Whether a text starts with an inserted expression. */
const startsWith = (text: Node, inserted: Node) => inserted.startIndex - text.startIndex <= '"#{'.length;

const TEMPLATE_OPTIONS = ["template", "partial", "action", "file", "layout"];

export const railsNoDynamicRender: Rule = {
  definition: {
    id: "ruby:rails-no-dynamic-render",
    name: "Requests should not choose the template to render",
    languages: WITH_TEMPLATES,
    type: "vulnerability",
    severity: "critical",
    tags: ["rails", "path-traversal", "cwe-22", "cwe-95"],
    enabledByDefault: true,
    effortMinutes: 20,
    description:
      "Reports `render` when a request parameter is, or is part of, the name of the template, partial, layout or file, and `render inline:` with a text that is not constant.",
    rationale:
      "A request that chooses the template can show pages it should not, or files of the server with `file:` (CWE-22). `inline:` runs its text as ERB, so a value inserted there is Ruby code (CWE-95). The Rails guide warns about both.",
    noncompliantExample: "render params[:page]",
    compliantExample: "render PAGES.fetch(params[:page], 'home')",
    references: [REF.railsRenderFile, REF.railsRenderInline, REF.cwe22, REF.cwe95],
  },
  visit(node, ctx) {
    const { receiver, name, args } = node.type === "call" ? callOf(node) : { receiver: null, name: "", args: [] };

    if (receiver !== null || !["render", "render_to_string"].includes(name ?? "")) {
      return;
    }

    const names = [positional(args)[0], ...TEMPLATE_OPTIONS.map((key) => option(args, key))];
    const inline = option(args, "inline");

    for (const template of names) {
      if (template && isBuiltFromInput(template, ctx)) {
        ctx.report(template, "Choose the template from a list instead of taking its name from the request.");
      }
    }

    if (inline && !isConstantValue(inline, ctx)) {
      ctx.report(inline, "Move this to a template: a value inserted into inline ERB runs as code.");
    }
  },
};

export const railsNoUnsafeReflection: Rule = {
  definition: {
    id: "ruby:rails-no-unsafe-reflection",
    name: "Requests should not choose the class or the method to use",
    languages: LANGUAGES,
    type: "vulnerability",
    severity: "critical",
    tags: ["rails", "cwe-470"],
    enabledByDefault: true,
    effortMinutes: 30,
    description:
      "Reports `constantize`, `safe_constantize`, `const_get`, `send`, `public_send` and `__send__` when the name comes from a request parameter.",
    rationale:
      "Whoever writes the name chooses which code of the application and of its gems runs (CWE-470). The Ruby security guide says never to call `send` with a name that a user supplies. A hash from the accepted values to the classes does the same safely.",
    noncompliantExample: "report = params[:type].constantize.new",
    compliantExample: 'REPORTS = { "sales" => SalesReport }.freeze\nreport = REPORTS.fetch(params[:type]).new',
    references: [REF.rubySend, REF.railsConstantize, REF.cwe470],
  },
  visit(node, ctx) {
    if (node.type !== "call") {
      return;
    }

    const { receiver, name = "", args } = callOf(node);
    const byName = ["const_get", "send", "public_send", "__send__"].includes(name) ? args[0] : undefined;
    const source = ["constantize", "safe_constantize"].includes(name) ? receiver : byName;

    if (source && isBuiltFromInput(source, ctx)) {
      ctx.report(node, "Look this name up in a list of allowed values instead of taking it from the request.");
    }
  },
};

const FILE_CLASSES = new Set(["File", "IO", "Dir", "FileUtils", "Pathname"]);
const FILE_METHODS = new Set([
  "open",
  "new",
  "read",
  "binread",
  "readlines",
  "foreach",
  "write",
  "binwrite",
  "delete",
  "unlink",
  "rm",
  "rm_f",
  "rm_rf",
  "cp",
  "mv",
  "glob",
  "entries",
  "children",
]);

export const railsNoPathTraversal: Rule = {
  definition: {
    id: "ruby:rails-no-path-traversal",
    name: "Requests should not choose the files to read or write",
    languages: LANGUAGES,
    type: "vulnerability",
    severity: "critical",
    tags: ["rails", "path-traversal", "cwe-22"],
    enabledByDefault: true,
    effortMinutes: 30,
    description:
      "Reports `send_file` and the methods of `File`, `IO`, `Dir`, `Pathname` and `FileUtils` when a request parameter is, or is part of, the path.",
    rationale:
      "A parameter with `../` in it leaves the folder it was meant for and reaches the configuration, the keys or the code (CWE-22). The Rails security guide asks to check that the file is in the expected folder, or to keep the names in the database.",
    exceptions: "`File.basename(params[:name])`, which drops the folders, is accepted.",
    noncompliantExample: 'send_file "/var/app/invoices/#{params[:name]}"',
    compliantExample: "send_file current_user.invoices.find(params[:id]).path",
    references: [REF.railsDownloads, REF.cwe22],
  },
  visit(node, ctx) {
    if (node.type !== "call") {
      return;
    }

    const { receiver, name = "", args } = callOf(node);
    const isFile =
      (receiver === null && name === "send_file") ||
      (FILE_CLASSES.has(constantName(receiver) ?? "") && FILE_METHODS.has(name));
    const path = isFile ? args.find((arg) => isBuiltFromInput(arg, ctx)) : undefined;

    // File.write(path, params[:text]): what is written is not the path.
    if (path && (args[0]?.id === path.id || ["cp", "mv"].includes(name))) {
      ctx.report(path, "Do not build this path from the request; look the file up or keep only its File.basename.");
    }
  },
};
