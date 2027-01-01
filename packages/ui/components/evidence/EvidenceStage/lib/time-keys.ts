/** The keys that go through time: where each one leads from a place (0: latest). */
export class TimeKeys {
  private static readonly EVERYWHERE: Readonly<Record<string, number>> = { ArrowLeft: 1, ArrowRight: -1 };
  /** These also scroll the page, so they fly only from inside the stage. */
  private static readonly ON_STAGE: Readonly<Record<string, number>> = {
    ArrowUp: 1,
    ArrowDown: -1,
    Home: Infinity,
    End: -Infinity,
  };

  /** How many places back in time a key goes; undefined when it is not for the stage. */
  static steps(event: KeyboardEvent, stage: HTMLElement | null): number | undefined {
    const { target } = event;
    const isCombined = event.altKey || event.ctrlKey || event.metaKey || event.shiftKey;

    if (event.defaultPrevented || isCombined || !(target instanceof HTMLElement) || TimeKeys.isTaken(target)) {
      return undefined;
    }

    return TimeKeys.EVERYWHERE[event.key] ?? (stage?.contains(target) ? TimeKeys.ON_STAGE[event.key] : undefined);
  }

  /** Whether the element uses the arrows itself: a field, or something in a dialog. */
  private static isTaken(element: HTMLElement): boolean {
    return (
      element.closest("input, select, textarea, dialog, [role=dialog], [role=tablist], [contenteditable]") !== null
    );
  }
}
