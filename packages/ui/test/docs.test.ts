import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { RuleTranslations } from "@docs/lib/rule-translations.ts";
import { Languages } from "@qualis/i18n";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { DocsDictionaries } from "../lib/docs-dictionaries";

let folder: string;
let docs: typeof import("../lib/docs-data").DocsData;

beforeAll(async () => {
  folder = await mkdtemp(path.join(tmpdir(), "qualis-docs-"));
  await mkdir(path.join(folder, "pages/rules"), { recursive: true });

  for (const slug of ["index", "security", "rules/no-eval"]) {
    await writeFile(path.join(folder, `pages/${slug}.json`), JSON.stringify({ slug }));
  }

  await writeFile(path.join(folder, "secret.json"), JSON.stringify({ slug: "secret" }));
  vi.stubEnv("QUALIS_DOCS_DIR", folder);
  docs = (await import("../lib/docs-data")).DocsData;
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await rm(folder, { recursive: true, force: true });
});

describe("the documentation", () => {
  it("has no navigation until it is built", async () => {
    expect(await docs.nav()).toBeNull();
    await writeFile(path.join(folder, "nav.json"), JSON.stringify({ groups: [] }));
    expect(await docs.nav()).toEqual({ groups: [] });
  });

  it("finds a page by its path, the introduction without one", async () => {
    expect(await docs.page()).toEqual({ slug: "index" });
    expect(await docs.page(["security"])).toEqual({ slug: "security" });
    expect(await docs.page(["rules", "no-eval"])).toEqual({ slug: "rules/no-eval" });
  });

  it("is in the language of the reader, in English where a translation is missing", async () => {
    const italian = Languages.byCode("it") ?? Languages.ENGLISH;
    const rule = { id: "x:one", name: "One", description: "", rationale: "" };
    const translation = { source: RuleTranslations.fingerprint(rule), name: "Uno", description: "", rationale: "" };

    expect((await docs.rules(italian)).of(rule).name).toBe("One");
    expect(await docs.search(italian)).toEqual([]);

    await mkdir(path.join(folder, "it/pages"), { recursive: true });
    await writeFile(path.join(folder, "it/pages/index.json"), JSON.stringify({ slug: "index", title: "Introduzione" }));
    await writeFile(path.join(folder, "it/rules.json"), JSON.stringify({ "x:one": translation }));

    expect(await docs.page([], italian)).toEqual({ slug: "index", title: "Introduzione" });
    expect(await docs.page(["security"], italian)).toEqual({ slug: "security" });
    expect((await docs.rules(italian)).of(rule).name).toBe("Uno");
    expect((await docs.rules(Languages.ENGLISH)).of(rule).name).toBe("One");
    expect((await DocsDictionaries.of(italian)).code.copy).toBe("Copia");
    expect(await DocsDictionaries.of(Languages.ENGLISH)).toBe(DocsDictionaries.ENGLISH);
  });

  it("has no page for an unknown path, nor for one that leaves the folder", async () => {
    for (const segments of [
      ["nope"],
      ["..", "secret"],
      ["rules", "..", "..", "secret"],
      ["%2e%2e%2fsecret"],
      ["a b"],
    ]) {
      expect([segments, await docs.page(segments)]).toEqual([segments, null]);
    }
  });
});
