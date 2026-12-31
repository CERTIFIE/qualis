import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createReleaseCheckout } from "./release-kit.js";
import { type FakeCheckout, NO_SHELL, type ScriptRun } from "./script-kit.js";

const SCRIPT = "scripts/release/pack.mjs";
const SITE = "https://acme.github.io/Qualis/";
const REPO = "https://github.com/Acme/Qualis";

describe.skipIf(NO_SHELL)("pack.mjs", () => {
  let checkout: FakeCheckout;
  let run: ScriptRun;

  const list = (folder: string) => readdirSync(checkout.file(folder)).sort();

  /** Extracts an archive of the release and returns the path of its folder in the checkout. */
  const extract = (archive: string): string => {
    const folder = `extracted/${archive.replaceAll("/", "_")}`;

    mkdirSync(checkout.file(folder), { recursive: true });
    execFileSync("/usr/bin/tar", ["-xzf", checkout.file(`release/${archive}`), "-C", checkout.file(folder)]);

    return folder;
  };

  beforeAll(() => {
    checkout = createReleaseCheckout();
    run = checkout.run(SCRIPT, ["--repo", "Acme/Qualis"], { DEPLOYED: checkout.file("deployed") });
  });

  afterAll(() => checkout.remove());

  it("says what it writes", () => {
    expect(run.stderr).toBe("");
    expect(run.status).toBe(0);

    expect(run.stdout.trimEnd().split("\n")).toEqual([
      "npm    @acme/qualis@1.2.3  ->  release/npm/acme-qualis-1.2.3.tgz",
      "npm    qualis@1.2.3  ->  release/npmjs/qualis-1.2.3.tgz",
      "npm    @acme/qualis-core@1.2.3  ->  release/npm/acme-qualis-core-1.2.3.tgz",
      "npm    @acme/qualis-demo@1.2.3  ->  release/npm/acme-qualis-demo-1.2.3.tgz",
      "npm    @acme/qualis-ui@1.2.3  ->  release/npm/acme-qualis-ui-1.2.3.tgz",
      "bundle release/assets/qualis-1.2.3.tar.gz, .zip",
      "docs   release/assets/qualis-docs-1.2.3.zip",
    ]);
  });

  it("starts from an empty release folder and leaves only the artifacts", () => {
    const npm = ["core-1.2.3", "demo-1.2.3", "ui-1.2.3"].map((name) => `acme-qualis-${name}.tgz`);

    expect(list("release")).toEqual(["assets", "npm", "npmjs"]);
    expect(list("release/npm")).toEqual(["acme-qualis-1.2.3.tgz", ...npm]);
    expect(list("release/npmjs")).toEqual(["qualis-1.2.3.tgz"]);

    expect(list("release/assets")).toEqual([
      "SHA256SUMS.txt",
      "acme-qualis-1.2.3.tgz",
      ...npm,
      "qualis-1.2.3.tar.gz",
      "qualis-1.2.3.zip",
      "qualis-docs-1.2.3.zip",
    ]);
  });

  it("names the packages after the owner, and their dependencies on each other as aliases", () => {
    const folder = `${extract("npm/acme-qualis-1.2.3.tgz")}/package`;

    expect(checkout.json(`${folder}/package.json`)).toEqual({
      name: "@acme/qualis",
      version: "1.2.3",
      description: "The command.",
      files: ["dist", "LICENSE", "NOTICE"],
      dependencies: { "@qualis/core": "npm:@acme/qualis-core@1.2.3", yaml: "^2.0.0" },
      optionalDependencies: { "@qualis/demo": "npm:@acme/qualis-demo@1.2.3" },
      repository: { type: "git", url: `git+${REPO}.git`, directory: "packages/cli" },
      qualis: { ui: "@acme/qualis-ui" },
      homepage: SITE,
      bugs: { url: `${REPO}/issues` },
      publishConfig: { access: "public" },
    });

    expect(checkout.read(`${folder}/LICENSE`)).toBe("the license");
    expect(checkout.read(`${folder}/NOTICE`)).toBe("the notice");
  });

  it("packs the command also as qualis, with the same dependencies", () => {
    const manifest = checkout.json(`${extract("npmjs/qualis-1.2.3.tgz")}/package/package.json`);

    expect(manifest).toMatchObject({
      name: "qualis",
      dependencies: { "@qualis/core": "npm:@acme/qualis-core@1.2.3" },
      qualis: { ui: "@acme/qualis-ui" },
    });
  });

  it("writes a README only for the packages without one", () => {
    const cli = checkout.read(`${extract("npm/acme-qualis-1.2.3.tgz")}/package/README.md`);
    const core = checkout.read(`${extract("npm/acme-qualis-core-1.2.3.tgz")}/package/README.md`);
    const demo = checkout.read(`${extract("npm/acme-qualis-demo-1.2.3.tgz")}/package/README.md`);

    expect(cli).toContain("# @acme/qualis\n\nThe command.\n\n```bash\nnpm install --global @acme/qualis\n");
    expect(core).toBe("The README of core.");
    expect(demo).toContain("# @acme/qualis-demo\n\nPart of Qualis, open static code analysis.\n\n");
    expect(demo).toContain("```bash\nnpm install @qualis/demo@npm:@acme/qualis-demo\n```");
    expect(demo).toContain(`- Documentation: ${SITE}\n- Source code: ${REPO} (\`plugins/demo\`)\n`);
  });

  it("packs the web UI with its build, the documentation and only the dependencies it needs", () => {
    const folder = `${extract("npm/acme-qualis-ui-1.2.3.tgz")}/package`;

    expect(list(folder)).toEqual(["LICENSE", "NOTICE", "README.md", "bin", "docs", "package.json", "server"]);
    expect(list(`${folder}/server`)).toEqual([".next", "public", "server.js"]);
    expect(checkout.read(`${folder}/server/.next/static/chunk.js`)).toBe("chunk");
    expect(checkout.read(`${folder}/docs/nav.json`)).toBe("nav");
    expect(checkout.read(`${folder}/README.md`)).toContain("`ghcr.io/acme/qualis-ui`");

    expect(checkout.json(`${folder}/package.json`)).toMatchObject({
      name: "@acme/qualis-ui",
      version: "1.2.3",
      bin: { "qualis-ui": "./bin/qualis-ui.mjs" },
      dependencies: { next: "16.0.0", react: "19.0.0", "react-dom": "19.0.1" },
    });
  });

  it("bundles the command with its dependencies, without the links of .bin", () => {
    const folder = `${extract("assets/qualis-1.2.3.tar.gz")}/qualis-1.2.3`;

    expect(checkout.read("deployed")).toMatch(
      /^--filter qualis deploy --prod --legacy --config\.node-linker=hoisted \/.*\/release\/tmp\/qualis-1\.2\.3\n$/,
    );

    expect(list(folder)).toEqual(["LICENSE", "NOTICE", "README.txt", "dist", "node_modules"]);
    expect(list(`${folder}/node_modules`)).toEqual([]);
    expect(checkout.read(`${folder}/README.txt`)).toContain("Qualis 1.2.3: the qualis command with all its");
  });

  it("archives the documentation site without the data of the web UI", () => {
    const names = execFileSync("/usr/bin/unzip", ["-Z1", checkout.file("release/assets/qualis-docs-1.2.3.zip")], {
      encoding: "utf8",
    });

    expect(names.trimEnd().split("\n")).toContain("index.html");
    expect(names).not.toContain("nav.json");
  });

  it("writes the checksum of every asset", () => {
    const sums = checkout.read("release/assets/SHA256SUMS.txt").trimEnd().split("\n");
    const assets = list("release/assets").filter((name) => name !== "SHA256SUMS.txt");

    expect(sums).toEqual(
      assets.map((name) => {
        const content = readFileSync(checkout.file(`release/assets/${name}`));

        return `${createHash("sha256").update(content).digest("hex")}  ${name}`;
      }),
    );
  });
});

describe.skipIf(NO_SHELL)("the installation pack.mjs runs in", () => {
  it.each([
    ["when it succeeds", {}, 0],
    ["when the bundle fails", { DEPLOY_FAILS: "yes" }, 1],
  ])("stays as it was %s", (_, env, status) => {
    const checkout = createReleaseCheckout();
    const run = checkout.run(SCRIPT, [], { DEPLOYED: checkout.file("deployed"), ...env });

    expect(run.status).toBe(status);
    expect(checkout.has("deployed")).toBe(true);
    expect(readdirSync(checkout.file("node_modules/.bin"))).toEqual(["tsc"]);
    expect(checkout.read("node_modules/.bin/tsc")).toBe("the compiler");
    expect(checkout.read("node_modules/.pnpm-workspace-state-v1.json")).toBe("development");
    expect(checkout.has("packages/cli/release")).toBe(false);
    checkout.remove();
  });

  it("may lack what pnpm would change", () => {
    const checkout = createReleaseCheckout();

    checkout.delete("node_modules/.pnpm-workspace-state-v1.json");
    checkout.run(SCRIPT, [], { DEPLOYED: checkout.file("deployed") });

    expect(checkout.has("node_modules/.pnpm-workspace-state-v1.json")).toBe(false);
    checkout.remove();
  });
});

describe.skipIf(NO_SHELL)("pack.mjs on an incomplete build", () => {
  it.each([
    ["packages/ui/.next", "packages/ui is not built: run `pnpm --filter @qualis/ui build` first."],
    ["docs/site/data", "docs/site/data is missing: run `pnpm --filter @qualis/docs build` first."],
  ])("stops without %s", (missing, message) => {
    const checkout = createReleaseCheckout();

    checkout.delete(missing);
    const run = checkout.run(SCRIPT, [], { GITHUB_REPOSITORY: "acme/other" });

    expect(run.status).toBe(1);
    expect(run.stderr).toContain(`Error: ${message}`);
    expect(run.stdout).toContain("npm    @acme/qualis@1.2.3");
    checkout.remove();
  });

  it("leaves the documentation out when only its data is there", () => {
    const checkout = createReleaseCheckout();

    checkout.delete("docs/site/index.html");
    const run = checkout.run(SCRIPT, [], { DEPLOYED: checkout.file("deployed") });

    expect(run.status).toBe(0);
    expect(run.stderr).toBe("docs/site not built: the documentation archive is skipped.\n");
    expect(run.stdout).toContain("npm    @certifie/qualis@1.2.3");
    expect(checkout.has("release/assets/qualis-docs-1.2.3.zip")).toBe(false);
    checkout.remove();
  });
});
