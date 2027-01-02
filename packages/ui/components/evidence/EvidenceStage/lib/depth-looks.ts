/** How an evidence looks by its place behind the one in front, as Tailwind classes. */
export class DepthLooks {
  /** In front of the first one: it has flown past the reader. */
  static readonly PAST = -1;
  /** Behind the last one that is seen: where the others come from. */
  static readonly HIDDEN = 6;
  /** Further ones show only their title, so they load no document yet. */
  static readonly LAST_WITH_DOCUMENT = 3;
  /** An evidence that has flown past stays for the steps its exit lasts. */
  static readonly FIRST_KEPT = -4;
  private static readonly BY_DEPTH: Readonly<Record<number, string>> = {
    [-1]: "pointer-events-none translate-y-[190px] scale-150 opacity-0",
    0: "",
    1: "-translate-y-[44px] scale-[0.93] after:opacity-16 phone:-translate-y-[34px]",
    2: "-translate-y-[82px] scale-[0.865] after:opacity-32 phone:-translate-y-[63px]",
    3: "-translate-y-[115px] scale-[0.805] after:opacity-47 phone:-translate-y-[88px]",
    4: "-translate-y-[143px] scale-75 after:opacity-60 phone:-translate-y-[109px]",
    5: "-translate-y-[167px] scale-70 after:opacity-72 phone:-translate-y-[127px]",
    6: "pointer-events-none -translate-y-[186px] scale-[0.655] opacity-0 phone:-translate-y-[140px]",
  };

  /** The room above the one in front, by how many are seen behind it: as much as they stick out. */
  private static readonly ROOM: readonly string[] = [
    "mt-2",
    "mt-[52px] phone:mt-[42px]",
    "mt-[90px] phone:mt-[71px]",
    "mt-[123px] phone:mt-[96px]",
    "mt-[151px] phone:mt-[117px]",
  ];
  /** The room for all those that can be seen at once. */
  private static readonly MOST_ROOM = "mt-[175px] phone:mt-[135px]";

  static of(depth: number): string {
    return DepthLooks.BY_DEPTH[Math.min(Math.max(depth, DepthLooks.PAST), DepthLooks.HIDDEN)] ?? "";
  }

  static roomFor(older: number): string {
    return DepthLooks.ROOM[older] ?? DepthLooks.MOST_ROOM;
  }

  /** Whether the reader can see an evidence, and go to it. */
  static isSeen(depth: number): boolean {
    return depth > DepthLooks.PAST && depth < DepthLooks.HIDDEN;
  }

  /** Whether an evidence is on the stage, seen or about to be. */
  static isOnStage(depth: number): boolean {
    return depth >= DepthLooks.FIRST_KEPT && depth <= DepthLooks.HIDDEN;
  }
}
