import { cpSync, existsSync, renameSync, rmSync } from "node:fs";
import path from "node:path";

/**
 * Runs an action that changes files it should not, and puts them back as they were, also when it fails or is
 * interrupted with Ctrl+C: a file that was not there goes.
 *
 * @param {string[]} files files or folders
 * @param {string} backup a folder that does not exist yet, on the same disk; it is removed at the end
 * @param {() => void} action
 */
export function untouched(files, backup, action) {
  const saved = files.map((file, i) => ({ file, copy: path.join(backup, String(i)), existed: existsSync(file) }));

  for (const { file, copy, existed } of saved) {
    if (existed) {
      cpSync(file, copy, { recursive: true, verbatimSymlinks: true, preserveTimestamps: true });
    }
  }

  // With a listener Ctrl+C stops the command that is running, which throws, and not this process before the end.
  const stay = () => undefined;

  process.on("SIGINT", stay);

  try {
    action();
  } finally {
    for (const { file, copy, existed } of saved) {
      rmSync(file, { recursive: true, force: true });

      if (existed) {
        renameSync(copy, file);
      }
    }

    rmSync(backup, { recursive: true, force: true });
    process.off("SIGINT", stay);
  }
}
