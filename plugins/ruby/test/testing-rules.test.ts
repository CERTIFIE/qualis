import { describe, expect, it } from "vitest";
import { linesOf } from "./helpers.js";

/** A rule, the lines of the code it reports and the code itself. */
const CASES: [id: string, reported: number[], code: string[]][] = [
  [
    "focused-test",
    [1, 2, 3, 4, 5],
    [
      "fit('a') { expect(1).to eq(1) }",
      "RSpec.describe(A, :focus) { }",
      "fdescribe('b') { }",
      "it('c', focus: true) { expect(1).to eq(1) }",
      "class T < Minitest::Test; focus; def test_a; assert x; end; end",
      "it('d') { expect(1).to eq(1) }; feature('e') { }; it('f', focus: false) { expect(1).to eq(1) }; list.fit(1) { }",
    ],
  ],
  [
    "skipped-test",
    [1, 2, 3, 4, 5],
    [
      "xit('a') { expect(1).to eq(1) }",
      "xdescribe('b') { }",
      "it('c', skip: 'slow') { expect(1).to eq(1) }",
      "it('d') { skip; expect(1).to eq(1) }",
      "def test_e; skip 'later'; assert x; end",
      "it('f') { skip if windows?; expect(1).to eq(1) }; def go; skip; end; it('g') { list.skip; assert x }",
    ],
  ],
  [
    "test-without-check",
    [4, 5, 6],
    [
      "def same(a) = expect(a).to(eq(1))",
      "def twice(a); same(a); end",
      "def helper; 1; end",
      "it('a') { start }",
      "def test_b; start; end",
      "test('c') { helper }",
      "it('d') { twice(1) }; it { is_expected.to be_valid }; it('e') { a.must_equal 1 }; def test_f; assert_equal 1, x; end",
      "it('does not raise') { start }; it('g'); def other; start; end; it('h') { skip; start }; describe('i') { start }",
      "it('j') { find('a').click }",
    ],
  ],
  [
    "unfinished-check",
    [1, 2, 3],
    [
      "it('a') { expect(a) }",
      "it('b') { expect(a == 1); start }",
      "it('c') { expect(a).to }",
      "it('d') { expect(a).to eq(1); expect { a }.to raise_error(B); check(expect(a)) }",
    ],
  ],
  [
    "duplicate-test-name",
    [3, 7],
    [
      "describe('a') do",
      "  it('b') { expect(1).to eq(1) }",
      "  it('b') { expect(2).to eq(2) }",
      "  context('c') { it('b') { expect(3).to eq(3) } }",
      "end",
      "test('d') { assert x }",
      "test('d') { assert y }; f('e') { 1 }; f('e') { 2 }",
    ],
  ],
];

/** A rule, the lines of the template it reports and the template itself. */
const TEMPLATES: [id: string, reported: number[], template: string[]][] = [
  [
    "image-without-text",
    [1, 2],
    [
      '<img src="<%= a %>">',
      '<%= image_tag "a.png", class: "b" %>',
      '<%= image_tag "a.png", alt: "b" %><img <%= attrs %>><img alt="<%= c %>"><%= image_tag "a.png", **options %>',
      '<!-- <img> --><%# <img> %><%= tag.p "<img>" %>',
    ],
  ],
  [
    "field-without-label",
    [1, 2, 3],
    [
      "<%= form.email_field :email %>",
      '<input name="a">',
      '<%= form.select :size, ["<b>"] %>',
      '<%= form.label :name %><%= form.text_field :name %><input id="user_name">',
      '<%= form.text_field :a, "aria-label": "A" %><%= form.label(:b) do %><%= form.text_field :c %><% end %>',
      '<%= form.text_field name %><%= form.hidden_field :d %><input id="<%= e %>">',
    ],
  ],
  [
    "link-without-target",
    [1, 2, 3],
    [
      '<a href="#">a</a>',
      '<%= link_to "b", "#" %>',
      '<%= link_to "#", class: "c" do %>c<% end %>',
      '<%= link_to "d", d_path %><a href="<%= e %>">e</a><%= link_to "#", d_path %>',
    ],
  ],
  ["click-without-keyboard", [1], ['<div onclick="a()"></div>', '<button onclick="a()"></button>']],
  ["unknown-aria", [1], ['<b role="buton"></b>', '<b role="<%= a %>"></b>']],
  ["opener-link", [1], ['<a href="/a" target="_blank" rel="opener">a</a>', '<a href="/a" target="_blank">a</a>']],
];

describe("the rules for tests", () => {
  it.each(CASES)("%s reports the lines it should", async (id, reported, code) => {
    const lines = await linesOf(id, code.join("\n"));

    expect([...new Set(lines)].sort((a, b) => a - b)).toEqual(reported);
  });
});

describe("the accessibility rules on ERB templates", () => {
  it.each(TEMPLATES)("%s reports the lines it should", async (id, reported, template) => {
    const lines = await linesOf(id, template.join("\n"), "index.html.erb");

    expect([...new Set(lines)].sort((a, b) => a - b)).toEqual(reported);
  });

  it("do not read a label in HTML as missing", async () => {
    const template = '<label><%= form.text_field :a %></label>\n<label for="b_c">c</label><%= form.text_field :c %>';

    expect(await linesOf("field-without-label", template, "index.html.erb")).toEqual([]);
  });
});
