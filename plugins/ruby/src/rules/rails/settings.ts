import { REF } from "../../references.js";
import { LANGUAGES, type Rule } from "../../rule.js";
import { callOf, constantName } from "../expressions.js";

export const railsNoDisabledSsl: Rule = {
  definition: {
    id: "ruby:rails-no-disabled-ssl",
    name: "HTTPS should not be turned off",
    languages: LANGUAGES,
    type: "vulnerability",
    severity: "major",
    tags: ["rails", "tls", "cwe-319"],
    enabledByDefault: true,
    effortMinutes: 15,
    description: "Reports `config.force_ssl = false` outside the development and test environments.",
    rationale:
      "Over HTTP the session cookie and the data travel in clear, and whoever is on the network can read them (CWE-319). `force_ssl` redirects to HTTPS, marks the cookies as secure and sends the Strict-Transport-Security header.",
    noncompliantExample: "config.force_ssl = false",
    compliantExample: "config.force_ssl = true",
    references: [REF.railsHsts, REF.cwe319],
  },
  visit(node, ctx) {
    const left = node.type === "assignment" ? node.childForFieldName("left") : null;
    const isOff = left?.type === "call" && callOf(left).name === "force_ssl";

    if (
      isOff &&
      node.childForFieldName("right")?.type === "false" &&
      !/(?:^|\/)environments\/(?:development|test)\.rb$/.test(ctx.path)
    ) {
      ctx.report(node, "Set force_ssl to true, or remove this line if a proxy already forces HTTPS.");
    }
  },
};

const CLOCKS: Readonly<Record<string, string>> = { Time: "now", DateTime: "now", Date: "today" };
/** What makes the zone irrelevant: an instant as a number or in UTC. */
const ZONELESS = new Set(["utc", "getutc", "to_i", "to_f", "in_time_zone", "zone"]);

export const railsUseTimeZone: Rule = {
  definition: {
    id: "ruby:rails-use-time-zone",
    name: "Dates and times should use the time zone of the application",
    languages: LANGUAGES,
    type: "bug",
    severity: "minor",
    tags: ["rails", "time-zone"],
    enabledByDefault: false,
    effortMinutes: 5,
    description: "Reports `Time.now`, `DateTime.now` and `Date.today`.",
    rationale:
      "They use the time zone of the server, not the one of `config.time_zone`: around midnight `Date.today` and `Date.current` are different days, and the result changes with the machine. `Time.current` and `Date.current` use the zone of the application.",
    exceptions: "`Time.now.utc`, `Time.now.to_i` and similar, which do not depend on the zone, are ignored.",
    noncompliantExample: "invoice.due_on = Date.today + 30",
    compliantExample: "invoice.due_on = Date.current + 30",
    references: [REF.railsTimeCurrent],
  },
  visit(node, ctx) {
    if (node.type !== "call") {
      return;
    }

    const { receiver, name } = callOf(node);
    const owner = constantName(receiver) ?? "";
    const next = node.parent?.type === "call" ? callOf(node.parent) : undefined;
    const isZoneless = next?.receiver?.id === node.id && ZONELESS.has(next.name ?? "");

    if (Object.hasOwn(CLOCKS, owner) && CLOCKS[owner] === name && !isZoneless) {
      ctx.report(node, `Use ${owner === "Date" ? "Date" : "Time"}.current, which follows the zone of the application.`);
    }
  },
};
