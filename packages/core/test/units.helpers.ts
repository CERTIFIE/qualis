// Shared setup of the units tests.

import type { CpdToken } from "@qualis/schema";

export const tokens = (text: string, firstLine = 1): CpdToken[] =>
  text.split("\n").flatMap((line, i) =>
    line.split(/\s+/).filter(Boolean).map((image) => ({ image, startLine: firstLine + i, endLine: firstLine + i })),
  );

export const block = Array.from({ length: 12 }, (_, i) => `let v${i} = compute ( a${i} , b${i} ) ;`).join("\n");
