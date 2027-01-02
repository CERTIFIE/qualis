import { PROJECT_TAGS, type ProjectTag } from "@qualis/schema";
import { CodeText } from "../environment/code-text.js";
import { EnvironmentLanguages } from "../environment/environment-languages.js";
import type { ProjectTags } from "./project-tags.js";
import { TagPackages } from "./tag-packages.js";

/** What a file can show: a tag, or something that makes an API of a server. */
type Sign = Exclude<ProjectTag, "api"> | "open-api" | "api-description" | "api-version";

/** What some files, or the code in them, show. */
type SignPattern = {
  sign: Sign;
  pattern: RegExp;
  /** What the same file must have too. */
  also?: RegExp;
};

/**
 * Finds what a project is made of from the packages it uses, the names of its files and its code. An `api` is a
 * server that programs of others can call: it accepts their keys, gives them tokens, receives their webhooks, answers
 * to the pages of every site, or describes its functions and gives them a version.
 */
export class TagFinder {
  /** The files the finder reads. */
  static readonly PATTERNS: readonly string[] = [...TagPackages.PATTERNS, ...EnvironmentLanguages.patterns()];

  private static readonly NAMES: readonly SignPattern[] = [
    { sign: "frontend", pattern: /\.(?:cshtml|razor|vue|svelte|astro|jsx|tsx|css|scss|sass|less)$/ },
    { sign: "frontend", pattern: /(?:^|\/)index\.html$|(?<!mailer(?:\/\w{1,80})?)\.html\.(?:erb|haml|slim)$/ },
    { sign: "backend", pattern: /(?:^|\/)(?:config\.ru|Global\.asax|serverless\.ya?ml)$/ },
    // The routes of Next.js, SvelteKit and Nuxt.
    { sign: "backend", pattern: /(?:^|\/)app\/(?:.+\/)?route\.[jt]s$|(?:^|\/)pages\/api\/.+\.[jt]s$/ },
    { sign: "backend", pattern: /(?:^|\/)\+(?:page\.)?server\.[jt]s$|(?:^|\/)server\/(?:api|routes)\/.+\.[jt]s$/ },
    { sign: "database", pattern: /\.(?:sql|sqlproj|edmx|prisma)$|(?:^|\/)db\/(?:schema\.rb|migrate\/.+\.rb)$/ },
    { sign: "database", pattern: /(?:^|\/)Migrations\/.+\.cs$/ },
    { sign: "open-api", pattern: /(?:^|\/)webhooks?(?:\/.*)?\/(?:route|index|\+server)\.[jt]s$/ },
    { sign: "open-api", pattern: /(?:^|\/)\w*webhooks?_?controller\.(?:rb|cs)$/i },
    { sign: "api-description", pattern: /(?:^|\/)(?:openapi|swagger)[\w.-]*\.(?:json|ya?ml)$/i },
  ];

  private static readonly CODE: readonly SignPattern[] = [
    { sign: "backend", pattern: /\bcreateServer\(/, also: /["'](?:node:)?http(?:s|2)?["']/ },
    { sign: "backend", pattern: /\b(?:Bun|Deno)\.serve\(|^["']use server["']/m },
    // The key of the caller is read, not sent: `request.headers["x-api-key"]`, `Request.Headers.TryGetValue(…)`.
    {
      sign: "open-api",
      pattern: /\b(?:req|request)[.\w]{0,30}[[(]\s{0,10}["'](?:HTTP_)?X[-_]API[-_]KEY["'](?!\s{0,10}\]\s{0,10}=[^=])/i,
    },
    // Every site can read the answers.
    { sign: "open-api", pattern: /["']Access-Control-Allow-Origin["'\]:,=\s]{1,10}["']\*["']/i },
    { sign: "open-api", pattern: /\.use\(\s*cors\(\s*\)|\bAllowAnyOrigin\(\)|^[ \t]*origins[ (]{1,4}["']\*["']/m },
    {
      sign: "open-api",
      pattern: /(?:\.post|\.all|\bMapPost|\bHttpPost|\bRoute|^[ \t]*post)[ (\n]{1,20}["'`][\w/:{}-]{0,80}webhooks?\b/im,
    },
    { sign: "api-version", pattern: /["'`]\/?(?:api\/)?v\d{1,2}(?:\/|["'`])|\bnamespace\s+:v\d|\[ApiVersion\(/ },
  ];

  /** The first file that shows each sign. */
  private readonly found = new Map<Sign, string>();

  /** Looks at the name of a file, also of one that is not read. */
  addName(file: string): void {
    this.addMatches(file, file, TagFinder.NAMES);
  }

  /** Looks at the packages or at the code of a file. */
  addContent(file: string, content: string): void {
    const language = EnvironmentLanguages.of(file);

    for (const use of TagPackages.uses(file, content)) {
      this.add(use, file);
    }

    if (language) {
      this.addMatches(file, new CodeText(content, language.tokens), TagFinder.CODE);
    }
  }

  /** What the files seen so far show. */
  tags(): ProjectTags {
    const files: ProjectTags["files"] = {};

    for (const tag of PROJECT_TAGS) {
      const file = tag === "api" ? this.apiFile() : this.found.get(tag);

      if (file !== undefined) {
        files[tag] = file;
      }
    }

    return { tags: PROJECT_TAGS.filter((tag) => files[tag] !== undefined), files };
  }

  /** The file that shows that others can call the server. */
  private apiFile(): string | undefined {
    if (!this.found.has("backend")) {
      return undefined;
    }

    // Many servers describe their functions for their own pages: a version is for programs that cannot change with them.
    const described = this.found.has("api-version") ? this.found.get("api-description") : undefined;

    return this.found.get("open-api") ?? described;
  }

  private addMatches(file: string, text: string | CodeText, patterns: readonly SignPattern[]): void {
    for (const { sign, pattern, also } of patterns) {
      if (!this.found.has(sign) && TagFinder.has(text, pattern) && (!also || TagFinder.has(text, also))) {
        this.found.set(sign, file);
      }
    }
  }

  /** Whether a text has a match; one in the middle of a string of the code is an example, or a message. */
  private static has(text: string | CodeText, pattern: RegExp): boolean {
    if (typeof text === "string") {
      return pattern.test(text);
    }

    const matches = [...text.text.matchAll(new RegExp(pattern, `${pattern.flags}g`))];

    return matches.some(({ index }) => !text.isText(index));
  }

  private add(sign: Sign, file: string): void {
    if (!this.found.has(sign)) {
      this.found.set(sign, file);
    }
  }
}
