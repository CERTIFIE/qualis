import { describe, expect, it } from "vitest";
import { linesOf } from "./helpers.js";

/** A rule, the lines of the code it reports and the code itself. */
const CASES: [id: string, reported: number[], code: string[]][] = [
  [
    "ignored-result",
    [2, 3, 4, 6, 10, 13],
    [
      "def a(name, list)",
      "  name.strip",
      "  list.uniq if list",
      "  list.each { |x| x.upcase }",
      "  list.map { |x| x.upcase }",
      "  while name do name.chomp end",
      "  name.strip!",
      "  other = list.sort",
      "  if name",
      "    name.squish",
      "    name.downcase",
      "  else",
      "    Sorter.sort; name.reverse; 1",
      "  end",
      "end",
      "def b(x) = x.sort",
    ],
  ],
  [
    "unread-collection",
    [2, 3, 4],
    [
      "def a(rows)",
      "  one = []; one << 1; one.push(2); one = []",
      "  two = {}; two[:a] = 1",
      "  three = Set.new; rows.each { |r| three.add(r) }",
      "  four = []; four << 1; four.each { |x| x }",
      "  five = []; rows.map { |r| five << r }",
      "  six = []; use(six)",
      "  seven = []; x.seven",
      "  eight = Other.new; eight << 1",
      "  nine = []",
      "  nine << 1",
      "end",
      "ten = []; ten << 1; 1",
    ],
  ],
  [
    "unlimited-retry",
    [4, 9],
    [
      "begin",
      "  go",
      "rescue A",
      "  retry",
      "rescue B",
      "  retry if more?",
      "rescue C => e",
      "  log(e)",
      "  retry",
      "rescue D",
      "  return if done; retry",
      "end",
    ],
  ],
  [
    "swapped-arguments",
    [4, 5],
    [
      "def size(width, height = 1) = 1",
      "def compare(left, right) = 1",
      "def add(a, b) = 1",
      "size(height, width)",
      "box.size(@height, other.width)",
      "size(width, height)",
      "size(height, 1)",
      "compare(right, left)",
      "add(b, a)",
    ],
  ],
];

describe("the rules about mistakes in the logic", () => {
  it.each(CASES)("%s reports the lines it should", async (id, reported, code) => {
    expect([...new Set(await linesOf(id, code.join("\n")))]).toEqual(reported);
  });
});
