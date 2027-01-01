import { readFileSync } from "node:fs";

/** What `scripts/read-cops.rb` takes from the default configuration of the gems. */
export interface Cop {
  /** `Lint/Debugger`. */
  name: string;
  /** The gem that has it: `rubocop`, `rubocop-rails`, `rubocop-performance`. */
  gem: string;
  description: string;
  /** False for the cops RuboCop leaves off; those it calls pending, new ones, count as on. */
  onByDefault: boolean;
  /** The files it looks at, where not all. */
  Include?: string[];
  Exclude?: string[];
}

export const COPS: readonly Cop[] = JSON.parse(readFileSync(new URL("../cops.json", import.meta.url), "utf8")) as Cop[];
