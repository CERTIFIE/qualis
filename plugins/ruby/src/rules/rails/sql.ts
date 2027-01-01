import type { Node } from "web-tree-sitter";
import { REF } from "../../references.js";
import { type Names, type Rule, WITH_TEMPLATES } from "../../rule.js";
import { namedChildrenOf } from "../../syntax.js";
import {
  callOf,
  constantName,
  isConstantValue,
  isText,
  piecesOf,
  positional,
  unwrap,
  type Piece,
} from "../expressions.js";

/** Query methods of Active Record that put a text in the SQL as it is. */
const CLAUSES = new Set([
  "where",
  "not",
  "rewhere",
  "having",
  "order",
  "reorder",
  "group",
  "regroup",
  "joins",
  "left_joins",
  "left_outer_joins",
  "select",
  "reselect",
  "from",
  "pluck",
  "pick",
  "find_by",
  "find_by!",
  "delete_by",
  "destroy_by",
  "update_all",
]);

/** Methods that run a whole statement. Other libraries use some of the names too: their text must start as SQL. */
const STATEMENTS = new Set([
  "find_by_sql",
  "count_by_sql",
  "execute",
  "exec_query",
  "exec_update",
  "exec_delete",
  "exec_insert",
  "select_all",
  "select_one",
  "select_rows",
  "select_value",
  "select_values",
]);

const SQL_START =
  /^\s*(?:select|insert|update|delete|merge|with|create|alter|drop|truncate|call|explain|grant|revoke|set|refresh|lock)\b/i;
/** Text that places the next inserted expression where SQL expects a data value. */
const VALUE_CONTEXT = /(?:=|<>|!=|<|>|\bin\s*\(|\blike|\bvalues\s*\(|\bbetween|\blimit|\boffset)$/i;

/** Methods whose result is safe in SQL: escaped, a number, or a name that the model gives. */
const SAFE_METHODS =
  /^(?:sanitize_sql\w*|quote|quote_\w+|quoted_\w+|connection_quote|table_name|primary_key|to_i|to_f|to_sql|arel_table|count|size|length|id|ids)$/;

type SqlKind = "value" | "structure";

const isSafeInSql = (node: Node, names: Names) =>
  isConstantValue(node, names) ||
  SAFE_METHODS.test(callOf(unwrap(node)).name ?? "") ||
  ["Integer", "Float"].includes(callOf(unwrap(node)).name ?? "");

/** Whether an inserted expression is a name or a piece of SQL: `#{orders}.id`, `#{total_sql}`, `#{table}`. */
function isSqlName(inserted: Node, next: Piece | undefined): boolean {
  return (
    (next !== undefined && "text" in next && /^[.("`]/.test(next.text)) ||
    /(?:^|_)(?:sql|query|table|tables|column|columns)$/.test(callOf(unwrap(inserted)).name ?? "")
  );
}

/**
 * `value` when variable data is inserted where SQL expects a value (inside '…' or after an operator), `structure` when
 * only names or fragments are inserted, undefined when the text is constant or is not built here.
 */
function classifySql(sql: Node, names: Names): SqlKind | undefined {
  if (!isText(sql, names)) {
    return undefined;
  }

  let before = "";
  let kind: SqlKind | undefined;

  const pieces = piecesOf(sql, names);

  for (const [i, piece] of pieces.entries()) {
    if ("text" in piece) {
      before += piece.text;
      continue;
    }

    if (isSafeInSql(piece.inserted, names)) {
      before += "x";
      continue;
    }

    const insideQuotes = (before.match(/'/g)?.length ?? 0) % 2 === 1;

    if (insideQuotes || (VALUE_CONTEXT.test(before.trimEnd()) && !isSqlName(piece.inserted, pieces[i + 1]))) {
      return "value";
    }

    kind = "structure";
    before += "x";
  }

  return kind;
}

function startsAsSql(sql: Node, names: Names): boolean {
  const [first] = piecesOf(sql, names);

  return first !== undefined && "text" in first && SQL_START.test(first.text);
}

/** The SQL text a call gives to the database. */
function sqlOf(node: Node, names: Names): Node | undefined {
  if (node.type !== "call") {
    return undefined;
  }

  const { receiver, name = "", args } = callOf(node);
  const [first] = positional(args);

  if (!first) {
    return undefined;
  }

  // where(["name = ?", name]): the text is the first of the list.
  const sql = first.type === "array" ? namedChildrenOf(first)[0] : first;

  if (CLAUSES.has(name) || (name === "sql" && constantName(receiver) === "Arel")) {
    return sql;
  }

  return STATEMENTS.has(name) && sql && startsAsSql(sql, names) ? sql : undefined;
}

const REFERENCES = [REF.railsSql, REF.owaspSqli, REF.cwe89];

export const railsNoSqlInjection: Rule = {
  definition: {
    id: "ruby:rails-no-sql-injection",
    name: "Data should not be inserted into the SQL of Active Record",
    languages: WITH_TEMPLATES,
    type: "vulnerability",
    severity: "critical",
    tags: ["rails", "injection", "sql", "cwe-89"],
    enabledByDefault: true,
    effortMinutes: 30,
    description:
      "Reports SQL given to Active Record (`where`, `order`, `joins`, `find_by_sql`, `execute` and similar) when a variable is interpolated or concatenated where SQL expects a value: inside quotes, or after a comparison, `IN (`, `LIKE`, `BETWEEN`, `LIMIT` or `OFFSET`.",
    rationale:
      'Rails escapes the values of hash conditions and of placeholders, not those written into the text: a crafted value changes the query and can read or delete any data. The Rails security guide asks for `where(name: name)` or `where("name = ?", name)` (CWE-89).',
    exceptions:
      "Constants, numbers (`to_i`), `quote`, `sanitize_sql` and the table names of the models are ignored. Names and fragments of SQL are reported by `ruby:rails-dynamic-sql-review`. A text held in a variable is not followed.",
    noncompliantExample: "User.where(\"name = '#{name}'\")",
    compliantExample: 'User.where(name: name)\nUser.where("name LIKE ?", "#{User.sanitize_sql_like(name)}%")',
    references: REFERENCES,
  },
  visit(node, ctx) {
    const sql = sqlOf(node, ctx);

    if (sql && classifySql(sql, ctx) === "value") {
      ctx.report(sql, "Pass this value as a hash condition or a placeholder instead of inserting it into the SQL.");
    }
  },
};

export const railsDynamicSqlReview: Rule = {
  definition: {
    id: "ruby:rails-dynamic-sql-review",
    name: "SQL built at run time should be reviewed",
    languages: WITH_TEMPLATES,
    type: "security-hotspot",
    severity: "major",
    tags: ["rails", "injection", "sql", "cwe-89", "review"],
    enabledByDefault: true,
    effortMinutes: 10,
    description:
      "Reports SQL given to Active Record that inserts variable names or fragments: columns, tables, directions of an order, generated conditions.",
    rationale:
      "A placeholder cannot hold the name of a column or a piece of SQL, so inserting them is sometimes necessary. It is still an injection if a user can influence them (CWE-89): check that each comes from a list of allowed values.",
    exceptions: "Mark a reviewed occurrence with `# qualis-ignore-next-line ruby:rails-dynamic-sql-review -- reason`.",
    noncompliantExample: 'User.order("#{column} #{direction}")',
    compliantExample: "User.order(SORTS.fetch(column, :name) => :desc)",
    references: REFERENCES,
  },
  visit(node, ctx) {
    const sql = sqlOf(node, ctx);

    if (sql && classifySql(sql, ctx) === "structure") {
      ctx.report(
        sql,
        "Review this dynamic SQL: make sure that users cannot influence the inserted names or fragments.",
      );
    }
  },
};
