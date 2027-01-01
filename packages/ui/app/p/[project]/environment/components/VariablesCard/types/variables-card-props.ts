import type { EnvironmentVariable } from "@qualis/schema";
import type { LoadedProject } from "@/types/loaded-project";

/** Props of VariablesCard and of its table. */
export interface VariablesCardProps {
  variables: EnvironmentVariable[];
  loaded: LoadedProject;
}
