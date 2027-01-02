import { readFileSync } from "node:fs";

/** A controller: the class it extends, and whether it speaks of a user who signed in. */
type Controller = { parent: string; isGuarded: boolean };

const CLASS = /^[ \t]*class[ \t]+([\w:]+)[ \t]*<[ \t]*([\w:]+)/gm;
const GUARDS =
  /authenti|authori[sz]|current_user|signed_in|logged_in|require_(user|login|admin)|login_required|basic_auth|api_key|verify_(token|signature)|doorkeeper/i;
/** `authenticate :user do` in the routes. */
const GUARDED_ROUTES = /^[ \t]*(authenticate|authenticated|constraints)\b.*\bdo\b/m;

const FRAMEWORK = /^(::)?ActionController::(Base|API|Metal)$/;

const lastName = (name: string) => name.split("::").at(-1) ?? name;

/** What the rules know about the controllers of a project besides the file they look at. */
export class ProjectFacts {
  private readonly controllers = new Map<string, Controller>();
  private isGuarded = false;

  constructor(contents: readonly string[]) {
    for (const text of contents) {
      this.isGuarded ||= text.includes("routes.draw") && GUARDED_ROUTES.test(text);

      for (const [, name = "", parent = ""] of text.matchAll(CLASS)) {
        if (name.endsWith("Controller")) {
          this.add(lastName(name), { parent, isGuarded: GUARDS.test(text) });
        }
      }
    }
  }

  /** The facts of the files of a project. A file that cannot be read has its own warning, when it is analysed. */
  static of(files: readonly { absolutePath: string }[]): ProjectFacts {
    return new ProjectFacts(files.map(({ absolutePath }) => ProjectFacts.read(absolutePath)));
  }

  /** Whether nothing asks for a user before the actions of a controller, neither in the ones it extends. */
  isOpen(name: string): boolean {
    const seen = new Set<string>();
    let current = lastName(name);

    while (!this.isGuarded && !seen.has(current)) {
      const controller = this.controllers.get(current);

      if (!controller || controller.isGuarded) {
        return false;
      }

      if (FRAMEWORK.test(controller.parent)) {
        return true;
      }

      seen.add(current);
      current = lastName(controller.parent);
    }

    return false;
  }

  /** Two controllers can have the same name in two modules: one that asks for a user is enough. */
  private add(name: string, controller: Controller): void {
    const known = this.controllers.get(name);

    this.controllers.set(name, { ...controller, isGuarded: controller.isGuarded || (known?.isGuarded ?? false) });
  }

  private static read(file: string): string {
    try {
      return readFileSync(file, "utf8");
    } catch {
      return "";
    }
  }
}
