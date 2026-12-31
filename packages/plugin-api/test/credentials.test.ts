import { describe, expect, it } from "vitest";
import { Credentials } from "../src/index.js";

describe("Credentials", () => {
  it("knows the names of secrets", () => {
    expect(
      ["password", "dbPwd", "API_KEY", "clientSecret", "auth-token"].map((n) => Credentials.isCredentialName(n)),
    ).toEqual([true, true, true, true, true]);

    expect(Credentials.isCredentialName("passwordHint")).toBe(false);
  });

  it("tells a secret from a label, a key name and a placeholder", () => {
    expect(Credentials.looksLikeSecret("password", "s3cr3t!x")).toBe(true);
    expect(Credentials.looksLikeSecret("password", "abc")).toBe(false);
    expect(Credentials.looksLikeSecret("password", "Enter your password")).toBe(false);
    expect(Credentials.looksLikeSecret("apiKey", "API_KEY")).toBe(false);

    expect(
      ["********", "<password>", "${SECRET}", "{0}"].map((v) => Credentials.looksLikeSecret("password", v)),
    ).toEqual([false, false, false, false]);
  });
});
