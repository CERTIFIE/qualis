/** The input ended (Ctrl+D, or a pipe with too few lines) before a question was answered. */
export class InputEndedError extends Error {
  constructor() {
    super("no answer: the input ended");
  }
}
