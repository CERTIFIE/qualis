/** Questions and answers on the terminal; replaceable in tests. */
export interface Prompt {
  /** The answer; throws InputEndedError when the input ends before it. */
  ask(question: string): Promise<string>;
  write(text: string): void;
  close(): void;
}
