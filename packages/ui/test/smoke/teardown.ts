import { rm } from "node:fs/promises";

/** Removes the demo projects the run has written. */
export default async function teardown(): Promise<void> {
  const root = process.env.QUALIS_SMOKE_ROOT;

  if (root?.includes("qualis-smoke-")) {
    await rm(root, { recursive: true, force: true });
  }
}
