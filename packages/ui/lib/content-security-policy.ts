/** The Content-Security-Policy of every page. */
export class ContentSecurityPolicy {
  /**
   * The policy with the nonce of the request: Next.js puts it on the scripts it renders, and the browser runs no other
   * script (an injected `<script>` or inline handler has no nonce). Styles still allow inline values, which the UI uses
   * for computed sizes.
   */
  static forNonce(nonce: string, development = false): string {
    return [
      "default-src 'self'",
      // The development server evaluates the code it reloads.
      `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${development ? " 'unsafe-eval'" : ""}`,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data:",
      "font-src 'self'",
      "connect-src 'self'",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "object-src 'none'",
    ].join("; ");
  }

  /** A fresh nonce: 128 random bits, base64. */
  static nonce(): string {
    return btoa(String.fromCodePoint(...crypto.getRandomValues(new Uint8Array(16))));
  }
}
