"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { ImportResult } from "@/lib/store";
import { plural } from "../read-types";
import type { BrowseEntry, BrowseResponse } from "../read-types";
import { useDialogs } from "../context";

export type ImportState = ReturnType<typeof useImportFolder>;

/** State of the import dialog: the folder browsed, what it contains, the projects picked and the import actions. */
export function useImportFolder(open: boolean, onClose: () => void) {
  const router = useRouter();
  const { notify } = useDialogs();
  const [path, setPath] = useState<string>("");
  const [data, setData] = useState<BrowseResponse | null>(null);
  const [current, setCurrent] = useState<Extract<BrowseResponse, { entries: BrowseEntry[] }> | null>(null);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [solutionName, setSolutionName] = useState("");

  useEffect(() => {
    if (open) {
      setPath("");
      setFailure(null);
    }
  }, [open]);

  // A new folder: every project found below it is picked, the solution is named after the folder; a folder analysed
  // as a solution picks its members and takes its name.
  useEffect(() => {
    if (!current) {
      return;
    }

    const analysed = current.status?.solutionAnalysis;
    const members = analysed ? new Set(analysed.members) : null;

    setPicked(new Set(current.discovered.filter((d) => !members || members.has(d.rel)).map((d) => d.path)));
    setSolutionName(analysed?.name ?? current.path.split(/[\\/]/).pop() ?? "");
  }, [current]);

  useEffect(() => {
    if (!open) {
      return;
    }

    let cancelled = false;

    void fetch(`/api/browse?path=${encodeURIComponent(path)}`)
      .then((r) => r.json() as Promise<BrowseResponse>)
      .then((res) => {
        if (cancelled) {
          return;
        }

        setData(res);

        if (!res.error) {
          setCurrent(res);
          setInput(res.path);
        }
      })
      .catch(() => !cancelled && setFailure("The server could not list this folder."));

    return () => {
      cancelled = true;
    };
  }, [open, path]);

  const go = (p: string) => {
    setFailure(null);
    setPath(p);
  };
  const shown = current;
  const error = data?.error;
  const status = shown?.status;
  const name = shown ? shown.path.split(/[\\/]/).pop() : "";

  const doImport = async () => {
    if (!shown) {
      return;
    }

    setBusy(true);
    const res = await fetch("/api/projects", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path: shown.path }) });
    const result = (await res.json()) as ImportResult | { status: string };

    setBusy(false);

    if ("key" in result && (result.status === "imported" || result.status === "linked" || result.status === "already")) {
      onClose();
      notify(result.status === "linked" ? `Linked ${shown.path} to ${result.name}.` : result.status === "already" ? `${result.name} is already imported.` : `Imported ${result.name}.`);
      router.push(`/p/${encodeURIComponent(result.key)}`);
      router.refresh();
    } else {
      setFailure(result.status === "no-qualis" ? "No .qualis folder here." : result.status === "conflict" ? "Another folder already uses this project key." : "The folder could not be imported.");
    }
  };

  const subProjects = shown && !error ? shown.discovered.filter((d) => d.rel !== "") : [];
  // Also for a folder imported as one project and analysed since as a solution: its old project shows only the old report.
  const offerSolution = !!shown && !error && !failure && !shown.solution && (!status?.imported || !!status?.solutionAnalysis) && subProjects.length > 0;

  const doImportSolution = async () => {
    if (!shown) {
      return;
    }

    setBusy(true);
    const res = await fetch("/api/solutions/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path: shown.path, name: solutionName, include: [...picked] }) });
    const result = (await res.json()) as { status: string; id?: string; name?: string; projects?: number; skipped?: Array<{ path: string; reason: string }> };

    setBusy(false);

    if (result.id) {
      onClose();
      const skipped = result.skipped?.length ? ` ${plural(result.skipped.length, "folder was", "folders were")} skipped (${result.skipped.map((x) => x.reason).join("; ")}).` : "";

      notify(`Imported ${result.name}: a solution with ${plural(result.projects ?? 0, "project", "projects")}.${skipped}`);
      router.push(`/s/${encodeURIComponent(result.id)}`);
      router.refresh();
    } else {
      setFailure(result.status === "root" ? "The browse root cannot be imported as a solution: choose a folder inside it." : "No project folders were found here.");
    }
  };
  const canImport = !!shown && !error && !failure && !!status?.qualis && !status.imported && !status.conflict;

  return { router, path, data, input, setInput, busy, failure, picked, setPicked, solutionName, setSolutionName, go, shown, error, status, name, doImport, subProjects, offerSolution, doImportSolution, canImport };
}
