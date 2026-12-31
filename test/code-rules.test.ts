import { describe, expect, it } from "vitest";
import { kebab, offenders } from "./code-rules.js";
import { componentFolders, entersComponent, misplaced } from "./component-folders.js";
import { NOT_YET_ONE_PER_FILE } from "./not-yet-one-per-file.js";

/** The file exempt from the rule for good (CLAUDE.md, "Approved deviations"). */
const EXEMPT = "packages/cli/src/bin.ts";

describe('one class or interface per file (CLAUDE.md, "Readable code")', () => {
  const found = offenders();

  it("holds for every new or refactored file", () => {
    const fresh = [...found].filter(([file]) => file !== EXEMPT && !NOT_YET_ONE_PER_FILE.includes(file));

    expect(Object.fromEntries(fresh)).toEqual({});
  });

  it("removes a file from NOT_YET_ONE_PER_FILE once it follows the rule: the list only shrinks", () => {
    expect(NOT_YET_ONE_PER_FILE.filter((file) => !found.has(file))).toEqual([]);
  });

  it("exempts only a file that needs it", () => {
    expect(found.has(EXEMPT)).toBe(true);
  });

  it("names a file after its class or interface", () => {
    expect(["RuleSet", "HttpClient", "SARIFReport", "Report"].map(kebab)).toEqual([
      "rule-set",
      "http-client",
      "sarif-report",
      "report",
    ]);
  });
});

describe('the folder of a component (CLAUDE.md, "The web UI")', () => {
  it("holds what only that component uses, at most two levels deep, and is entered by its index", () => {
    expect(Object.fromEntries(misplaced())).toEqual({});
  });

  it("knows the components a file is in", () => {
    expect(componentFolders("a/components/Card/components/Head/types/head-props.ts")).toEqual([
      "a/components/Card",
      "a/components/Card/components/Head",
    ]);
  });

  it("lets a component import its own files, and only the index of another one", () => {
    expect(entersComponent("a/Card/index.tsx", "a/Card/types/card-props.ts")).toBe(false);
    expect(entersComponent("a/Card/index.tsx", "a/Card/components/Head/index.tsx")).toBe(false);
    expect(entersComponent("a/Page.tsx", "a/Card/index.tsx")).toBe(false);
    expect(entersComponent("a/Page.tsx", "a/Card/types/card-props.ts")).toBe(true);
    expect(entersComponent("a/Card/index.tsx", "a/Card/components/Head/lib/size.ts")).toBe(true);
    expect(entersComponent("a/Page.tsx", "a/Card/components/Head/index.tsx")).toBe(true);
  });
});
