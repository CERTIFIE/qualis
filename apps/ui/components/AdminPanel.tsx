"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CopyButton } from "./client";
import { Dialog } from "./Dialog";
import { useDialogs } from "./dialogs";
import { History, Key, Plus, Trash, Users } from "./icons";
import { fDate } from "@/lib/format";

type Role = "viewer" | "maintainer";
interface Grant {
  project: string;
  role: Role;
}
interface UserRow {
  id: string;
  email: string;
  name: string;
  admin: boolean;
  createdAt: string;
  grants: Grant[];
  providers: string[];
}
interface TokenRow {
  id: string;
  name: string;
  project: string;
  createdBy: string;
  createdAt: string;
  lastUsedAt: string | null;
  expiresAt: string | null;
}
interface AuditRow {
  id: string;
  at: string;
  actor: string;
  action: string;
  target: string | null;
  detail: string | null;
  ip: string | null;
}

async function call(url: string, method: string, body?: unknown): Promise<{ ok: boolean; data: Record<string, unknown> }> {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, ...(body !== undefined && { body: JSON.stringify(body) }) });
  return { ok: res.ok, data: (await res.json().catch(() => ({}))) as Record<string, unknown> };
}

const PROVIDER: Record<string, string> = { credential: "password", oidc: "single sign-on", github: "GitHub" };
const grantsText = (g: Grant[]) => (g.length ? g.map((x) => `${x.project === "*" ? "all projects" : x.project}: ${x.role}`).join(" · ") : "no roles");

/** The administration page: people and roles, CI tokens, audit log. */
export function AdminPanel(props: {
  me: string;
  password: boolean;
  envAdmins: string[];
  projects: Array<{ key: string; name: string }>;
  users: UserRow[];
  tokens: TokenRow[];
  audit: AuditRow[];
  publicUrl: string;
}) {
  const router = useRouter();
  const { notify } = useDialogs();
  const [editing, setEditing] = useState<UserRow | null>(null);
  const [adding, setAdding] = useState(false);
  const [newToken, setNewToken] = useState<{ token: string; project: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (url: string, method: string, body: unknown, done: string) => {
    setError(null);
    const { ok, data } = await call(url, method, body);
    if (!ok) {
      setError(typeof data.message === "string" ? data.message : "Failed.");
      return null;
    }
    notify(done);
    router.refresh();
    return data;
  };

  return (
    <div className="grid gap-8">
      {error && (
        <div role="alert" className="card px-4 py-3 text-[13px] text-danger">
          {error}
        </div>
      )}

      <section>
        <div className="section-title">
          <h2 className="flex items-center gap-2">
            <Users aria-hidden className="size-4" /> People · {props.users.length}
          </h2>
          <div className="st-tools">
            <button type="button" className="btn sm primary" onClick={() => setAdding(true)}>
              <Plus aria-hidden /> Add person
            </button>
          </div>
        </div>
        <div className="card tbl-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>Person</th>
                <th>Signs in with</th>
                <th>Roles</th>
                <th>Administrator</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {props.users.map((u) => {
                const byEnv = props.envAdmins.includes(u.email.toLowerCase());
                return (
                  <tr key={u.id}>
                    <td>
                      <b>{u.email}</b>
                      {u.name && u.name !== u.email.split("@")[0] && <span className="ml-2 text-faint">{u.name}</span>}
                    </td>
                    <td>{u.providers.map((p) => PROVIDER[p] ?? p).join(", ") || "not signed in yet"}</td>
                    <td className="whitespace-normal">{u.admin ? "every project" : grantsText(u.grants)}</td>
                    <td>
                      <label className="inline-flex items-center gap-1.5" title={byEnv ? "Set by QUALIS_ADMINS" : undefined}>
                        <input
                          type="checkbox"
                          checked={u.admin}
                          disabled={byEnv || u.email === props.me}
                          onChange={(e) => void run(`/api/admin/users/${encodeURIComponent(u.id)}`, "PATCH", { admin: e.target.checked }, `${u.email} ${e.target.checked ? "is an administrator now" : "is no longer an administrator"}.`)}
                        />
                        {byEnv && <span className="text-xs text-faint">QUALIS_ADMINS</span>}
                      </label>
                    </td>
                    <td className="text-right">
                      <div className="inline-flex gap-1.5">
                        {!u.admin && (
                          <button type="button" className="btn sm" onClick={() => setEditing(u)}>
                            Roles…
                          </button>
                        )}
                        {u.email !== props.me && (
                          <button
                            type="button"
                            className="btn sm danger"
                            aria-label={`Delete ${u.email}`}
                            onClick={() => {
                              if (window.confirm(`Delete ${u.email}? Their sessions end and their roles are removed.`)) void run(`/api/admin/users/${encodeURIComponent(u.id)}`, "DELETE", undefined, `Deleted ${u.email}.`);
                            }}
                          >
                            <Trash aria-hidden />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <TokensSection {...props} run={run} onCreated={setNewToken} />

      <section>
        <div className="section-title">
          <h2 className="flex items-center gap-2">
            <History aria-hidden className="size-4" /> Audit log
          </h2>
          <div className="st-tools">
            <span className="eyebrow m-0">latest {props.audit.length}</span>
          </div>
        </div>
        <div className="card tbl-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>When</th>
                <th>Who</th>
                <th>What</th>
                <th>On</th>
                <th>Details</th>
                <th>IP</th>
              </tr>
            </thead>
            <tbody>
              {props.audit.map((e) => (
                <tr key={e.id}>
                  <td>{fDate(e.at)}</td>
                  <td>
                    <b>{e.actor}</b>
                  </td>
                  <td className={e.action.endsWith("failed") || e.action.endsWith("refused") ? "text-danger" : undefined}>{e.action}</td>
                  <td className="mono">{e.target ?? ""}</td>
                  <td className="max-w-[360px] truncate" title={e.detail ?? undefined}>
                    {e.detail ?? ""}
                  </td>
                  <td className="mono">{e.ip ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <AddPersonDialog open={adding} onClose={() => setAdding(false)} password={props.password} projects={props.projects} run={run} />
      {editing && <RolesDialog user={editing} projects={props.projects} onClose={() => setEditing(null)} run={run} />}
      <Dialog
        open={newToken !== null}
        onClose={() => setNewToken(null)}
        eyebrow="CI token"
        title="Copy the token now"
        description="Qualis keeps only a fingerprint of it: it cannot be shown again."
        footer={
          <button type="button" className="btn primary" onClick={() => setNewToken(null)}>
            Done
          </button>
        }
      >
        {newToken && (
          <div className="grid gap-3 text-[13px]">
            <div className="flex items-center gap-2">
              <code className="mono min-w-0 flex-1 break-all rounded-md border border-line px-2 py-1.5">{newToken.token}</code>
              <CopyButton text={newToken.token} />
            </div>
            <div className="text-muted">Store it as a secret of the CI (for example QUALIS_TOKEN), then after the analysis:</div>
            <code className="mono block whitespace-pre-wrap rounded-md border border-line px-2 py-1.5 text-xs">{`qualis upload --url ${props.publicUrl}\n# reads the token from QUALIS_TOKEN`}</code>
          </div>
        )}
      </Dialog>
    </div>
  );
}

type Run = (url: string, method: string, body: unknown, done: string) => Promise<Record<string, unknown> | null>;

function ProjectOptions({ projects }: { projects: Array<{ key: string; name: string }> }) {
  return (
    <>
      <option value="*">All projects (*)</option>
      {projects.map((p) => (
        <option key={p.key} value={p.key}>
          {p.name === p.key ? p.key : `${p.name} (${p.key})`}
        </option>
      ))}
    </>
  );
}

const select = "h-8 rounded-md border border-line bg-bg px-2 text-[12.5px] text-fg";

function GrantsEditor({ grants, onChange, projects }: { grants: Grant[]; onChange: (g: Grant[]) => void; projects: Array<{ key: string; name: string }> }) {
  const known = new Set(projects.map((p) => p.key));
  return (
    <div className="grid gap-2">
      {grants.map((g, i) => (
        <div key={i} className="flex items-center gap-2">
          <select className={`${select} min-w-0 flex-1`} value={g.project} onChange={(e) => onChange(grants.map((x, j) => (j === i ? { ...x, project: e.target.value } : x)))}>
            {!known.has(g.project) && g.project !== "*" && <option value={g.project}>{g.project} (no analyses yet)</option>}
            <ProjectOptions projects={projects} />
          </select>
          <select className={select} value={g.role} onChange={(e) => onChange(grants.map((x, j) => (j === i ? { ...x, role: e.target.value as Role } : x)))}>
            <option value="viewer">viewer</option>
            <option value="maintainer">maintainer</option>
          </select>
          <button type="button" className="btn sm" aria-label="Remove role" onClick={() => onChange(grants.filter((_, j) => j !== i))}>
            <Trash aria-hidden />
          </button>
        </div>
      ))}
      <div>
        <button type="button" className="btn sm" onClick={() => onChange([...grants, { project: projects[0]?.key ?? "*", role: "viewer" }])}>
          <Plus aria-hidden /> Add role
        </button>
      </div>
    </div>
  );
}

function RolesDialog({ user, projects, onClose, run }: { user: UserRow; projects: Array<{ key: string; name: string }>; onClose: () => void; run: Run }) {
  const [grants, setGrants] = useState<Grant[]>(user.grants);
  return (
    <Dialog
      open
      onClose={onClose}
      eyebrow="Roles"
      title={user.email}
      description="Viewer: sees the project. Maintainer: also adds analyses to it."
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn primary"
            onClick={async () => {
              if (await run(`/api/admin/users/${encodeURIComponent(user.id)}`, "PATCH", { grants }, `Saved the roles of ${user.email}.`)) onClose();
            }}
          >
            Save
          </button>
        </>
      }
    >
      <GrantsEditor grants={grants} onChange={setGrants} projects={projects} />
    </Dialog>
  );
}

function AddPersonDialog({ open, onClose, password, projects, run }: { open: boolean; onClose: () => void; password: boolean; projects: Array<{ key: string; name: string }>; run: Run }) {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [secret, setSecret] = useState("");
  const [admin, setAdmin] = useState(false);
  const [grants, setGrants] = useState<Grant[]>([]);
  const reset = () => {
    setEmail("");
    setName("");
    setSecret("");
    setAdmin(false);
    setGrants([]);
    onClose();
  };
  return (
    <Dialog
      open={open}
      onClose={reset}
      eyebrow="People"
      title="Add a person"
      description={password ? "With a password they sign in with e-mail and password; without one, with the identity provider (the account is linked by e-mail)." : "They sign in with the identity provider; the account is linked by e-mail."}
      footer={
        <>
          <button type="button" className="btn" onClick={reset}>
            Cancel
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={!email}
            onClick={async () => {
              if (await run("/api/admin/users", "POST", { email, name, ...(secret && { password: secret }), admin, grants }, `Added ${email}.`)) reset();
            }}
          >
            Add
          </button>
        </>
      }
    >
      <div className="grid gap-3">
        <label className="disc-name">
          <span>E-mail</span>
          <input className="fsearch" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="disc-name">
          <span>Name (optional)</span>
          <input className="fsearch" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        {password && (
          <label className="disc-name">
            <span>Password (optional, at least 12 characters)</span>
            <input className="fsearch" type="password" autoComplete="new-password" value={secret} onChange={(e) => setSecret(e.target.value)} />
          </label>
        )}
        <label className="inline-flex items-center gap-2 text-[13px]">
          <input type="checkbox" checked={admin} onChange={(e) => setAdmin(e.target.checked)} /> Administrator
        </label>
        {!admin && <GrantsEditor grants={grants} onChange={setGrants} projects={projects} />}
      </div>
    </Dialog>
  );
}

function TokensSection({ tokens, projects, run, onCreated }: { tokens: TokenRow[]; projects: Array<{ key: string; name: string }>; run: Run; onCreated: (t: { token: string; project: string }) => void }) {
  const [name, setName] = useState("");
  const [project, setProject] = useState(projects[0]?.key ?? "*");
  const [custom, setCustom] = useState("");
  const [days, setDays] = useState("365");
  const scope = project === "__new" ? custom.trim() : project;
  return (
    <section>
      <div className="section-title">
        <h2 className="flex items-center gap-2">
          <Key aria-hidden className="size-4" /> CI tokens · {tokens.length}
        </h2>
        <div className="st-tools">
          <span className="eyebrow m-0 hide-sm">for qualis upload</span>
        </div>
      </div>
      <div className="card">
        <form
          className="flex flex-wrap items-end gap-2 border-b border-line p-3"
          onSubmit={async (e) => {
            e.preventDefault();
            const data = await run("/api/admin/tokens", "POST", { name, project: scope, days: Number(days) || null }, `Created the token ${name}.`);
            if (data && typeof data.token === "string") {
              onCreated({ token: data.token, project: scope });
              setName("");
            }
          }}
        >
          <label className="disc-name min-w-[180px] flex-1">
            <span>Name</span>
            <input className="fsearch m-0" placeholder="e.g. github-actions-api" value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="disc-name">
            <span>Uploads to</span>
            <select className={select} value={project} onChange={(e) => setProject(e.target.value)}>
              <ProjectOptions projects={projects} />
              <option value="__new">A new project key…</option>
            </select>
          </label>
          {project === "__new" && (
            <label className="disc-name">
              <span>Project key</span>
              <input className="fsearch m-0" value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="project.key of the report" />
            </label>
          )}
          <label className="disc-name">
            <span>Expires</span>
            <select className={select} value={days} onChange={(e) => setDays(e.target.value)}>
              <option value="30">in 30 days</option>
              <option value="90">in 90 days</option>
              <option value="365">in a year</option>
              <option value="0">never</option>
            </select>
          </label>
          <button type="submit" className="btn sm primary" disabled={!name.trim() || !scope}>
            <Plus aria-hidden /> Create token
          </button>
        </form>
        {tokens.length > 0 && (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Uploads to</th>
                  <th>Created</th>
                  <th>Last used</th>
                  <th>Expires</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {tokens.map((t) => {
                  const expired = t.expiresAt !== null && new Date(t.expiresAt).getTime() < Date.now();
                  return (
                    <tr key={t.id}>
                      <td>
                        <b>{t.name}</b>
                      </td>
                      <td className="mono">{t.project === "*" ? "all projects" : t.project}</td>
                      <td>
                        {fDate(t.createdAt)} <span className="text-faint">by {t.createdBy}</span>
                      </td>
                      <td>{t.lastUsedAt ? fDate(t.lastUsedAt) : "never"}</td>
                      <td className={expired ? "text-danger" : undefined}>{t.expiresAt ? `${expired ? "expired " : ""}${fDate(t.expiresAt)}` : "never"}</td>
                      <td className="text-right">
                        <button
                          type="button"
                          className="btn sm danger"
                          onClick={() => {
                            if (window.confirm(`Revoke ${t.name}? Uploads with it are refused from now on.`)) void run(`/api/admin/tokens/${encodeURIComponent(t.id)}`, "DELETE", undefined, `Revoked ${t.name}.`);
                          }}
                        >
                          Revoke
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
