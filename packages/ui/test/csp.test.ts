import { describe, expect, it } from "vitest";
import { ContentSecurityPolicy } from "../lib/content-security-policy";

describe("content security policy", () => {
  it("runs only the scripts with the request's nonce", () => {
    const policy = ContentSecurityPolicy.forNonce("abc");

    expect(policy).toContain("script-src 'self' 'nonce-abc' 'strict-dynamic'");
    expect(policy).not.toContain("unsafe-eval");
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).toContain("object-src 'none'");
  });

  it("lets the development server evaluate the code it reloads", () => {
    expect(ContentSecurityPolicy.forNonce("abc", true)).toContain("'nonce-abc' 'strict-dynamic' 'unsafe-eval'");
  });

  it("makes a different nonce of 128 bits each time", () => {
    const nonces = new Set(Array.from({ length: 20 }, () => ContentSecurityPolicy.nonce()));

    expect(nonces.size).toBe(20);
    expect(Buffer.from([...nonces][0]!, "base64")).toHaveLength(16);
  });
});
