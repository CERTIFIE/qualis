import path from "node:path";
import type { EnvironmentLanguage } from "./environment-language.js";

/** The languages whose reads of environment variables are recognised, also when no plugin analyses them. */
export class EnvironmentLanguages {
  private static readonly C_TOKENS =
    /\\[\s\S]|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|(?<comment>\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))/g;

  /**
   * With template literals, which span more lines, and regular expressions, where a quote opens nothing: a slash after
   * an operator or an open bracket starts one.
   */
  private static readonly SCRIPT_TOKENS =
    /\\[\s\S]|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\[\s\S]|[^`\\])*(?:`|$)|(?<comment>\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|\/(?<=[(=,:!&|?{;[]\s{0,40}\/)(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\[\n])+\//g;

  /** With the raw strings of Go. */
  private static readonly GO_TOKENS =
    /\\[\s\S]|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\[\s\S]|[^`\\])*(?:`|$)|(?<comment>\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))/g;

  private static readonly HASH_TOKENS = /\\[\s\S]|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|(?<comment>#[^\n]*)/g;

  private static readonly PYTHON_TOKENS =
    /\\[\s\S]|(?<comment>"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|#[^\n]*)|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g;

  private static readonly PHP_TOKENS =
    /\\[\s\S]|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|(?<comment>\/\/[^\n]*|#[^\n]*|\/\*[\s\S]*?(?:\*\/|$))/g;

  private static readonly ALL: readonly EnvironmentLanguage[] = [
    {
      extensions: [".js", ".cjs", ".mjs", ".jsx", ".ts", ".cts", ".mts", ".tsx", ".vue", ".svelte", ".astro"],
      tokens: EnvironmentLanguages.SCRIPT_TOKENS,
      calls: /\b(?:(?:process\??\.env|import\.meta\.env|Bun\.env)(?:\?\.)?\[|Deno\.env\.get\()/g,
      // The last names are values of Vite, not variables.
      members: /\b(?:(?:process\??\.env|Bun\.env)[!?]?\.|import\.meta\.env\??\.(?!(?:MODE|DEV|PROD|SSR|BASE_URL)\b))/g,
      whole: /\b(?:process\??\.env|import\.meta\.env|Bun\.env)\b(?![!?]?\.|(?:\?\.)?\[)/g,
    },
    {
      extensions: [".cs"],
      tokens: EnvironmentLanguages.C_TOKENS,
      calls: /\bEnvironment\.GetEnvironmentVariables?\(/g,
    },
    {
      extensions: [".py"],
      tokens: EnvironmentLanguages.PYTHON_TOKENS,
      calls: /\b(?:environ\[|environ\.get\(|getenv\()/g,
    },
    {
      extensions: [".go"],
      tokens: EnvironmentLanguages.GO_TOKENS,
      calls: /\bos\.(?:Getenv|LookupEnv)\(/g,
    },
    {
      extensions: [".java", ".kt", ".kts", ".scala", ".groovy"],
      tokens: EnvironmentLanguages.C_TOKENS,
      calls: /\bSystem\.getenv\(/g,
    },
    {
      extensions: [".rb"],
      tokens: EnvironmentLanguages.HASH_TOKENS,
      calls: /\bENV(?:\[|\.fetch\()/g,
      fallback: /^\s*\)\s*(?:\{|do\b)/,
    },
    {
      extensions: [".php"],
      tokens: EnvironmentLanguages.PHP_TOKENS,
      calls: /(?:\bgetenv\(|(?<![\w>:$])env\(|\$_ENV\[)/g,
    },
    {
      extensions: [".rs"],
      tokens: EnvironmentLanguages.C_TOKENS,
      calls: /\benv::var(?:_os)?\(/g,
      fallback: /^\s*\)\s*(?:\.ok\(\)\s*)?\.unwrap_or/,
    },
  ];

  /** The language of a file; undefined when it is none of these. */
  static of(file: string): EnvironmentLanguage | undefined {
    const extension = path.posix.extname(file);

    return EnvironmentLanguages.ALL.find((language) => language.extensions.includes(extension));
  }

  /** The patterns of the files of every language. */
  static patterns(): string[] {
    return EnvironmentLanguages.ALL.flatMap(({ extensions }) => extensions.map((extension) => `**/*${extension}`));
  }
}
