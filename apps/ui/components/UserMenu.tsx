"use client";

import Link from "next/link";
import { Logout, User, Users } from "./icons";
import { useMenu } from "./menu";

/** Server mode: who is signed in, the access page for administrators, and sign out. */
export function UserMenu({ email, name, admin }: { email: string; name: string; admin: boolean }) {
  const { open, setOpen, wrap, button, run } = useMenu();
  const signOut = async () => {
    await fetch("/api/auth/sign-out", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    window.location.href = "/login";
  };
  return (
    <div className="menu-wrap" ref={wrap}>
      <button ref={button} type="button" className="btn sm" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)} title={email}>
        <User aria-hidden />
        <span className="hide-sm">{name || email}</span>
      </button>
      {open && (
        <div className="menu" role="menu">
          <div className="px-3 py-2 text-xs text-muted">
            Signed in as <b className="font-medium text-fg">{email}</b>
            {admin && " · administrator"}
          </div>
          {admin && (
            <Link href="/admin" role="menuitem" onClick={() => setOpen(false)}>
              <Users aria-hidden />
              Access and audit log
            </Link>
          )}
          <hr />
          <button type="button" role="menuitem" onClick={run(signOut)}>
            <Logout aria-hidden />
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
