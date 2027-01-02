import path from "node:path";
import ts from "typescript";

/** The declarations of the language and of the DOM, by version and file: no program changes them. */
const LIBRARY = new Map<string, ts.SourceFile>();

/**
 * The compiler host of TypeScript, which reads each of its own `lib.*.d.ts` once for all the programs of the process:
 * reading them takes longer than most projects do, and a solution has a program for each project. Without a
 * `tsconfig.json` the types of `node_modules/@types` are the project's, not those of the folder Qualis was started in.
 */
export function compilerHost(options: ts.CompilerOptions, baseDir: string): ts.CompilerHost {
  const host = ts.createCompilerHost(options);
  const folder = path.normalize(host.getDefaultLibLocation?.() ?? path.dirname(host.getDefaultLibFileName(options)));
  const read = host.getSourceFile.bind(host);

  host.getCurrentDirectory = () => baseDir;

  host.getSourceFile = (file, version, ...rest) => {
    if (path.normalize(path.dirname(file)) !== folder) {
      return read(file, version, ...rest);
    }

    const settings = typeof version === "object" ? version : { languageVersion: version };
    const key = JSON.stringify([file, settings.languageVersion, settings.impliedNodeFormat, settings.jsDocParsingMode]);
    const known = LIBRARY.get(key) ?? read(file, version, ...rest);

    if (known) {
      LIBRARY.set(key, known);
    }

    return known;
  };

  return host;
}
