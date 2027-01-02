import type { RuleDefinition } from "@qualis/plugin-api";
import { describe, expect, it } from "vitest";
import { RULES } from "../src/rules.js";
import { analyzeSnippet, linesOf } from "./helpers.js";

describe("rule examples", () => {
  const definitions = RULES.map((r) => r.definition);

  it("every rule has authoritative references and documentation", () => {
    expect(definitions.filter((rule) => rule.references.length === 0).map((rule) => rule.id)).toEqual([]);
    expect(definitions.flatMap((rule) => rule.references).filter((ref) => !ref.url.startsWith("https://"))).toEqual([]);
    expect(definitions.filter((rule) => rule.rationale.length <= 40).map((rule) => rule.id)).toEqual([]);
    expect(new Set(definitions.map((rule) => rule.id)).size).toBe(definitions.length);
  });

  it("the rules on Rails say so in their id and in their tags", () => {
    const named = definitions.filter((rule) => rule.id.startsWith("ruby:rails-")).map((rule) => rule.id);

    expect(definitions.filter((rule) => rule.tags.includes("rails")).map((rule) => rule.id)).toEqual(named);
  });

  /** The examples of the rules that read only templates are templates. */
  const fileOf = ({ languages }: RuleDefinition) => ({
    path: languages.includes("ruby") ? "snippet.rb" : "index.html.erb",
  });

  const examples = (kind: "noncompliantExample" | "compliantExample") =>
    definitions.flatMap((d) => (d[kind] ? [[d.id, d[kind], fileOf(d)] as const] : []));

  it.each(examples("noncompliantExample"))("%s reports its noncompliant example", async (id, example, file) => {
    expect((await analyzeSnippet(example, file)).issues.map((i) => i.ruleId)).toContain(id);
  });

  it.each(examples("compliantExample"))("%s accepts its compliant example", async (id, example, file) => {
    const { issues, diagnostics } = await analyzeSnippet(example, file);

    expect(issues.map((i) => i.ruleId)).not.toContain(id);
    expect(diagnostics).toEqual([]);
  });
});

describe("code execution", () => {
  it("no-eval leaves constant code and the eval of other objects alone", async () => {
    const code = [
      `eval("1 + 1")`,
      `redis.eval(script)`,
      `Kernel.eval(code)`,
      `block.binding.eval(code)`,
      `eval("#{name} = 1")`,
      `eval`,
    ];

    expect(await linesOf("no-eval", code.join("\n"))).toEqual([3, 4, 5]);
  });

  it("no-command-injection reads the one text a shell gets", async () => {
    const code = [
      "`ls #{dir}`",
      "%x(ls #{dir})",
      "`ls`",
      `system("ls " + dir)`,
      `system({ "LANG" => "C" }, "ls #{dir}", chdir: root)`,
      `system("ls", "#{dir}/a")`,
      `system(command)`,
      `Open3.capture3("ls #{dir}")`,
      `IO.popen("ls #{dir}")`,
      `Process.spawn("ls #{dir}")`,
      `ssh.exec("ls #{dir}")`,
      `system("ls #{Shellwords.escape(dir)} #{dir.shellescape} #{count.to_i} #{LIMIT}")`,
      `system("ls #{verbose ? '-l' : ''}")`,
    ];

    expect(await linesOf("no-command-injection", code.join("\n"))).toEqual([1, 2, 4, 5, 8, 9, 10]);
  });

  it("no-debugger tells a breakpoint from a name", async () => {
    const code = [
      "byebug",
      "debugger if order.nil?",
      "binding.irb",
      "start(debugger)",
      "debugger = 1",
      "x.debugger",
      "session.binding.pry",
    ];

    expect(await linesOf("no-debugger", code.join("\n"))).toEqual([1, 2, 3]);
    expect(await linesOf("no-debugger", "<p>\n<% byebug %></p>", "show.html.erb")).toEqual([2]);
  });
});

describe("security", () => {
  it("no-unsafe-deserialization knows YAML and Psych", async () => {
    const code = ["YAML.unsafe_load(text)", "::Psych.unsafe_load_file(path)", "YAML.load(text)", "Marshal.dump(x)"];

    expect(await linesOf("no-unsafe-deserialization", code.join("\n"))).toEqual([1, 2]);
  });

  it("no-weak-hash and no-weak-cipher read the name of the algorithm", async () => {
    const hashes = [
      `OpenSSL::Digest.new("SHA1")`,
      `OpenSSL::Digest::MD5.new`,
      `OpenSSL::Digest.new("SHA256")`,
      `OpenSSL::Digest.new(name)`,
      `Digest::SHA1.file(path)`,
    ];
    const ciphers = [
      `OpenSSL::Cipher.new("des-ede3-cbc")`,
      `OpenSSL::Cipher.new("des3")`,
      `OpenSSL::Cipher.new("rc4")`,
      `OpenSSL::Cipher::DES.new`,
      `OpenSSL::Cipher::AES.new(256, :ECB)`,
      `OpenSSL::Cipher::AES.new(256, :GCM)`,
      `OpenSSL::Cipher.new(name)`,
      `Cipher.new("rc4")`,
    ];

    expect(await linesOf("no-weak-hash", hashes.join("\n"))).toEqual([1, 2, 5]);
    expect(await linesOf("no-weak-cipher", ciphers.join("\n"))).toEqual([1, 2, 3, 4, 5]);
  });

  it("no-certificate-validation-bypass knows the options of the HTTP clients", async () => {
    const code = [
      `RestClient::Resource.new(url, verify_ssl: false)`,
      `Faraday.new(url, ssl: { verify: false })`,
      `Faraday.new(url, ssl: { verify: true })`,
      `check(verify: false)`,
      `warn if http.verify_mode == OpenSSL::SSL::VERIFY_NONE`,
    ];

    expect(await linesOf("no-certificate-validation-bypass", code.join("\n"))).toEqual([1, 2]);
  });

  it("no-hardcoded-credentials reads assignments, options and default values", async () => {
    const code = [
      `API_KEY = "k3y-0000-1111".freeze`,
      `@password = "S3cr3t!pass"`,
      `connect(user: "app", "password" => "S3cr3t!pass")`,
      `connect(:client_secret => "S3cr3t!pass")`,
      `def connect(password = "S3cr3t!pass", secret: "S3cr3t!pass"); end`,
      `password = "password"`,
      `password = "a b c d"`,
      `password = ENV["PASSWORD"]`,
      `password = "#{prefix}-pass"`,
      `names[key] = "S3cr3t!pass"`,
      `hash = { password => "S3cr3t!pass" }`,
    ];

    expect(await linesOf("no-hardcoded-credentials", code.join("\n"))).toEqual([1, 2, 3, 4, 5, 5]);
  });
});

describe("error handling", () => {
  it("no-rescue-exception accepts a clause that raises again", async () => {
    const code = [
      "begin",
      "  a",
      "rescue TypeError, Exception",
      "  b",
      "end",
      "begin",
      "  a",
      "rescue Exception",
      "  cleanup",
      "  raise",
      "end",
      "def c",
      "  d",
      "rescue => e",
      "  e",
      "end",
    ];

    expect(await linesOf("no-rescue-exception", code.join("\n"))).toEqual([3]);
  });

  it("no-empty-rescue accepts a comment, a value and an optional library", async () => {
    const code = [
      "begin",
      "  a",
      "rescue IOError",
      "rescue TypeError",
      "  # The file is optional.",
      "rescue KeyError",
      "  nil",
      "ensure",
      "  b",
      "end",
      "begin",
      "  require 'oj'",
      "rescue LoadError",
      "end",
    ];

    expect(await linesOf("no-empty-rescue", code.join("\n"))).toEqual([3]);
  });

  it("no-return-in-ensure leaves the functions inside alone", async () => {
    const code = ["def a", "  b", "ensure", "  c(-> { return 1 })", "  return if d", "end", "def e = 1"];

    expect(await linesOf("no-return-in-ensure", code.join("\n"))).toEqual([5]);
  });

  it("no-compare-nan looks at both sides of == and !=", async () => {
    const code = ["a == Float::NAN", "(::Float::NAN) != a", "a > Float::NAN", "a = Float::NAN"];

    expect(await linesOf("no-compare-nan", code.join("\n"))).toEqual([1, 2]);
  });
});

describe("comments", () => {
  it("todo-comment points at the marker, also in a block comment", async () => {
    const { issues } = await analyzeSnippet("a = 1 # TODO: b\n=begin\nnotes\nsee FIXME\n=end\n");
    const markers = issues.filter((i) => i.ruleId === "ruby:todo-comment").map((i) => i.range);

    expect(markers).toEqual([
      { startLine: 1, startColumn: 9, endLine: 1, endColumn: 13 },
      { startLine: 4, startColumn: 5, endLine: 4, endColumn: 10 },
    ]);
  });

  it.each([
    "# has_many :orders, dependent: :destroy",
    "# user.update(name: name)",
    "# user.touch if user.active?",
    "# def total\n#   1\n# end",
    "#count += 1",
    "=begin\ntotal = 1\n=end",
    "# if paid?\n#   ship\n# end",
    "# log(data)",
  ])("commented-out-code reports %j", async (comment) => {
    expect(await linesOf("commented-out-code", `a = 1\n${comment}\nb = 2\n`)).toEqual([2]);
  });

  it.each([
    "# frozen_string_literal: true",
    "# Returns true if the order is paid",
    "# loads the order if needed",
    "# See User.find",
    "# see https://example.com/docs",
    "# return nil",
    "# Order.find loads the order from the database",
    "# nope",
    "# ok",
    "# an unfinished (sentence",
    "# Example:\n#   Order.find(1)",
    "# @example\n#   Order.find(1)",
    "# rubocop:disable Style/For",
    "#!/usr/bin/env ruby",
    "b = 2 # c = 3",
  ])("commented-out-code accepts %j", async (comment) => {
    expect(await linesOf("commented-out-code", `a = 1\n${comment}\nd = 2\n`)).toEqual([]);
  });
});

describe("limits", () => {
  it("come from the parameters", async () => {
    const params = {
      "ruby:cognitive-complexity": { max: 0 },
      "ruby:function-complexity": { max: 1 },
      "ruby:too-many-parameters": { max: 1 },
      "ruby:file-too-long": { max: 2 },
    };
    const { issues } = await analyzeSnippet("def a(b, c: 1)\n  d if b\nend\n", { params });

    expect(issues.map((i) => i.ruleId)).toEqual(Object.keys(params));
    expect(issues.map((i) => i.effortMinutes)).toEqual([11, 11, undefined, undefined]);
  });
});

describe("suppressions", () => {
  it.each([
    ["eval(a) # qualis-ignore-line", []],
    ["# qualis-ignore-next-line ruby:no-eval -- input built above\neval(a)", []],
    ["# qualis-ignore-file ruby:no-eval\n\neval(a)", []],
    ["eval(a) # qualis-ignore-line ruby:no-weak-hash", [1]],
  ] as const)("%j", async (code, expected) => {
    expect(await linesOf("no-eval", code)).toEqual(expected);
  });
});
