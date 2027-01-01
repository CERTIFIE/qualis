import { describe, expect, it } from "vitest";
import { EnvironmentScanner } from "../src/environment/environment-scanner.js";

/** What a file reads, as `name:line`, with `?` for the variables with a default and `*` for the reads without a name. */
const scan = (file: string, ...lines: string[]) =>
  EnvironmentScanner.scan(file, lines.join("\n")).map(
    ({ name, line, hasDefault }) => `${name ?? "*"}:${line}${hasDefault ? "?" : ""}`,
  );

describe("the environment variables of JavaScript and TypeScript", () => {
  it("finds every way to name a variable", () => {
    expect(
      scan(
        "a.ts",
        "process.env.A;",
        'process.env["B"];',
        "process.env?.C!;",
        "import.meta.env.VITE_D;",
        'Deno.env.get("E");',
        "Bun.env.F;",
        "const url = `https://${process.env.G}/`;",
      ).sort(),
    ).toEqual(["A:1", "B:2", "C:3", "E:5", "F:6", "G:7", "VITE_D:4"]);
  });

  it("finds the variables taken from the whole object, with their defaults", () => {
    expect(
      scan("a.ts", "const {", "  A,", '  B: b = "x",', '  C = "",', "  ...others", "}: Env = process.env;"),
    ).toEqual(["A:2", "B:3?", "C:4", "*:4"]);
  });

  it.each([
    'process.env.A ?? "x"',
    'process.env.A || "x"',
    "Number(process.env.A) || 3000",
    'process.env.A?.trim() ?? "x"',
    'process.env["A"] ?? fallback',
    'process.env.A ??= "x"',
  ])("sees a default in %s", (code) => {
    expect(scan("a.ts", code)).toEqual(["A:1?"]);
  });

  it.each([
    'process.env.A ?? ""',
    "process.env.A ?? undefined",
    "if (!process.env.A || stop) {}",
    "f(process.env.A, 1)",
    'f(process.env["A"], 1)',
    'process.env.A === "1"',
  ])("sees no default in %s", (code) => {
    expect(scan("a.ts", code)).toEqual(["A:1"]);
  });

  it("leaves out comments, texts, and what is set instead of read", () => {
    expect(
      scan(
        "a.ts",
        "// process.env.A",
        "/* process.env.B",
        "   process.env.C */",
        'log("process.env.D is missing");',
        'process.env.E = "1";',
        "delete process.env.F;",
        "process.env.hasOwnProperty(name);",
        "run({ env: { ...process.env } });",
        "type Env = typeof process.env;",
        "import.meta.env.DEV;",
        "process.env.PATH;",
      ),
    ).toEqual([]);
  });

  it("is not misled by an apostrophe, an address or a regular expression", () => {
    expect(
      scan(
        "a.tsx",
        "<p>Don't {process.env.A}</p>;",
        'const u = "https://x.y"; process.env.B;',
        "const r = /https?:\\/\\//; process.env.C;",
        "const q = /[\"'`]/; // process.env.Z",
        "const d = a / b; process.env.D; // `",
      ),
    ).toEqual(["A:1", "B:2", "C:3", "D:5"]);
  });

  it("tells the reads that do not write the name", () => {
    expect(scan("a.ts", "process.env[name];", "process.env[`A_${name}`];", "schema.parse(process.env);")).toEqual([
      "*:1",
      "*:2",
      "*:3",
    ]);
  });
});

describe("the environment variables of the other languages", () => {
  it.each([
    ["a.cs", 'Environment.GetEnvironmentVariable("A") ?? throw new Exception();', "A:1"],
    ["a.cs", 'Environment.GetEnvironmentVariable("A") ?? "x";', "A:1?"],
    ["a.cs", 'Environment.GetEnvironmentVariable("A", EnvironmentVariableTarget.Machine);', "A:1"],
    ["a.cs", '$"{Environment.GetEnvironmentVariable("A")}";', "A:1"],
    ["a.cs", "Environment.GetEnvironmentVariables();", "*:1"],
    ["a.cs", "Environment.GetEnvironmentVariable(NAME);", "*:1"],
    ["a.py", 'os.environ["A"]', "A:1"],
    ["a.py", "os.environ.get('A', 'x')", "A:1?"],
    ["a.py", "os.getenv('A', None)", "A:1"],
    ["a.py", "os.getenv('A') or 'x'", "A:1?"],
    ["a.py", "f\"{os.environ['A']}\"", "A:1"],
    ["a.py", '"""os.environ["B"]"""; os.getenv("A")', "A:1"],
    ["a.go", 'os.Getenv("A")', "A:1"],
    ["a.go", 'v, ok := os.LookupEnv("A")', "A:1"],
    ["A.java", 'System.getenv("A")', "A:1"],
    ["a.kt", 'System.getenv("A") ?: "x"', "A:1?"],
    ["a.rb", 'ENV["A"] || "x"', "A:1?"],
    ["a.rb", 'ENV.fetch("A")', "A:1"],
    ["a.rb", 'ENV.fetch("A") { "x" }', "A:1?"],
    ["a.php", "getenv('A') ?: 'x';", "A:1?"],
    ["a.php", "env('A', 'x'); # env('B')", "A:1?"],
    ["a.php", "$_ENV['A'];", "A:1"],
    ["a.rs", 'env::var("A").unwrap_or_else(|_| "x".into())', "A:1?"],
    ["a.rs", 'std::env::var("A")?', "A:1"],
  ])("%s: %s", (file, code, expected) => {
    expect(scan(file, code)).toEqual([expected]);
  });
});

describe("the files that describe an environment", () => {
  it("reads the names of .env.example", () => {
    expect(scan(".env.example", "# B=1", "A=1", "export C=", "")).toEqual(["A:2", "C:3"]);
  });

  it("reads what a Docker Compose file substitutes", () => {
    expect(
      scan(
        "compose.yml",
        '- "${A}:80" # ${Z}',
        "- $B",
        "- ${C:-x}",
        "- ${D:-}",
        "- $$E",
        "- ${F:?missing}",
        "- ${G:-${H}}",
      ),
    ).toEqual(["A:1", "B:2", "C:3?", "D:4", "F:6", "G:7?", "H:7"]);
  });
});
