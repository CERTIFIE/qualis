"use client";

import { useState } from "react";
import { Key, Lock } from "./icons";

const ERRORS: Record<string, string> = {
  signup_disabled: "This account does not exist yet: ask an administrator to add you.",
  unable_to_create_user: "This e-mail address cannot sign in to Qualis.",
  access_denied: "Sign-in was cancelled at the identity provider.",
  account_not_linked: "An account with this e-mail exists already: sign in the way you did before, or ask an administrator.",
};

/** Sign-in: the identity provider's button(s), and e-mail and password when enabled. */
export function LoginForm({ next, oidc, github, password, error }: { next: string; oidc: string | null; github: boolean; password: boolean; error: string | null }) {
  const [message, setMessage] = useState<string | null>(error ? (ERRORS[error.toLowerCase()] ?? `Sign-in failed (${error}).`) : null);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [secret, setSecret] = useState("");
  const errorCallbackURL = `/login?next=${encodeURIComponent(next)}`;

  const redirectTo = async (url: string, body: unknown) => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const answer = (await res.json().catch(() => ({}))) as { url?: string; message?: string };
      if (res.ok && answer.url) {
        window.location.href = answer.url;
        return;
      }
      setMessage(answer.message ?? "Sign-in failed.");
    } catch {
      setMessage("The server could not be reached.");
    }
    setBusy(false);
  };

  const signInWithPassword = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/auth/sign-in/email", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password: secret }) });
      if (res.ok) {
        window.location.href = next;
        return;
      }
      const answer = (await res.json().catch(() => ({}))) as { message?: string };
      setMessage(res.status === 429 ? "Too many attempts: wait a minute and try again." : (answer.message ?? "Sign-in failed."));
    } catch {
      setMessage("The server could not be reached.");
    }
    setBusy(false);
  };

  return (
    <div className="grid gap-3">
      {oidc && (
        <button type="button" className="btn primary justify-center" disabled={busy} onClick={() => void redirectTo("/api/auth/sign-in/social", { provider: "oidc", callbackURL: next, errorCallbackURL })}>
          <Key aria-hidden />
          Sign in with {oidc}
        </button>
      )}
      {github && (
        <button type="button" className="btn primary justify-center" disabled={busy} onClick={() => void redirectTo("/api/auth/sign-in/social", { provider: "github", callbackURL: next, errorCallbackURL })}>
          <Key aria-hidden />
          Sign in with GitHub
        </button>
      )}
      {password && (
        <form
          className="grid gap-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            void signInWithPassword();
          }}
        >
          {(oidc || github) && <div className="text-center text-xs text-faint">or with e-mail and password</div>}
          <label className="disc-name">
            <span>E-mail</span>
            <input className="fsearch" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="disc-name">
            <span>Password</span>
            <input className="fsearch" type="password" autoComplete="current-password" required value={secret} onChange={(e) => setSecret(e.target.value)} />
          </label>
          <button type="submit" className="btn primary justify-center" disabled={busy}>
            <Lock aria-hidden />
            Sign in
          </button>
        </form>
      )}
      {message && (
        <div role="alert" className="text-[12.5px] text-danger">
          {message}
        </div>
      )}
    </div>
  );
}
