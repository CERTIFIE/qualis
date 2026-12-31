import { describe, expect, it } from "vitest";
import { Theme } from "../lib/theme.ts";

describe("the theme", () => {
  it("is hero, light or dark as the system, until the reader chooses", () => {
    expect(Theme.parse(undefined)).toEqual(new Theme("hero", "auto", true));
  });

  it("comes back from its text", () => {
    const theme = new Theme("read", "dark", false);

    expect(theme.toString()).toBe("read.dark.still");
    expect(Theme.parse(theme.toString())).toEqual(theme);
  });

  it("ignores what it does not know", () => {
    expect(Theme.parse("neon.sepia.fast")).toEqual(new Theme("hero", "auto", true));
    expect(Theme.parse("read")).toEqual(new Theme("read", "auto", true));
  });

  it("changes one choice and keeps the others", () => {
    expect(new Theme("hero", "dark", false).with({ look: "read" }).toString()).toBe("read.dark.still");
  });
});
