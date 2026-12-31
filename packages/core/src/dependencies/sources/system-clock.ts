import type { Clock } from "./clock.js";

/** The real time. A test passes a clock whose sleep returns at once, so that it never depends on timers. */
export class SystemClock implements Clock {
  now(): number {
    return Date.now();
  }

  sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
