import path from "node:path";
import type { EnvironmentRead } from "./environment-read.js";

/** The variables named by the files that describe an environment: `.env.example` and Docker Compose files. */
export class TemplateReads {
  static readonly PATTERNS = [
    "**/.env.{example,sample,template,dist}",
    "**/.env.*.{example,sample,template,dist}",
    "**/{example,sample,template}.env",
    "**/{compose,docker-compose}{,.*}.{yml,yaml}",
  ];

  private static readonly DECLARATION = /^\s*(?:export\s+)?([A-Za-z_]\w*)\s*=/;
  private static readonly COMMENT = /(?:^|\s)#.*$/;
  /** `$A`, `${A}`, `${A:-default}`; `$$` is a dollar sign. */
  private static readonly SUBSTITUTION = /\$(?:\$|\{([A-Za-z_]\w*)(?=(:?[-+][^}])?)|([A-Za-z_]\w*))/g;

  static find(file: string, content: string): EnvironmentRead[] {
    const isCompose = /\.ya?ml$/.test(path.posix.basename(file));

    return content.split("\n").flatMap((text, i) => {
      return isCompose ? TemplateReads.substituted(text, i + 1) : TemplateReads.declared(text, i + 1);
    });
  }

  private static declared(text: string, line: number): EnvironmentRead[] {
    const name = TemplateReads.DECLARATION.exec(text)?.[1];

    return name === undefined ? [] : [{ name, line, kind: "template", hasDefault: false }];
  }

  private static substituted(text: string, line: number): EnvironmentRead[] {
    return [...text.replace(TemplateReads.COMMENT, "").matchAll(TemplateReads.SUBSTITUTION)].flatMap(
      // A default that is not empty, or a text that is there only when the variable is.
      ([, braced, optional, plain]) => {
        const name = braced ?? plain;

        return name === undefined ? [] : [{ name, line, kind: "code" as const, hasDefault: optional !== undefined }];
      },
    );
  }
}
