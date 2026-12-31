import { describe, expect, it } from "vitest";
import { RULES } from "../src/rules.js";

describe("equivalent rules of the .NET analyzers", () => {
  const definitions = RULES.map((r) => r.definition);

  it("name .NET analyzer ids: CA (Microsoft code analysis) and VSTHRD (Visual Studio threading)", () => {
    const names = definitions.flatMap((d) => Object.entries(d.equivalents ?? {}));

    expect(names.filter(([key]) => key !== "dotnet")).toEqual([]);
    expect(names.flatMap(([, ids]) => ids).filter((id) => !/^(CA\d{4}|VSTHRD\d{3})$/.test(id))).toEqual([]);
  });

  it("cover the rules that have a well-known analyzer counterpart", () => {
    expect(definitions.filter((d) => !d.equivalents).map((d) => d.id)).toEqual([
      "csharp:no-hardcoded-credentials",
      "csharp:no-empty-catch",
      "csharp:cognitive-complexity",
      "csharp:too-many-parameters",
      "csharp:file-too-long",
      "csharp:todo-comment",
      "csharp:commented-out-code",
    ]);
  });
});
