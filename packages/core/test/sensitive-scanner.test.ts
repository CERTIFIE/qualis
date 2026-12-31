import { describe, expect, it } from "vitest";
import { SensitiveFile } from "../src/sensitive/sensitive-file.js";
import { SensitiveScanner } from "../src/sensitive/sensitive-scanner.js";
import { SourceMask } from "../src/sensitive/source-mask.js";

// The values are put together here, so that this file holds none that a scanner (Qualis included) would report.
const join = (...parts: string[]) => parts.join("");
const RANDOM = "q7Rz2LmX9vKc4TnB8wYp3HsD6fJg1NaE5uQe0ZiV7oWxCbM";
const HEX = "9f8e7d6c5b4a39281706f5e4d3c2b1a0";
const PASSWORD = join("Tr0ub4", "dor&3");

const scan = (file: string, text: string, analyzed = false) =>
  SensitiveScanner.scan(new SensitiveFile(file, text, analyzed));
const rules = (file: string, text: string, analyzed = false) => scan(file, text, analyzed).map((f) => f.rule);
const values = (file: string, text: string) => scan(file, text).map((f) => text.slice(f.start, f.end));

const pem = (kind: string) => join("-----BEGIN ", kind, "-----\n", RANDOM, "\n", RANDOM, "\n-----END ", kind, "-----");

describe("private keys and certificates", () => {
  it.each(["PRIVATE KEY", "RSA PRIVATE KEY", "OPENSSH PRIVATE KEY", "ENCRYPTED PRIVATE KEY"])("finds a %s", (kind) => {
    const text = `before\n${pem(kind)}\nafter`;

    expect(rules("deploy/server.pem", text)).toEqual(["private-key"]);
    expect(values("deploy/server.pem", text)).toEqual([pem(kind)]);
  });

  it("finds a key in the string of a JSON file, and a PuTTY one", () => {
    expect(rules("account.json", JSON.stringify({ data: pem("PRIVATE KEY") }))).toEqual(["private-key"]);
    expect(rules("id.ppk", join("PuTTY-User-", "Key-File-3: ssh-ed25519\n"))).toEqual(["private-key"]);
  });

  it("finds a chain of certificates once, and a binary certificate", () => {
    expect(rules("chain.pem", `${pem("CERTIFICATE")}\n${pem("CERTIFICATE")}`)).toEqual(["certificate"]);
    expect(rules("server.crt", "")).toEqual(["certificate"]);
  });

  it("ignores a header without a key", () => {
    expect(rules("src/pem.py", 'if text.startswith("-----BEGIN PRIVATE KEY-----"):\n    return True\n')).toEqual([]);
  });
});

describe("tokens with a known format", () => {
  it.each([
    ["AWS access key", join("AKIA", "Q7RZ2LMX3VKC4TNB")],
    ["GitHub token", join("ghp_", RANDOM.slice(0, 36))],
    ["GitHub app token", join("ghs_", "1234_eyJhbGci.", RANDOM, ".", RANDOM)],
    ["GitHub token", join("github_pat_", RANDOM, RANDOM)],
    ["GitLab token", join("glpat-", RANDOM.slice(0, 20))],
    ["Slack token", join("xoxb-", "2847561930-", RANDOM.slice(0, 24))],
    ["Stripe live key", join("sk_live_", RANDOM.slice(0, 24))],
    ["Google API key", join("AIza", RANDOM.slice(0, 35))],
    ["OpenAI key", join("sk-proj-", RANDOM.slice(0, 20), "T3Blbk", "FJ", RANDOM.slice(0, 20))],
    ["Anthropic key", join("sk-ant-", "api03-", RANDOM, RANDOM)],
    ["npm token", join("npm_", RANDOM.slice(0, 36))],
    ["SendGrid key", join("SG.", RANDOM.slice(0, 22), ".", RANDOM.slice(0, 43))],
    ["DigitalOcean token", join("dop_v1_", HEX, HEX)],
  ])("finds a %s", (what, token) => {
    const text = `const client = connect("${token}");\n`;

    expect(scan("src/client.ts", text, true)).toEqual([{ rule: "api-token", what, start: 24, end: 24 + token.length }]);
  });

  it("ignores the examples of a format", () => {
    expect(rules("docs/aws.md", join("AKIA", "IOSFODNN7EXAMPLE"))).toEqual([]);
    expect(rules("docs/github.md", join("ghp_", "x".repeat(36)))).toEqual([]);
  });
});

describe("written credentials", () => {
  it.each([
    [".env", `DB_PASSWORD=${PASSWORD}\n`],
    ["config/app.yml", `db:\n  password: ${PASSWORD} # production\n`],
    ["config/app.json", `{ "apiKey": "${HEX}" }`],
    ["app.properties", `db.password=${PASSWORD}`],
    ["Web.config", `<add key="ApiKey" value="${HEX}" />`],
    ["settings.xml", `<password>${PASSWORD}</password>`],
    ["app/settings.py", `SMTP_PASSWORD = "${PASSWORD}"`],
    ["appsettings.json", `{ "Default": "Server=db;User Id=app;Password=${PASSWORD};" }`],
    ["src/db.ts", join("postgres:", "//shop:", PASSWORD, "@db.shop.it/orders")],
  ])("finds one in %s", (file, text) => {
    expect(rules(file, text)).toContain("written-credential");
    expect(values(file, text).some((v) => v === PASSWORD || v === HEX)).toBe(true);
  });

  it.each([
    ["config/app.yml", "password: ${DB_PASSWORD}"],
    ["config/app.yml", 'password: "{{ vault_password }}"'],
    ["config/app.yml", "existingSecret: shop-database"],
    ["locales/de.json", '{ "password": "Passwort" }'],
    ["config/app.yml", "password: change-me-1"],
    ["config/app.yml", "password: /run/secrets/db"],
    ["openapi.yml", "password: string"],
    [".env.example", `DB_PASSWORD=${PASSWORD}`],
    ["docker.yml", join("url: postgres:", "//shop:", PASSWORD, "@localhost/orders")],
    ["docker.yml", join("url: postgres:", "//shop:password@db/orders")],
  ])("ignores the value of %s: %s", (file, text) => {
    expect(rules(file, text)).toEqual([]);
  });

  it("leaves the variables of analysed code to the rule of the plugin", () => {
    expect(rules("src/db.ts", `const password = "${PASSWORD}";`, true)).toEqual([]);
  });

  it("takes a word for a weak password in a file of environment variables", () => {
    expect(rules("prod.env", "DB_PASSWORD=postgres")).toEqual(["written-credential"]);
  });
});

describe("files that hold secrets", () => {
  it.each([".env", "apps/web/.env.local", ".env.production.local"])("finds %s with values", (file) => {
    expect(rules(file, "PORT=3000\n")).toEqual(["secret-file"]);
    expect(rules(file, "# nothing yet\nPORT=\n")).toEqual([]);
  });

  it("finds key stores, states and login files", () => {
    expect(["release.p12", "infra/main.tfstate", ".git-credentials"].flatMap((f) => rules(f, ""))).toEqual([
      "secret-file",
      "secret-file",
      "secret-file",
    ]);
  });

  it("ignores templates, shared defaults and the Android debug key", () => {
    expect([".env.example", ".env.development", "debug.keystore"].flatMap((f) => rules(f, "PORT=3000\n"))).toEqual([]);
  });
});

describe("personal identifiers", () => {
  it("finds what the check digits confirm", () => {
    const iban = join("DE", "75512108001245126199");

    expect(values("seed.sql", join("VRDGPP80", "A01H501", "U"))).toHaveLength(1);
    expect(values("seed.sql", `pay to ${iban}, please`)).toEqual([iban]);
    expect(values("seed.sql", join("4539 1488", " 0343 6467"))).toHaveLength(1);
    expect(values("seed.sql", `card: ${join("45391488", "03436467")}`)).toHaveLength(1);
    expect(values("seed.sql", `ssn: ${join("536-22", "-8726")}`)).toHaveLength(1);
  });

  it("ignores the coordinates of a drawing", () => {
    expect(rules("logo.svg", join("4539 1488", " 0343 6467"))).toEqual([]);
  });

  it("ignores wrong check digits, examples and numbers without a context", () => {
    expect(rules("seed.sql", join("VRDGPP80", "A01H501", "A"))).toEqual([]);
    expect(rules("seed.sql", "4242 4242 4242 4242 GB82 WEST 1234 5698 7654 32")).toEqual([]);
    expect(rules("seed.sql", `id ${join("45391488", "03436467")} and ${join("536-22", "-8726")}`)).toEqual([]);
  });
});

describe("names and addresses", () => {
  it.each([
    ["people.json", '{ "nome": "Giulia", "cognome": "Ferraris" }'],
    ["people.yml", "- firstName: Giulia\n  address: Corso Francia 8\n"],
    ["people.xml", "<nome>Giulia</nome>\n<dataNascita>1980-02-01</dataNascita>"],
    ["src/people.ts", 'const p = { fullName: "Giulia Ferraris", birthDate: "1980-02-01" };'],
    ["people.csv", "id;Nome;Cognome\n1;Giulia;Ferraris\n"],
    ["seed.sql", "INSERT INTO people (id, first_name, last_name) VALUES (1, 'Giulia', 'Ferraris');"],
    ["letter.txt", "Spedire a: Via Garibaldi 12, 20121 Milano"],
  ])("finds a record in %s", (file, text) => {
    expect(rules(file, text)).toEqual(["personal-record"]);
  });

  it("finds each row of a table", () => {
    expect(rules("people.csv", "name,first_name,last_name\n1,Giulia,Ferraris\n2,Luca,Moretti\n")).toHaveLength(2);
  });

  it.each([
    ["src/form.ts", 'const labels = { firstName: "First name", lastName: "Surname" };'],
    ["src/i18n/ru.json", '{ "firstName": "Имя", "lastName": "Фамилия" }'],
    ["src/user.ts", 'const user = { firstName: "John", lastName: "Doe" };'],
    ["src/net.ts", 'const server = { name: "Main", address: "10.0.0.1" };'],
    ["package.json", '{ "nome": "Giulia" }'],
    ["src/model.ts", "interface User { firstName: string; lastName: string; address: string }"],
  ])("ignores %s: %s", (file, text) => {
    expect(rules(file, text)).toEqual([]);
  });
});

describe("contact data", () => {
  const email = join("giulia.ferraris", "@", "gmail.com");

  it("finds the emails and the telephones of people", () => {
    expect(rules("src/notify.ts", `send("${email}");`)).toEqual(["contact-data"]);
    expect(rules("src/notify.ts", `const phone = "${join("+39 347", " 8812604")}";`)).toEqual(["contact-data"]);
  });

  it("ignores functions, examples, files, remotes and the contacts of the project", () => {
    const text = ["info@shop.it", "a.neri@example.com", "logo@2x.png", "git@github.com:shop/web", "x@1.0.tgz"].join(
      " ",
    );

    expect(rules("src/notify.ts", text)).toEqual([]);
    expect(rules("package.json", `{ "author": "${email}" }`)).toEqual([]);
    expect(rules("pnpm-lock.yaml", email)).toEqual([]);
    expect(rules("src/notify.js", `/* Copyright (c) 2026 Giulia <${email}> */`)).toEqual([]);
  });
});

describe("the scan of a file", () => {
  it("respects the qualis-ignore comments", () => {
    const secret = `password: ${PASSWORD}`;

    expect(rules("a.yml", `${secret} # qualis-ignore-line sensitive-data:written-credential -- local`)).toEqual([]);
    expect(rules("a.yml", `# qualis-ignore-next-line\n${secret}\n${secret}`)).toHaveLength(1);
    expect(rules("a.yml", `# qualis-ignore-file sensitive-data:api-token\n${secret}`)).toHaveLength(1);
  });

  it("takes a time that grows with the length of the text, whatever the text", () => {
    const started = Date.now();

    for (const text of [
      "a".repeat(300_000),
      "a.".repeat(150_000),
      "password = ".repeat(30_000),
      "Via A".repeat(50_000),
    ]) {
      scan("a.sql", text);
      scan("a.yml", text);
    }

    expect(Date.now() - started).toBeLessThan(10_000);
  });

  it("hides the values in a source without moving the rest", () => {
    const text = "a\nkey = secret;\nb\n";

    expect(SourceMask.hide(text, [{ startLine: 2, startColumn: 7, endLine: 2, endColumn: 13 }])).toBe(
      "a\nkey = ******;\nb\n",
    );
  });
});
