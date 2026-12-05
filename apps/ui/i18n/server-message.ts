import type { Messages } from "./messages";

/** A key of the `server` dictionary: the text of every message the server sends or stores. */
export type ServerKey = keyof Messages["server"];

export type MessageValues = Record<string, string | number>;

/** What translateMessage needs: the `server` part of the dictionary, from useTranslations, getTranslations or createTranslator. */
export type ServerTranslate = (key: ServerKey, values?: MessageValues) => string;

/** A message the server produces: a dictionary key and its values, translated where it is shown. */
export interface ServerMessage {
  key: ServerKey;
  values?: MessageValues;
  /** Messages that explain this one, shown after it. */
  details?: ServerMessage[];
}

export function serverMessage(key: ServerKey, values?: MessageValues, details?: ServerMessage[]): ServerMessage {
  const message: ServerMessage = { key };

  if (values) {
    message.values = values;
  }

  if (details?.length) {
    message.details = details;
  }

  return message;
}

/** The text of a server message in the translator's language, its details after a colon. */
export function translateMessage(t: ServerTranslate, message: ServerMessage): string {
  const text = t(message.key, message.values);

  if (!message.details?.length) {
    return text;
  }

  return `${text}: ${message.details.map((d) => translateMessage(t, d)).join("; ")}`;
}

/** An error whose text is a dictionary key, so that whoever shows it can translate it. */
export class AppError extends Error {
  readonly detail: ServerMessage;

  constructor(key: ServerKey, values?: MessageValues) {
    super(key);
    this.name = "AppError";
    this.detail = serverMessage(key, values);
  }
}
