import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RuleDefinition } from "@qualis/schema";
import { gitPath } from "../../core/test/git-path.js";
import { EXIT, readConfig, removeTempDirs, run, runOnTerminal, tempDir, write } from "./cli-test-kit.js";
import { report } from "./report-kit.js";

// On GitHub Actions the CLI adds an annotation to its errors: these tests check the messages without it.
beforeEach(() => {
  vi.stubEnv("GITHUB_ACTIONS", "");
});

afterEach(() => vi.unstubAllEnvs());
afterAll(removeTempDirs);

const { version } = JSON.parse(readFileSync(path.join(import.meta.dirname, "../package.json"), "utf8")) as {
  version: string;
};

describe("qualis without a command to run", () => {
  it.each(["--version", "-V"])("prints the version with %s", async (flag) => {
    expect(await run([flag])).toEqual({ code: EXIT.ok, out: `${version}\n`, err: "" });
  });

  it("prints the same help without arguments, with help, --help and -h", async () => {
    const help = await run([]);

    expect(help.code).toBe(EXIT.ok);
    expect(help.out).toMatch(new RegExp(`^qualis ${version.replaceAll(".", "\\.")} – static code analysis`));
    expect(help.out).toContain("Usage:\n  qualis analyze [dir] ");
    expect(help.out).toMatch(/Exit codes: 0 gate passed, 1 gate failed, 2 error\.\n$/);

    for (const flag of ["help", "--help", "-h"]) {
      expect(await run([flag])).toEqual(help);
    }
  });

  it("names an unknown command and prints the help on stderr", async () => {
    const help = await run(["help"]);

    expect(await run(["lint"])).toEqual({ code: EXIT.error, out: "", err: `Unknown command "lint".\n\n${help.out}` });
  });

  it("runs the trust and plugin commands", async () => {
    vi.stubEnv("XDG_CONFIG_HOME", tempDir());

    expect(await run(["trust", "list"])).toEqual({
      code: EXIT.ok,
      out: "No answer to the trust question is remembered.\n",
      err: "",
    });

    const usage = await run(["plugin"]);

    expect(usage.code).toBe(EXIT.error);
    expect(usage.out).toContain("Usage: qualis plugin check <module>");
  });
});

describe("qualis rules", () => {
  it("lists the rules of the plugins, with the disabled ones marked and the configured severity", async () => {
    const dir = tempDir();

    write(dir, "qualis.config.json", {
      plugins: ["@qualis/plugin-typescript"],
      rules: { "typescript:strict-equality": "off", "typescript:todo-comment": { severity: "blocker" } },
    });

    const { code, out, err } = await run(["rules", dir]);

    expect(out).toContain("sensitive-data:private-key");

    expect(err).toBe("");
    expect(code).toBe(EXIT.ok);
    expect(out).toMatch(/^\n.+ \(typescript [\d.]+, \d+ rules\)\n/);
    expect(out).toMatch(/^ {2}off typescript:strict-equality +\S+ +\S+ +\S/m);
    expect(out).toMatch(/^ {6}typescript:todo-comment +code-smell +blocker +\S/m);
    expect(out.endsWith("\n\n")).toBe(true);
  }, 60_000);

  it("prints the definitions as JSON, with whether each is enabled", async () => {
    const dir = tempDir();

    write(dir, "qualis.config.json", {
      plugins: ["@qualis/plugin-typescript"],
      rules: { "typescript:strict-equality": "off" },
    });

    const { code, out } = await run(["rules", dir, "--json"]);
    const rules = JSON.parse(out) as (RuleDefinition & { enabled: boolean })[];

    expect(code).toBe(EXIT.ok);
    expect(rules.find((r) => r.id === "typescript:strict-equality")?.enabled).toBe(false);
    expect(rules.find((r) => r.id === "typescript:todo-comment")?.enabled).toBe(true);
  }, 60_000);

  it("does not load a plugin of the project unless it is trusted", async () => {
    const dir = tempDir();

    write(dir, "plugin.mjs", 'throw new Error("the plugin ran");\n');
    write(dir, "qualis.config.json", { plugins: [{ module: "./plugin.mjs" }] });

    const refused = await run(["rules", dir]);

    expect(refused.code).toBe(EXIT.error);
    expect(refused.err).toContain("only when the project is trusted");
    expect(refused.err).not.toContain("the plugin ran");

    const asked = await runOnTerminal(["rules", dir], ["n"]);

    expect(asked.out).toContain("plugin      ./plugin.mjs");
    expect(asked.code).toBe(EXIT.error);

    const trusted = await run(["rules", dir, "--trust"]);

    expect(trusted.code).toBe(EXIT.error);
    expect(trusted.err).toContain("the plugin ran");
  }, 60_000);
});

describe("qualis ui", () => {
  it("says how to start the web UI when it is not installed next to the CLI", async () => {
    expect(await run(["ui"])).toEqual({
      code: EXIT.error,
      out: "",
      err: "The web UI is not installed next to this build of qualis: in a checkout of the repository, run pnpm ui.\n",
    });
  });
});

describe("qualis init", () => {
  /** A folder with two npm projects. */
  const several = () => {
    const dir = tempDir();

    write(dir, "package.json", { name: "shop", workspaces: ["packages/*"] });
    write(dir, "packages/api/package.json", { name: "@shop/api" });
    write(dir, "packages/web/package.json", { name: "@shop/web" });

    return dir;
  };

  it("writes the defaults for a single project, and refuses to overwrite them", async () => {
    const dir = tempDir();
    const file = path.join(dir, "qualis.config.json");
    const created = await run(["init"], dir);

    expect(created).toEqual({ code: EXIT.ok, out: "Created qualis.config.json\n", err: "" });
    const config = readConfig(file);

    expect(Object.keys(config)).toEqual([
      "$schema",
      "project",
      "exclude",
      "coverage",
      "tests",
      "newCode",
      "rules",
      "qualityGate",
      "output",
    ]);

    expect(config.project).toEqual({ name: path.basename(dir) });
    expect(config.output).toEqual({ dir: ".qualis", formats: ["json", "sarif"] });
    expect(await run(["init", dir])).toEqual({ code: EXIT.error, out: "", err: `${file} already exists.\n` });
  });

  it("adds the results folder to the .gitignore of a git repository, once", async () => {
    const dir = tempDir();

    execFileSync(gitPath(), ["init", "-q", dir]);
    expect((await run(["init"], dir)).out).toBe("Created qualis.config.json\nAdded .qualis/ to .gitignore\n");
    expect(readFileSync(path.join(dir, ".gitignore"), "utf8")).toBe(".qualis/\n");

    rmSync(path.join(dir, "qualis.config.json"));
    expect((await run(["init"], dir)).out).toBe("Created qualis.config.json\n");
  });

  it("writes the layout given by --as", async () => {
    const one = several();

    expect((await run(["init", one, "--as", "project"])).code).toBe(EXIT.ok);
    expect(readConfig(path.join(one, "qualis.config.json")).layout).toBe("project");

    const all = several();
    const created = await run(["init", "--as", "solution"], all);

    expect(created.out).toBe('Created qualis.config.json (solution "shop")\n');
    expect(readConfig(path.join(all, "qualis.config.json")).solution).toEqual({ name: "shop" });
  });

  it("refuses an unknown layout, and --projects for one project", async () => {
    const dir = several();

    expect((await run(["init", dir, "--as", "folder"])).err).toBe(
      'error: --as must be "project" or "solution", not "folder"\n',
    );

    expect((await run(["init", dir, "--as", "project", "--projects", "packages/*"])).err).toBe(
      "error: --projects needs --as solution (or no --as)\n",
    );

    expect(existsSync(path.join(dir, "qualis.config.json"))).toBe(false);
  });

  it("asks on a terminal, without asking to save", async () => {
    const dir = several();
    const asked = await runOnTerminal(["init"], ["2", "Our shop"], dir);

    expect(asked.code).toBe(EXIT.ok);
    expect(asked.out).toContain("This folder contains 2 projects:");
    expect(asked.out).not.toContain("Save this");
    expect(asked.out).toContain('Created qualis.config.json (solution "Our shop")');

    expect(readConfig(path.join(dir, "qualis.config.json")).solution).toEqual({
      name: "Our shop",
      projects: ["packages/*"],
    });
  });
});

describe("qualis validate and result", () => {
  it("take one report or folder", async () => {
    expect(await run(["validate", "a", "b"])).toEqual({
      code: EXIT.error,
      out: "",
      err: "error: Usage: qualis validate [report.json | folder]\n",
    });

    expect(await run(["result", "a", "b"])).toEqual({
      code: EXIT.error,
      out: "",
      err: "error: Usage: qualis result [report.json | folder]\n",
    });
  });

  it("name the folders searched, with the default one after the configured one", async () => {
    const dir = tempDir();

    write(dir, "qualis.config.json", { output: { dir: "out" } });

    const looked = ["report.json", path.join("out", "report.json"), path.join(".qualis", "report.json")].join(", ");

    expect((await run(["validate"], dir)).err).toBe(
      `error: No report.json found in . (looked for ${looked}). Run "qualis analyze" first or pass the report file.\n`,
    );
  });

  it("refuses to print the result of a file that is not a report", async () => {
    const dir = tempDir();

    write(dir, "other.json", { hello: "world" });

    expect(await run(["result", "other.json"], dir)).toEqual({
      code: EXIT.error,
      out: "",
      err: 'error: other.json is not a Qualis report (run "qualis validate other.json" for details)\n',
    });
  });

  it("prints when and on what the analysis ran, and the issues with --issues", async () => {
    const dir = tempDir();
    const data = report();
    const when = new Date(data.analysis.finishedAt).toLocaleString();

    write(dir, "report.json", data);
    expect((await run(["result"], dir)).out.startsWith(`\nAnalysis of ${when}\n\nShop  2 files, 80 lines`)).toBe(true);

    data.analysis.vcs = { type: "git", branch: "main", revision: "0123456789abcdef", dirty: true };

    data.issues = [
      {
        id: "1",
        ruleId: "typescript:no-eval",
        type: "vulnerability",
        characteristic: "security",
        severity: "critical",
        message: "Do not use eval",
        path: "src/a.ts",
        range: { startLine: 3, startColumn: 5, endLine: 3, endColumn: 9 },
        effortMinutes: 5,
        tags: [],
        isNew: false,
      },
    ];

    write(dir, "report.json", data);

    expect((await run(["result", "--issues"], dir)).out).toContain(
      `src/a.ts:3:5  critical Do not use eval  typescript:no-eval\n\nAnalysis of ${when} · main 0123456 (uncommitted changes)\n`,
    );

    data.analysis.vcs = { type: "git", branch: null, revision: "0123456789abcdef", dirty: false };
    write(dir, "report.json", data);
    expect((await run(["result"], dir)).out).toContain(`Analysis of ${when} · 0123456\n`);
  });
});
