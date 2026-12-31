import { symlinkSync, utimesSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { staleBuild } from "../../scripts/ui-build.mjs";
import { FakeCheckout, NO_SHELL } from "./script-kit.js";

const SCRIPT = "scripts/ui.mjs";
const BUILD_ID = "packages/ui/.next/BUILD_ID";
const EARLIER = new Date("2026-01-01");
const LATER = new Date("2026-01-02");

let checkout: FakeCheckout;

/** Writes a file changed at a date. */
function write(name: string, date: Date): void {
  checkout.write(name, "");
  utimesSync(checkout.file(name), date, date);
}

/** The arguments pnpm was called with, in order. */
const calls = () => checkout.read("calls").trimEnd().split("\n");

beforeEach(() => {
  checkout = new FakeCheckout("scripts");
  // Says how it was called and on which folders; fails for the command named in FAIL.
  checkout.command("pnpm", `echo "$* [$QUALIS_FOLDERS]" >> "${checkout.file("calls")}"\n[ "$1" != "$FAIL" ]`);
  write("packages/ui/app/page.tsx", EARLIER);
  write("packages/schema/src/index.ts", EARLIER);
  write("packages/schema/schemas/report.json", EARLIER);
  write("docs/site/data/nav.json", EARLIER);
  write(BUILD_ID, LATER);
});

afterEach(() => checkout.remove());

describe.skipIf(NO_SHELL)("pnpm ui", () => {
  it("serves the checkout with a build that is up to date", () => {
    const run = checkout.run(SCRIPT);

    expect(run).toEqual({
      status: 0,
      stdout: `Qualis web UI: http://127.0.0.1:3000  (projects of: ${checkout.root})\n`,
      stderr: "",
    });

    expect(calls()).toEqual([`exec next start -H 127.0.0.1 -p 3000 [${checkout.root}]`]);
  });

  it("serves the folders it is given, on the host and port of the environment", () => {
    const run = checkout.run(SCRIPT, ["a", "/b"], { PORT: "81", QUALIS_HOST: "0.0.0.0", QUALIS_BROWSE_ROOT: "/all" });
    const a = checkout.file("a");

    expect(run.stdout).toBe(`Qualis web UI: http://localhost:81  (projects of: ${a}, /b, and below /all)\n`);
    expect(calls()).toEqual([`exec next start -H 0.0.0.0 -p 81 [${a}:/b]`]);
  });

  it("builds the UI the first time", () => {
    checkout.delete(BUILD_ID);

    expect(checkout.run(SCRIPT).stdout).toContain("Building the web UI (first run)…\n");
    expect(calls()[0]).toBe("ui:build []");
  });

  it.each(["packages/ui/app/page.tsx", "packages/schema/src/index.ts", "packages/schema/schemas/report.json"])(
    "builds the UI again when %s is newer",
    (file) => {
      write(file, new Date("2026-01-03"));

      expect(checkout.run(SCRIPT).stdout).toContain(
        "Building the web UI (the sources changed since the last build)…\n",
      );
    },
  );

  it("does not take dependencies and build output for sources", () => {
    for (const folder of ["node_modules", ".next", "dist", ".turbo-cache"]) {
      write(`packages/ui/${folder}/new.js`, new Date("2026-01-03"));
    }

    expect(checkout.run(SCRIPT).stdout).not.toContain("Building");
  });

  it("stops when the build fails, and exits as the server does", () => {
    write("packages/ui/app/page.tsx", new Date("2026-01-03"));

    expect(checkout.run(SCRIPT, [], { FAIL: "ui:build" }).status).toBe(1);
    expect(calls()).toEqual(["ui:build []"]);
    expect(checkout.run(SCRIPT, [], { FAIL: "exec" }).status).toBe(1);
  });

  it("builds the documentation the first time, and goes on when it cannot", () => {
    checkout.delete("docs/site/data/nav.json");
    const run = checkout.run(SCRIPT, [], { FAIL: "docs:build" });

    expect(run.status).toBe(0);
    expect(run.stdout).toContain("Building the documentation (first run)…\n");
    expect(run.stderr).toBe("The documentation could not be built: /docs explains how to build it.\n");
    expect(calls()).toEqual(["docs:build []", `exec next start -H 127.0.0.1 -p 3000 [${checkout.root}]`]);
  });

  it("runs the development server with --dev, after the types of the schema", () => {
    checkout.delete(BUILD_ID);

    expect(checkout.run(SCRIPT, ["--dev"]).status).toBe(0);

    expect(calls()).toEqual([
      "exec tsc -b packages/schema packages/i18n []",
      `exec next dev -H 127.0.0.1 -p 3000 [${checkout.root}]`,
    ]);

    expect(checkout.run(SCRIPT, ["--dev"], { FAIL: "exec" }).status).toBe(1);
    expect(calls()).toHaveLength(3);
  });
});

describe("staleBuild", () => {
  it("says why the UI must be built, and nothing when it is up to date", () => {
    expect(staleBuild(checkout.root)).toBeNull();
    write("packages/ui/dist/new.js", new Date("2026-01-03"));
    symlinkSync("missing", checkout.file("packages/ui/link"));
    expect(staleBuild(checkout.root)).toBeNull();
    write("packages/schema/src/index.ts", new Date("2026-01-03"));
    expect(staleBuild(checkout.root)).toBe("the sources changed since the last build");
    checkout.delete(BUILD_ID);
    expect(staleBuild(checkout.root)).toBe("first run");
  });

  it.each(["docs/components/DocsPager.tsx", "docs/lib/doc-links.ts", "docs/types/doc-tree.ts"])(
    "counts %s, bundled with the UI",
    (file) => {
      write(file, new Date("2026-01-03"));

      expect(staleBuild(checkout.root)).toBe("the sources changed since the last build");
    },
  );
});
