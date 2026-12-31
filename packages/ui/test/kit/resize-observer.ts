/** jsdom has no layout, so no size ever changes there: `vi.stubGlobal("ResizeObserver", StillObserver)`. */
export class StillObserver implements ResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
