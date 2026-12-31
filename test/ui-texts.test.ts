import { expect, it } from "vitest";
import { UiTexts } from "./ui-texts.js";

it("finds a text written in the code, wherever a reader sees it", () => {
  const found = (source: string) => UiTexts.inSource("a.tsx", source).map((entry) => entry.replace(/^a\.tsx:1 /, ""));

  expect(found("const a = <p>No issues</p>;")).toEqual(["No issues"]);
  expect(found('const a = <p>{ok ? "Yes" : t("rule.no")}</p>;')).toEqual(["Yes"]);
  expect(found('const a = <Tile label="Issues" sub={count || "none"} />;')).toEqual(["Issues", "none"]);
  expect(found("const a = <i title={`Copy ${name}`} />;")).toEqual(["Copy"]);
  expect(found('const a = { label: "Name" };')).toEqual(["Name"]);
  expect(found('const a = <Rich message="gate.more" className="mt-2">· {n}</Rich>;')).toEqual([]);
});

it("the UI has no text of its own: they are in packages/ui/dictionaries", () => {
  expect(UiTexts.written()).toEqual([]);
});
