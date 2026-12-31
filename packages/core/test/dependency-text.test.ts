import { describe, expect, it } from "vitest";
import { LockText } from "../src/dependencies/lock-text.js";

describe("manifest text helpers", () => {
  it("cut a value at a character", () => {
    expect(LockText.beforeFirst("1.2.3(react@18)", "(")).toBe("1.2.3");
    expect(LockText.beforeFirst("1.2.3", "(")).toBe("1.2.3");
  });

  it("remove one leading and one trailing quote", () => {
    expect(LockText.withoutQuotes('"/lodash/4.17.15"')).toBe("/lodash/4.17.15");
    expect(LockText.withoutQuotes("'a'")).toBe("a");
    expect(LockText.withoutQuotes("plain")).toBe("plain");
    expect(LockText.withoutQuotes('"')).toBe("");
  });

  it("recognise an indented key line, one line at a time", () => {
    expect(LockText.isIndentedKey("  packages/core:  ", "packages/core")).toBe(true);
    expect(LockText.isIndentedKey("packages/core:", "packages/core")).toBe(false);
    expect(LockText.isIndentedKey("  packages/core: 1", "packages/core")).toBe(false);
  });
});

describe("yamlKeyValue", () => {
  it.each([
    ["lockfileVersion: '9.0'", { key: "lockfileVersion", value: "'9.0'" }],
    ["importers:", { key: "importers", value: undefined }],
    ["'@babel/core@7.0.0':", { key: "@babel/core@7.0.0", value: undefined }],
    ['"a:b": c', { key: "a:b", value: "c" }],
    ["'it''s': x", { key: "it''s", value: "x" }],
    ['"say \\"hi\\"": x', { key: 'say \\"hi\\"', value: "x" }],
  ])("reads %s", (line, expected) => {
    expect(LockText.yamlKeyValue(line)).toEqual(expected);
  });

  it.each(["- item", "no colon here", "a:b", ": value"])("refuses %s", (line) => {
    expect(LockText.yamlKeyValue(line)).toBeNull();
  });

  it("is linear on a long unterminated quoted key", () => {
    const started = Date.now();

    expect(LockText.yamlKeyValue(`'${"x".repeat(100_000)}`)).toBeNull();
    expect(Date.now() - started).toBeLessThan(1000);
  });
});

describe("yarnDependency", () => {
  it.each([
    ['lodash "^4.17.0"', { name: "lodash", range: "^4.17.0" }],
    ['"@babel/core" "^7.0.0"', { name: "@babel/core", range: "^7.0.0" }],
    ["lodash: ^4.17.0", { name: "lodash", range: "^4.17.0" }],
    ['"@scope/pkg": "npm:1.0.0"', { name: "@scope/pkg", range: "npm:1.0.0" }],
  ])("reads %s", (line, expected) => {
    expect(LockText.yarnDependency(line)).toEqual(expected);
  });

  it.each(['"lodash "^4"', "lodash", '@ "1"', 'lodash ""', 'lodash "a"b"'])("refuses %s", (line) => {
    expect(LockText.yarnDependency(line)).toBeNull();
  });
});
