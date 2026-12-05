import type { MailConfig } from "./config";

// The sign-in e-mails: through SMTP (QUALIS_SMTP_URL) or Resend (QUALIS_RESEND_API_KEY). Without either, the link is
// printed in the terminal of the server, for whoever runs it to pass on.

export interface SignInMail {
  to: string;
  url: string;
  site: string;
}

export function signInText({ url, site }: SignInMail): { subject: string; text: string; html: string } {
  const subject = `Sign in to Qualis (${site})`;
  const text = `Open this link to sign in to Qualis at ${site}:\n\n${url}\n\nIt works once, for 15 minutes. If you did not ask for it, ignore this e-mail.\n`;
  const safe = url.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  const html = `<p>Open this link to sign in to Qualis at ${site.replace(/</g, "&lt;")}:</p><p><a href="${safe}">Sign in to Qualis</a></p><p style="color:#666">It works once, for 15 minutes. If you did not ask for it, ignore this e-mail.</p>`;
  return { subject, text, html };
}

export async function sendSignInMail(mail: MailConfig | null, message: SignInMail): Promise<void> {
  const { subject, text, html } = signInText(message);
  if (!mail) {
    const line = "─".repeat(72);
    console.log(`\n${line}\nQualis sign-in link for ${message.to} (no e-mail settings: pass it on yourself)\n${message.url}\n${line}\n`);
    return;
  }
  if (mail.resendKey && !mail.smtpUrl) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${mail.resendKey}`, "content-type": "application/json" },
      body: JSON.stringify({ from: mail.from, to: [message.to], subject, text, html }),
    });
    if (!res.ok) throw new Error(`Resend answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
    return;
  }
  const { createTransport } = await import("nodemailer");
  await createTransport(mail.smtpUrl!).sendMail({ from: mail.from, to: message.to, subject, text, html });
}
