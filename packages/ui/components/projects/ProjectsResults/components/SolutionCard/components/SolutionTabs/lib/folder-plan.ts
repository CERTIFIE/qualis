/** Which projects of a solution have a sheet of their own. The others are in the list that the last sheet opens. */
export class FolderPlan {
  private static readonly BEHIND = 2;
  private static readonly ROOM = 5;
  private static readonly ROOM_ON_A_PHONE = 4;

  /** How many projects have a sheet: all when they fit, else one place goes to the list. */
  static sheets(projects: number, isNarrow: boolean): number {
    const room = isNarrow ? FolderPlan.ROOM_ON_A_PHONE : FolderPlan.ROOM;

    return projects > room ? room - 1 : projects;
  }

  /** The sheets in two rows, one behind the other. */
  static rows<T>(sheets: T[]): { behind: T[]; front: T[] } {
    return { behind: sheets.slice(0, FolderPlan.BEHIND), front: sheets.slice(FolderPlan.BEHIND) };
  }
}
