"use client";

import { useState } from "react";
import { Key, Mail } from "./icons";

const ERRORS: Record<string, string> = {
  invalid_token: "This sign-in link is not valid any more (used, or older than 15 minutes): ask for a new one.",
  expired_token: "This sign-in link has expired: ask for a new one.",
  new_user_signup_disabled: "This address has no access: ask an administrator to add you.",
  signup_disabled: "This address has no access: ask an administrator to add you.",
  unable_to_create_user: "This e-mail address cannot sign in to Qualis.",
  access_denied: "Sign-in was cancelled at the identity provider.",
  account_not_linked: "An account with this e-mail exists already: sign in the way you did before, or ask an administrator.",
};

/** Sign-in: a link by e-mail, and the identity provider's button(s) when set up. */
export function LoginForm({ next, oidc, github, magicLink, mailer, error }: { next: string; oidc: string | null; github: boolean; magicLink: boolean; mailer: boolean; error: string | null }) {
  const [message, setMessage] = useState<string | null>(error ? (ERRORS[error.toLowerCase()] ?? `Sign-in failed (${error}).`) : null);
  const [sent, setSent] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const errorCallbackURL = `/login?next=${encodeURIComponent(next)}`;

  const post = async (url: string, body: unknown) => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const answer = (await res.json().catch(() => ({}))) as { url?: string; message?: string };
      if (!res.ok) setMessage(res.status === 429 ? "Too many attempts: wait a minute and try again." : (answer.message ?? "Sign-in failed."));
      return res.ok ? answer : null;
    } catch {
      setMessage("The server could not be reached.");
      return null;
    } finally {
      setBusy(false);
    }
  };

  const redirectTo = async (url: string, body: unknown) => {
    const answer = await post(url, body);
    if (answer?.url) window.location.href = answer.url;
  };

  const sendLink = async () => {
    const address = email.trim();
    if (await post("/api/auth/sign-in/magic-link", { email: address, callbackURL: next, errorCallbackURL })) setSent(address);
  };

  if (sent) {
    return (
      <div className="grid gap-3 text-center text-[13px]">
        <Mail aria-hidden className="mx-auto size-6 text-muted" />
        <p className="m-0">
          If <b>{sent}</b> has access to Qualis, a sign-in link is on its way. It works once, for 15 minutes.
        </p>
        {!mailer && <p className="m-0 text-xs text-faint">This server sends no e-mail: the link appears in the terminal where qualis-ui runs. Ask whoever runs it.</p>}
        <button type="button" className="btn sm justify-self-center" onClick={() => setSent(null)}>
          Use another address
        </button>
      </div>
    );
  }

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
      {magicLink && (
        <form
          className="grid gap-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            void sendLink();
          }}
        >
          {(oidc || github) && <div className="text-center text-xs text-faint">or with a link by e-mail</div>}
          <label className="disc-name">
            <span>E-mail</span>
            <input className="fsearch" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <button type="submit" className="btn primary justify-center" disabled={busy}>
            <Mail aria-hidden />
            Send me a sign-in link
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
