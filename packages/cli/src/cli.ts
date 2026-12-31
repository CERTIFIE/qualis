import { CliManifest } from "./cli-manifest.js";
import { AnalyzeCommand } from "./commands/analyze-command.js";
import { EvidenceCommand } from "./commands/evidence-command.js";
import { InitCommand } from "./commands/init-command.js";
import { PluginCommand } from "./commands/plugin-command.js";
import { ResultCommand } from "./commands/result-command.js";
import { RulesCommand } from "./commands/rules-command.js";
import { TrustCommand } from "./commands/trust-command.js";
import { UiCommand } from "./commands/ui-command.js";
import { ValidateCommand } from "./commands/validate-command.js";
import { ExitCodes } from "./exit-codes.js";
import { HelpText } from "./help-text.js";
import { Notices } from "./report/notices.js";

/** The `qualis` command line: runs the command the arguments name. */
export class Cli {
  /** Entry point; returns the process exit code. */
  static async main(argv: string[]): Promise<number> {
    const [command, ...args] = argv;

    try {
      return await Cli.run(command, args);
    } catch (error) {
      process.stderr.write(Notices.error((error as Error).message));

      return ExitCodes.error;
    }
  }

  private static async run(command: string | undefined, args: string[]): Promise<number> {
    switch (command) {
      case "analyze":
        return await AnalyzeCommand.run(args);
      case "rules":
        return await RulesCommand.run(args);
      case "init":
        return await InitCommand.run(args);
      case "validate":
        return ValidateCommand.run(args);
      case "ui":
        return await new UiCommand().run(args);
      case "result":
        return ResultCommand.run(args);
      case "evidence":
        return await EvidenceCommand.run(args);
      case "trust":
        return new TrustCommand().run(args);
      case "plugin":
        return await new PluginCommand([CliManifest.DIR]).run(args);
      case "--version":
      case "-V":
        process.stdout.write(`${CliManifest.VERSION}\n`);

        return ExitCodes.ok;
      case undefined:
      case "help":
      case "--help":
      case "-h":
        process.stdout.write(HelpText.TEXT);

        return ExitCodes.ok;
      default:
        process.stderr.write(`Unknown command "${command}".\n\n${HelpText.TEXT}`);

        return ExitCodes.error;
    }
  }
}
