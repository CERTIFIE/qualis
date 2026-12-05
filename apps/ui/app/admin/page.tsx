import type { Metadata } from "next";
import { AdminPanel } from "@/components/AdminPanel";
import { adminPageAccess, qualisAuth } from "@/lib/auth/access";
import { store } from "@/lib/data";

export const metadata: Metadata = { title: "Access" };

/** Server mode, administrators: people and their project roles, CI tokens, and the audit log. */
export default async function AdminPage() {
  const access = await adminPageAccess("/admin");
  const q = await qualisAuth();
  const [users, tokens, audit, snapshot] = await Promise.all([q.users(), q.tokens(), q.auditLog(300), store().scan()]);
  const iso = (d: Date | string | null) => (d ? new Date(d).toISOString() : null);
  return (
    <>
      <section className="band">
        <div className="wrap">
          <div className="page-hd">
            <div className="eyebrow">Qualis server</div>
            <div className="title-row">
              <div>
                <h1 className="title">Access</h1>
                <div className="sub">
                  Who can sign in and what they see. Viewers see a project; maintainers also add analyses to it; administrators manage everything. Roles on <code>*</code> apply to every project.
                  {q.config.defaultRole && (
                    <>
                      {" "}
                      Everyone who signs in is <b>{q.config.defaultRole}</b> of every project (QUALIS_DEFAULT_ROLE).
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
      <div className="wrap">
        <AdminPanel
          me={access.user?.email ?? ""}
          magicLink={q.config.methods.includes("magic-link")}
          envAdmins={q.config.admins}
          projects={snapshot.projects.map((p) => ({ key: p.key, name: p.name }))}
          users={users.map((u) => ({ ...u, createdAt: iso(u.createdAt)! }))}
          tokens={tokens.map((t) => ({ ...t, createdAt: iso(t.createdAt)!, lastUsedAt: iso(t.lastUsedAt), expiresAt: iso(t.expiresAt) }))}
          audit={audit.map((e) => ({ ...e, at: iso(e.at)!, target: e.target ?? null, detail: e.detail ?? null, ip: e.ip ?? null }))}
          publicUrl={q.config.publicUrl}
        />
      </div>
    </>
  );
}
