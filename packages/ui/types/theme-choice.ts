import type { Look, Mode } from "@/lib/theme";

/** The choices of the reader, as the server read them. */
export interface ThemeChoice {
  look: Look;
  mode: Mode;
  moves: boolean;
}
