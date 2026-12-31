import { prerender } from "react-dom/static.edge";
import type { ReactNode } from "react";
import { screen, within } from "@testing-library/react";

export type Query = Record<string, string>;

/** What Next.js gives to a page. */
export const props = <P extends Record<string, string>>(params: P, query: Query = {}) => ({
  params: Promise.resolve(params),
  searchParams: Promise.resolve(query),
});

/** Renders a page as the server does, its async parts included, and puts it in the document. */
export async function show(node: ReactNode): Promise<void> {
  const errors: unknown[] = [];
  const { prelude } = await prerender(node, {
    progressiveChunkSize: Number.POSITIVE_INFINITY,
    onError: (error) => {
      errors.push(error);
    },
  });
  const html = await new Response(prelude).text();

  if (errors.length > 0) {
    throw errors[0];
  }

  document.body.innerHTML = html;
}

/** The visible text of an element, in one line. */
export const textOf = (element: Element | null | undefined): string =>
  (element?.textContent ?? "").replaceAll(/\s+/g, " ").trim();

export const pageText = (): string => textOf(document.body);

/** The card with a title (a "?" after it is the link to its documentation), or else with a text. */
export function card(title: RegExp | string): HTMLElement {
  const isTitle = (element: Element) => {
    const text = textOf(element).replace(/\?$/, "");

    return typeof title === "string" ? text === title : title.test(text);
  };
  const found = [...screen.queryAllByRole("heading", { level: 2 }).filter(isTitle), ...screen.queryAllByText(title)]
    .map((element) => element.closest<HTMLElement>("[data-slot$=card]"))
    .find((element) => element !== null);

  if (!found) {
    throw new Error(`No card with the title ${String(title)}`);
  }

  return found;
}

/** Where the link with a name leads. */
export const linkOf = (name: RegExp | string, inside: HTMLElement = document.body): string | null =>
  within(inside).queryAllByRole("link", { name })[0]?.getAttribute("href") ?? null;
