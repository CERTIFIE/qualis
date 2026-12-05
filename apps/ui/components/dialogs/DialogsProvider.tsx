"use client";

import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { ReadDialog } from "./ReadDialog";
import { DialogsContext } from "./context";
import type { DialogsApi } from "./context";
import { ImportDialog } from "./ImportDialog";

export function DialogsProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState<"import" | "read" | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const notify = useCallback((message: string) => {
    setToast(message);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 3200);
  }, []);
  const api = useMemo<DialogsApi>(() => ({ openImport: () => setOpen("import"), openRead: () => setOpen("read"), notify }), [notify]);

  return (
    <DialogsContext.Provider value={api}>
      {children}
      <ImportDialog open={open === "import"} onClose={() => setOpen(null)} onSwitch={() => setOpen("read")} />
      <ReadDialog open={open === "read"} onClose={() => setOpen(null)} onSwitch={() => setOpen("import")} />
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </DialogsContext.Provider>
  );
}
