/** The keys that move between tabs. */
export class TabKeys {
  /** The tab a key leads to, from the current one; null for the other keys. */
  static next(key: string, current: number, count: number): number | null {
    switch (key) {
      case "ArrowRight":
        return (current + 1) % count;
      case "ArrowLeft":
        return (current + count - 1) % count;
      case "Home":
        return 0;
      case "End":
        return count - 1;
      default:
        return null;
    }
  }
}
