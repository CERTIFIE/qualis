// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EvidenceStage } from "../components/evidence/EvidenceStage";
import type { EvidenceView } from "../lib/projects/evidence-view";

const EVIDENCE = Array.from({ length: 12 }, (_, i): EvidenceView => ({
  id: `id${i}`,
  hasPage: true,
  hasPdf: i !== 1,
  project: "shop",
  name: "Shop",
  finishedAt: `2026-11-${30 - i}T10:00:00.000Z`,
  revision: i === 0 ? null : "0123456789abcdef",
  gate: "passed",
}));

let isStill = false;

beforeEach(() => {
  isStill = false;
  vi.useFakeTimers();
  vi.stubGlobal("matchMedia", () => ({ matches: isStill }));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const front = () => document.querySelector("[data-depth='0'] iframe")?.getAttribute("src");
/** The address of the document of an evidence. */
const page = (place: number) => `/api/evidence/shop/id${place}/evidence.html`;

/** Lets time pass a little at a time, as the page lives it: a step plans the next one only once it is drawn. */
function wait(ms: number): void {
  for (let passed = 0; passed < ms; passed += 10) {
    act(() => {
      vi.advanceTimersByTime(10);
    });
  }
}

const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });
const key = (name: string, target: Element = document.body, more: object = {}) =>
  fireEvent.keyDown(target, { key: name, ...more });

describe("the stage of the evidence", () => {
  it("opens on the latest, and does not move by itself", () => {
    render(<EvidenceStage evidence={EVIDENCE} />);
    wait(10_000);

    expect(front()).toBe(page(0));
    expect(button("Forward in time").disabled).toBe(true);
    expect(screen.getByText(/^Latest · 12 of 12 · Shop$/)).toBeTruthy();
  });

  it("goes back and forward, one at a time", () => {
    render(<EvidenceStage evidence={EVIDENCE} />);

    fireEvent.click(button("Back in time"));
    expect(front()).toBe(page(1));
    expect(screen.getByText("11 of 12 · Shop · commit 01234567")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Download the PDF" })).toBeNull();

    fireEvent.click(button("Forward in time"));
    expect(front()).toBe(page(0));
  });

  it("passes every evidence on the way to a far one", () => {
    render(<EvidenceStage evidence={EVIDENCE} />);
    fireEvent.click(button("19 Nov 2026"));

    const seen = [front()];

    for (let ms = 0; ms < 3000; ms += 10) {
      wait(10);

      if (front() !== seen.at(-1)) {
        seen.push(front());
      }
    }

    expect(seen).toHaveLength(11);
    expect(front()).toBe(page(11));
    expect(button("Back in time").disabled).toBe(true);
  });

  it("turns back while it flies", () => {
    render(<EvidenceStage evidence={EVIDENCE} />);
    key("Home", button("Back in time"));
    wait(200);
    key("End", button("Back in time"));
    wait(3000);

    expect(front()).toBe(page(0));
  });

  it("is there at once for who wants less motion", () => {
    isStill = true;
    render(<EvidenceStage evidence={EVIDENCE} />);
    fireEvent.click(button("19 Nov 2026"));

    expect(front()).toBe(page(11));
  });

  it("goes to a sheet further back", () => {
    render(<EvidenceStage evidence={EVIDENCE} />);
    const sheet = document.querySelector("[data-depth='2'] button");

    fireEvent.click(sheet ?? document.body);
    wait(1000);
    expect(front()).toBe(page(2));
  });

  it("follows the arrows, except where they have another use", () => {
    render(
      <>
        <input aria-label="Search" />
        <EvidenceStage evidence={EVIDENCE} />
      </>,
    );

    key("ArrowLeft");
    expect(front()).toBe(page(1));
    key("ArrowRight");
    expect(front()).toBe(page(0));

    key("ArrowLeft", screen.getByRole("textbox"));
    key("ArrowLeft", document.body, { altKey: true });
    key("ArrowUp");
    key("a");
    expect(front()).toBe(page(0));

    key("ArrowUp", button("Back in time"));
    expect(front()).toBe(page(1));
  });

  it("keeps on the page only the sheets near the one in front, and loads only the documents that are seen", () => {
    render(<EvidenceStage evidence={EVIDENCE} />);

    expect(document.querySelectorAll("[data-slot=evidence]")).toHaveLength(7);
    expect(screen.getAllByTitle(/./).filter((element) => element.matches("iframe"))).toHaveLength(4);
    expect(document.querySelectorAll("[data-slot=evidence][inert]")).toHaveLength(1);
  });

  it("leaves above the one in front only the room of those behind it", () => {
    isStill = true;
    const { container, rerender } = render(<EvidenceStage evidence={EVIDENCE} />);
    const room = () => container.querySelector("[data-slot=evidence-pile]")?.className;

    expect(room()).toContain("mt-[175px]");
    fireEvent.click(button("19 Nov 2026"));
    expect(room()).toMatch(/\bmt-2\b/);

    fireEvent.click(button("20 Nov 2026"));
    expect(room()).toContain("mt-[52px]");

    rerender(<EvidenceStage key="one" evidence={EVIDENCE.slice(0, 1)} />);
    expect(room()).toMatch(/\bmt-2\b/);
  });
});
