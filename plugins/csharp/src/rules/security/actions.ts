// What the actions of a controller accept, and from whom; and the files of an archive.
import type { Node } from "web-tree-sitter";
import { REF } from "../../references.js";
import type { Rule, RuleContext } from "../../rule.js";
import { childrenOf, contains, namedChildrenOf } from "../../syntax.js";
import { define } from "../define.js";
import { args, invocation, simpleName } from "../expressions.js";
import { openedPath } from "./injection.js";
import {
  attributeName,
  attributesOf,
  bare,
  classOf,
  isAction,
  isDeclaredAs,
  memberOf,
  nameOf,
  scopeOf,
  valuesOf,
} from "./request.js";

const CHANGES = /^Http(Post|Put|Patch|Delete)$/;
const DECIDES = /Authoriz|Anonymous|Permission|ApiKey|Policy|Scope|Role/i;
/** Actions that somebody uses before signing in. */
const ENTRANCES = /log_?(in|out)|sign_?(in|up|out)|register|forgot|reset|refresh|token|webhook|callback/i;

const isGuarded = (declaration: Node) => attributesOf(declaration).some((a) => DECIDES.test(attributeName(a)));

/** A controller that extends one of ASP.NET: another base class can hold the attribute. */
function extendsFramework(declaration: Node): boolean {
  const [base] = namedChildrenOf(childrenOf(declaration).find((c) => c.type === "base_list"));

  return !base || /^Controller(Base)?$/.test(simpleName(base) ?? "");
}

export const missingAuthorization: Rule = {
  definition: define("missing-authorization", {
    name: "Who can change the data should be reviewed",
    type: "security-hotspot",
    severity: "major",
    effortMinutes: 15,
    description:
      "Reports actions that answer to POST, PUT, PATCH or DELETE when nothing says who can call them: no `[Authorize]`, `[AllowAnonymous]` or similar attribute on the action or on its controller.",
    rationale:
      "An action without authorization can be called by anybody who knows its address (CWE-862). Add `[Authorize]`, or `[AllowAnonymous]` to say that it is open on purpose.",
    exceptions:
      "Projects that ask for a user everywhere (`RequireAuthorization()`, a fallback policy, `AuthorizeFilter`), controllers with a base class of the project and actions to sign in are ignored.",
    noncompliantExample:
      "public class OrdersController : ControllerBase { [HttpDelete] public IActionResult Delete(int id) { return Ok(); } }",
    compliantExample:
      "[Authorize] public class OrdersController : ControllerBase { [HttpDelete] public IActionResult Delete(int id) { return Ok(); } }",
    references: [REF.aspAuthorization, REF.cwe862],
  }),
  visit(node, ctx) {
    const owner = classOf(node);
    const name = node.childForFieldName("name");

    if (ctx.project.isGuarded || !owner || !name || !isAction(node) || ENTRANCES.test(name.text)) {
      return;
    }

    const changes = attributesOf(node).some((a) => CHANGES.test(attributeName(a)));

    if (changes && extendsFramework(owner) && !isGuarded(node) && !isGuarded(owner)) {
      ctx.report(name, "Nothing says who can call this action; add [Authorize], or [AllowAnonymous] if it is open.");
    }
  },
};

export const overposting: Rule = {
  definition: define("overposting", {
    name: "An action should not fill an entity of the database from the request",
    type: "vulnerability",
    severity: "major",
    effortMinutes: 30,
    description:
      "Reports actions that change data and take as a parameter a class that is a `DbSet` of the project, without `[Bind]`.",
    rationale:
      "The client can also send the fields that the form does not show, such as the role or the price, and they are saved (CWE-915). Receive a class that has only the fields to change.",
    noncompliantExample:
      "public class Shop : DbContext { public DbSet<User> Users { get; set; } }\npublic class UsersController : Controller { [HttpPost] public IActionResult Edit(User user) { return Ok(); } }",
    compliantExample:
      "public class Shop : DbContext { public DbSet<User> Users { get; set; } }\npublic class UsersController : Controller { [HttpPost] public IActionResult Edit(UserInput user) { return Ok(); } }",
    references: [REF.aspOverposting, REF.cwe915],
  }),
  visit(node, ctx) {
    if (!isAction(node) || !attributesOf(node).some((a) => /^Http(Post|Put|Patch)$/.test(attributeName(a)))) {
      return;
    }

    for (const parameter of namedChildrenOf(node.childForFieldName("parameters"))) {
      const type = parameter.childForFieldName("type")?.text.replace("?", "") ?? "";

      if (ctx.project.entities.has(type) && !attributesOf(parameter).some((a) => attributeName(a) === "Bind")) {
        ctx.report(
          parameter,
          `The client can fill every field of ${type}; receive a class with only the ones to change.`,
        );
      }
    }
  },
};

/** `entry.FullName`: the path a file has inside an archive. */
const isEntryPath = (node: Node) => {
  const member = memberOf(node);

  return (
    member !== undefined &&
    /^(FullName|Key)$/.test(member.name) &&
    (/entry$/i.test(nameOf(member.object)) || isDeclaredAs(member.object, "ZipArchiveEntry"))
  );
};

const LOOKS = /^(StartsWith|GetFileName|GetRelativePath|Contains)$/;

/** Whether a path holds the name of an entry, also through a variable of the method. */
function holdsEntry(path: Node, scope: Node): boolean {
  const e = bare(path);
  const values = e.type === "identifier" ? valuesOf(e.text, scope) : [];

  return [e, ...values].some((value) => contains(value, isEntryPath));
}

function writtenPath(node: Node): Node | undefined {
  const isExtraction = node.type === "invocation_expression" && invocation(node).name === "ExtractToFile";

  // As an extension (`entry.ExtractToFile(path)`) or as a static method (`ExtractToFile(entry, path)`).
  return isExtraction ? args(node).find((arg) => !/entry$/i.test(nameOf(bare(arg)))) : openedPath(node);
}

const looksAtPath = (scope: Node) =>
  contains(scope, (n) => n.type === "invocation_expression" && LOOKS.test(invocation(n).name ?? ""));

export const archivePath: Rule = {
  definition: define("archive-path", {
    equivalents: { dotnet: ["CA5389"] },
    name: "The paths of an archive should be checked before writing",
    type: "vulnerability",
    severity: "critical",
    effortMinutes: 20,
    description: "Reports files written with the name of an entry of an archive in a function that does not check it.",
    rationale:
      "An entry called `../../.ssh/authorized_keys` leaves the folder and replaces a file of the machine (CWE-22). Resolve the path and check that it starts with the folder.",
    noncompliantExample:
      "void Extract(ZipArchive zip) { foreach (var entry in zip.Entries) { entry.ExtractToFile(Path.Combine(folder, entry.FullName)); } }",
    compliantExample: "void Extract(ZipArchive zip) { zip.ExtractToDirectory(folder); }",
    references: [REF.owaspPathTraversal, REF.cwe22],
  }),
  visit(node, ctx: RuleContext) {
    const path = writtenPath(node);
    const scope = path && scopeOf(path, ctx);

    if (path && scope && holdsEntry(path, scope) && !looksAtPath(scope)) {
      ctx.report(path, "An entry can have a path such as ../../file; check that this one stays in the folder.");
    }
  },
};
