/** The time of the dependency check: the waits between requests and their deadlines. */
export interface Clock {
  /** Milliseconds since the epoch. */
  now(): number;
  sleep(ms: number): Promise<void>;
}
