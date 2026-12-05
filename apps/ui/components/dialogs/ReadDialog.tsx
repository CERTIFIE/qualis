"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Dialog } from "@/components/Dialog";
import { FileUpload, GitBranch, TriangleAlert } from "@/components/icons";
import type { UploadPreview } from "@/lib/store";
import { fDate } from "@/lib/format";
import { Banner } from "./Banner";
import { useDialogs } from "@/components/dialogs/context";

// ------------------------------------------------------------------------------------------- Read analysis

export function ReadDialog({ open, onClose, onSwitch }: { open: boolean; onClose: () => void; onSwitch: () => void }) {
  const router = useRouter();
  const { notify } = useDialogs();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [step, setStep] = useState<"pick" | "checking" | "result" | "saving">("pick");
  const [preview, setPreview] = useState<UploadPreview | null>(null);
  const [over, setOver] = useState(false);

  useEffect(() => {
    if (open) {
      setFile(null);
      setStep("pick");
      setPreview(null);
    }
  }, [open]);

  const check = async (f: File | undefined) => {
    if (!f) {
      return;
    }

    setFile(f);
    setStep("checking");

    try {
      const res = await fetch("/api/uploads?dryRun=1", { method: "POST", headers: { "Content-Type": "application/json" }, body: f });

      setPreview((await res.json()) as UploadPreview);
    } catch {
      setPreview({ status: "invalid", errors: ["The server could not read the file."] });
    }

    setStep("result");
  };

  const save = async () => {
    if (!file) {
      return;
    }

    setStep("saving");
    const res = await fetch("/api/uploads", { method: "POST", headers: { "Content-Type": "application/json" }, body: file });
    const result = (await res.json()) as UploadPreview;

    if (result.status === "adds" || result.status === "creates") {
      onClose();
      notify(result.status === "creates" ? `Created ${result.name} with 1 uploaded analysis.` : `Added the analysis to ${result.name}.`);
      router.push(`/p/${encodeURIComponent(result.key)}`);
      router.refresh();
    } else {
      setPreview(result);
      setStep("result");
    }
  };

  const picker = (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3.5">
      <button
        type="button"
        className={`drop${over ? " over" : ""}`}
        data-autofocus
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          void check(e.dataTransfer.files[0]);
        }}
      >
        <FileUpload aria-hidden className="mx-auto" />
        <div className="mt-1.5 text-fg">
          Drop <code className="mono">report.json</code> here or choose a file
        </div>
        <div className="mt-0.5 text-xs text-faint">Checked against the report schema before anything is saved</div>
      </button>
      <input ref={input} type="file" accept=".json,application/json" hidden onChange={(e) => void check(e.target.files?.[0])} />
      <Banner>
        The analysis is stored by Qualis (<code>QUALIS_DATA_DIR/uploads/&lt;project&gt;/</code>) and added to the project with the same <code>project.key</code>, or to a new project. Your file is not changed.
      </Banner>
      <div className="text-[12.5px] text-faint">
        Working on a project folder?{" "}
        <a
          href="#"
          className="link"
          onClick={(e) => {
            e.preventDefault();
            onSwitch();
          }}
        >
          Import the project
        </a>{" "}
        instead: Qualis then follows its <code>.qualis</code> folder by itself.
      </div>
    </div>
  );

  let body: ReactNode = picker;
  let footer: ReactNode = (
    <>
      <button type="button" className="btn" onClick={onClose}>
        Cancel
      </button>
      <button type="button" className="btn primary" disabled>
        Add
      </button>
    </>
  );

  if (step === "checking" || step === "saving") {
    body = (
      <div className="empty">
        <div className="empty-ic">
          <FileUpload aria-hidden />
        </div>
        <b className="t">{step === "checking" ? `Validating ${file?.name ?? "report.json"}…` : "Saving…"}</b>
        <p>{step === "checking" ? "Checking the report schema" : "Storing the analysis in the data folder"}</p>
      </div>
    );
  } else if (step === "result" && preview) {
    if (preview.status === "invalid") {
      body = (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3.5">
          <div className="note warn" role="alert">
            <TriangleAlert aria-hidden />
            <span>
              <b>{file?.name ?? "This file"} is not a Qualis report.</b> Nothing was saved.
              <ul className="mono mt-1.5 list-disc pl-4 text-xs break-all">
                {preview.errors.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            </span>
          </div>
          {picker}
        </div>
      );
    } else {
      const outcome =
        preview.status === "duplicate" ? (
          <Banner>
            <b>Already in {preview.name}.</b> An analysis with the same id is in the project; nothing to add.
          </Banner>
        ) : preview.status === "adds" ? (
          <div className="outcome">
            <span className="badge b-new">Adds analysis</span>
            <div>
              <b>Adds this analysis to {preview.name}</b>
              <p>
                The project already exists (same <code>project.key</code>). It will have {preview.analyses} analyses; the newest by date is shown first.
              </p>
            </div>
          </div>
        ) : (
          <div className="outcome">
            <span className="badge b-new">New project</span>
            <div>
              <b>Creates the project {preview.name}</b>
              <p>
                No project with the key <code>{preview.key}</code> yet: Qualis creates it as an uploaded project. You can link its folder later.
              </p>
            </div>
          </div>
        );

      body = (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3.5">
          <Banner ok>
            <b>{file?.name ?? "report.json"} is a valid report</b>
          </Banner>
          <dl className="kv narrow">
            <div>
              <dt>Project</dt>
              <dd>
                {preview.name} <span className="mono text-faint">{preview.key}</span>
              </dd>
            </div>
            <div>
              <dt>Analysis</dt>
              <dd className="inline-flex flex-wrap items-center gap-1.5">
                {fDate(preview.finishedAt)}
                {preview.branch && (
                  <>
                    {" · "}
                    <GitBranch aria-hidden className="size-3.5" /> {preview.branch}
                  </>
                )}
              </dd>
            </div>
            <div>
              <dt>Quality gate</dt>
              <dd>
                <span className={`badge ${preview.gate === "passed" ? "b-ok" : "b-fail"}`}>{preview.gate === "passed" ? "Passed" : "Failed"}</span>
              </dd>
            </div>
          </dl>
          {outcome}
        </div>
      );
      footer =
        preview.status === "duplicate" ? (
          <>
            <button type="button" className="btn" onClick={onClose}>
              Close
            </button>
            <button
              type="button"
              className="btn primary"
              onClick={() => {
                onClose();
                router.push(`/p/${encodeURIComponent(preview.key)}`);
              }}
            >
              Open project
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="btn"
              onClick={() => {
                setStep("pick");
                setPreview(null);
              }}
            >
              Choose another file
            </button>
            <button type="button" className="btn primary" onClick={() => void save()}>
              {preview.status === "adds" ? "Add analysis" : "Create project"}
            </button>
          </>
        );
    }
  }

  return (
    <Dialog open={open} onClose={onClose} eyebrow="Read analysis" title="Add a report.json" description="Validate a report and keep it in Qualis." footer={footer}>
      {body}
    </Dialog>
  );
}
