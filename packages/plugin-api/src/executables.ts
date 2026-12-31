import { accessSync, constants, statSync } from "node:fs";
import path from "node:path";

const found = new Map<string, string>();

/** The file names a program may have in one folder: on Windows with each extension of PATHEXT. */
function fileNames(name: string, env: NodeJS.ProcessEnv): string[] {
  if (process.platform !== "win32" || path.extname(name) !== "") {
    return [name];
  }

  const extensions = (env["PATHEXT"] ?? ".EXE;.CMD;.BAT;.COM").split(";").filter(Boolean);

  return extensions.map((ext) => name + ext);
}

function isExecutable(file: string): boolean {
  try {
    if (!statSync(file).isFile()) {
      return false;
    }

    if (process.platform !== "win32") {
      accessSync(file, constants.X_OK);
    }

    return true;
  } catch {
    return false;
  }
}

/**
 * The absolute path of a program in the absolute folders of PATH, or undefined when there is none. The current folder
 * is never searched, not even through an empty or relative entry of PATH: on Windows a plain program name would also
 * find a `git.exe` or `dotnet.exe` committed to the analysed project when the process runs in it.
 */
export function findExecutable(name: string, env: NodeJS.ProcessEnv = process.env): string | undefined {
  const cached = found.get(name);

  if (cached) {
    return cached;
  }

  for (const dir of (env["PATH"] ?? env["Path"] ?? "").split(path.delimiter)) {
    if (!dir || !path.isAbsolute(dir)) {
      continue;
    }

    const file = fileNames(name, env)
      .map((fileName) => path.join(dir, fileName))
      .find(isExecutable);

    if (file) {
      found.set(name, file);

      return file;
    }
  }

  return undefined;
}
