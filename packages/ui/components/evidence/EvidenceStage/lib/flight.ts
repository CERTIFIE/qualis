/** Where a flight through the evidence is: the one in front and the one to reach, as places in the list (0: latest). */
export class Flight {
  private static readonly SLOWEST_MS = 230;
  private static readonly FASTEST_MS = 90;
  private static readonly HASTE_MS = 25;

  constructor(
    readonly place: number,
    readonly goal: number,
  ) {}

  get hasLanded(): boolean {
    return this.place === this.goal;
  }

  /** How long the evidence in front stays before the next one: less when the goal is far. */
  get pauseMs(): number {
    return Math.max(Flight.FASTEST_MS, Flight.SLOWEST_MS - Math.abs(this.goal - this.place) * Flight.HASTE_MS);
  }

  /** The flight one evidence nearer to its goal: every one in between is seen. */
  next(): Flight {
    return new Flight(this.place + Math.sign(this.goal - this.place), this.goal);
  }

  /** The flight to another goal: it leaves at once, or turns while it flies; without motion it is already there. */
  to(wanted: number, count: number, isStill: boolean): Flight {
    const goal = Math.min(Math.max(wanted, 0), count - 1);

    if (isStill) {
      return new Flight(goal, goal);
    }

    const turned = new Flight(this.place, goal);

    return this.hasLanded ? turned.next() : turned;
  }
}
