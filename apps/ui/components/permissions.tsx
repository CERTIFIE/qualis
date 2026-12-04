"use client";

import { createContext, useContext, type ReactNode } from "react";

/** What the person may do, for the buttons and menus (the server checks every request again). */
export interface Permissions {
  mode: "local" | "server";
  admin: boolean;
  /** Import project / Import as solution: folders of the computer the UI runs on. */
  localFolders: boolean;
  /** Read analysis. */
  upload: boolean;
}

export const LOCAL_PERMISSIONS: Permissions = { mode: "local", admin: true, localFolders: true, upload: true };

const PermissionsContext = createContext<Permissions>(LOCAL_PERMISSIONS);

export function PermissionsProvider({ value, children }: { value: Permissions; children: ReactNode }) {
  return <PermissionsContext.Provider value={value}>{children}</PermissionsContext.Provider>;
}

export function usePermissions(): Permissions {
  return useContext(PermissionsContext);
}
