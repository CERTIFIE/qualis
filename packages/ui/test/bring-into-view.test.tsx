// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BringIntoView } from "../components/hero/IssueDetail/components/BringIntoView.tsx";

const scrollIntoView = vi.fn<(options?: ScrollIntoViewOptions | boolean) => void>();
const scrollTo = vi.fn<() => void>();

beforeEach(() => {
  // jsdom has no layout: it has no scrolling, and every element is at 0.
  Element.prototype.scrollIntoView = scrollIntoView;
  Element.prototype.scrollTo = scrollTo;
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  scrollIntoView.mockClear();
  scrollTo.mockClear();
});

describe("the details of an issue", () => {
  const openAt = (top: number) => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, top, 300, 400));

    render(
      <aside>
        <BringIntoView />
      </aside>,
    );
  };

  it.each([-1, innerHeight - 100])("scroll into sight from %i pixels", (top) => {
    openAt(top);

    expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({ block: "start" });
  });

  it("stay where they are when they are in sight, from their start", () => {
    openAt(100);

    expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ top: 0 });
    expect(scrollIntoView).not.toHaveBeenCalled();
  });
});
