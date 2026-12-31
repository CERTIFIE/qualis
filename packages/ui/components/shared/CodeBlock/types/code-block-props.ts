import type { ReactNode } from "react";

/** Props of CodeBlock. */
export interface CodeBlockProps {
  /** What the code is, above it. */
  heading: ReactNode;
  /** What its button copies. */
  text: string;
  children: ReactNode;
}
