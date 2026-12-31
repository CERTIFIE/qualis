import { expect, it } from "vitest";
import { DictionaryKeys } from "./dictionary-keys.js";

it("finds a key that no code names, whole or in a template", () => {
  const code = 't("page.code"); t(`gate.source.${metric}`); t(`gate.${scope}.${metric}`);';
  const keys = ["page.code", "gate.source.bugs", "gate.new.bugs", "gate.title", "page.old"];

  expect(DictionaryKeys.notNamed(keys, code)).toEqual(["gate.title", "page.old"]);
});

it("the dictionaries of the UI have no key that nothing uses", () => {
  expect(DictionaryKeys.unused()).toEqual([]);
});
