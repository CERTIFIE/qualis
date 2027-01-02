import path from "node:path";
import { describe, expect, it } from "vitest";
import ts from "typescript";
import { compilerHost } from "../src/compiler-host.js";

describe("compilerHost", () => {
  it("reads the library of TypeScript once, and the files of the project every time", () => {
    const [first, second] = [compilerHost({}, "/a"), compilerHost({}, "/b")];
    const library = path.join(first.getDefaultLibLocation?.() ?? "", "lib.es5.d.ts");
    const version = ts.ScriptTarget.ES2022;

    expect(first.getSourceFile(library, version)).toBeDefined();
    expect(second.getSourceFile(library, version)).toBe(first.getSourceFile(library, version));
    expect(second.getSourceFile(library, ts.ScriptTarget.ES5)).not.toBe(first.getSourceFile(library, version));

    const own = import.meta.filename;

    expect(second.getSourceFile(own, version)).not.toBe(first.getSourceFile(own, version));
    expect(first.getSourceFile(path.join(path.dirname(library), "none.d.ts"), version)).toBeUndefined();
  });

  it("looks for the types of packages in the project, not where Qualis was started", () => {
    expect(compilerHost({}, "/project").getCurrentDirectory()).toBe("/project");
  });
});
