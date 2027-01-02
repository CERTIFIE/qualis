import { describe, expect, it } from "vitest";
import { Credentials, WebAddress } from "../src/index.js";

const clear = (address: string) => ["http", address].join("://");

describe("WebAddress", () => {
  it("knows the addresses that send their data in clear", () => {
    const addresses = [
      clear("api.acme.io/login"),
      "https://api.acme.io",
      clear("localhost:3000"),
      clear("127.0.0.1"),
      clear("192.168.1.2/a"),
      clear("172.20.0.1/b"),
      clear("www.w3.org/2000/svg"),
      clear("api.example.com/a"),
      clear("db:8080/a"),
      clear("shop.internal"),
      "wss://a.io",
      clear(""),
    ];

    expect(addresses.filter((address) => WebAddress.isClearText(address))).toEqual([clear("api.acme.io/login")]);
  });

  it("knows when the start of an address says the site", () => {
    const starts = ["https://a.io/", "//a.io/", "/orders", "?a=", "https://a.io", "//", "/", "", "/\\a", "a", "a/"];

    expect(starts.filter((start) => WebAddress.fixesSite(start))).toEqual([
      "https://a.io/",
      "//a.io/",
      "/orders",
      "?a=",
      "a/",
    ]);
  });

  it("knows the name of a site", () => {
    expect(["a.com", "https://b.a.io", "a.b", "/a.com", "a.com/x"].filter((t) => WebAddress.isDomain(t))).toEqual([
      "a.com",
      "https://b.a.io",
    ]);
  });
});

describe("Credentials", () => {
  it("tells a secret from a token of a parser", () => {
    const names = ["password", "accessToken", "api_key", "jwt", "token", "passwordLength", "nextToken"];

    expect(names.filter((name) => Credentials.isSecretName(name))).toEqual([
      "password",
      "accessToken",
      "api_key",
      "jwt",
    ]);

    expect(names.filter((name) => Credentials.isPasswordName(name))).toEqual(["password"]);

    expect(["token", "resetCode", "salt", "code", "key"].filter((name) => Credentials.isUnguessableName(name))).toEqual(
      ["token", "resetCode", "salt"],
    );
  });
});
