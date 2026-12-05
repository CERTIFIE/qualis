// Test identity provider: any user name signs in (any password), as <name>@example.com with a verified e-mail.
import Provider from "oidc-provider";

const qualis = process.env.QUALIS_PUBLIC_URL ?? "http://localhost:3001";
const provider = new Provider("http://localhost:3200", {
  clients: [
    {
      client_id: "qualis",
      client_secret: "qualis-test-secret",
      redirect_uris: [`${qualis}/api/auth/callback/oidc`],
      grant_types: ["authorization_code"],
      response_types: ["code"],
    },
  ],
  claims: { openid: ["sub"], email: ["email", "email_verified"], profile: ["name"] },
  findAccount: async (_ctx, id) => {
    const name = String(id).trim().toLowerCase().replace(/[^a-z0-9._-]+/g, "-") || "user";
    return { accountId: name, claims: async () => ({ sub: name, email: `${name}@example.com`, email_verified: true, name }) };
  },
  features: { devInteractions: { enabled: true } },
});
provider.listen(3200, () => console.log("Test identity provider on http://localhost:3200"));
