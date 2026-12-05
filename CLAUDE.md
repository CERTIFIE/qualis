# Qualis: notes for coding agents

Read [CONTRIBUTING.md](CONTRIBUTING.md) first: it describes the repository layout, the commands and the code style. The code style is mandatory:

- Braces on every `if`, `else`, `for`, `while` and `do`, even around a single statement. TypeScript keeps `{` on the line of the statement; C# puts `{` on its own line.
- Blank lines around blocks, after declarations and before `return`/`throw`.
- No file over 256 lines of code: split it into modules, classes or components.
- Interfaces and dependency injection where an implementation may change.
- Web UI (`apps/ui`): one React component per file, Tailwind classes, as little custom CSS as possible. Read `apps/ui/AGENTS.md` before changing Next.js code.
- No text in the code: every message of the UI and the server is a key of `apps/ui/i18n/messages/{en,it}`, added to both languages.

Before pushing, run `pnpm lint`, `pnpm typecheck` and `pnpm test`; none of them may fail. A refactoring does not change behaviour.
