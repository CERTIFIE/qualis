"use client";

import { createContext, useContext } from "react";

// "Import project" and "Read analysis": the two ways a project gets into Qualis, available from the header,
// the projects page and the project menu.

export interface DialogsApi {
  openImport: () => void;
  openRead: () => void;
  notify: (message: string) => void;
}

export const DialogsContext = createContext<DialogsApi | null>(null);

export function useDialogs(): DialogsApi {
  const api = useContext(DialogsContext);

  if (!api) {
    throw new Error("useDialogs outside DialogsProvider");
  }

  return api;
}
