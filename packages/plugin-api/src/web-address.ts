/** What the security rules of the bundled plugins ask about the text of an address. */
export class WebAddress {
  /** Names and networks that never leave the machine or the local network, and the ones reserved for examples. */
  private static readonly LOCAL =
    /^(localhost|127\.|0\.0\.0\.0|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1|[\w-]+(:|\/|$)|[^/:]*\.(local|localhost|internal|test|example|invalid)(:|\/|$)|([\w-]+\.)*example\.(com|org|net)(:|\/|$))/i;

  /** Addresses that only name something, such as an XML namespace. */
  private static readonly NAMESPACE = /^(www\.w3\.org|schemas\.|xmlns\.|ns\.|purl\.org|json-schema\.org)/i;

  private static readonly DOMAIN =
    /^(https?:\/\/)?([a-z0-9-]+\.)+(com|org|net|io|dev|app|co|eu|it|de|fr|uk|es|ru|jp|cn|in)$/i;

  /** Whether a text is an address that sends its data in clear over the network. */
  static isClearText(text: string): boolean {
    const address = /^http:\/\/(.+)$/i.exec(text)?.[1];

    return address !== undefined && !WebAddress.LOCAL.test(address) && !WebAddress.NAMESPACE.test(address);
  }

  /**
   * Whether the start of an address already says which site it goes to, so that what follows cannot change it:
   * `https://shop.example/…` or a path such as `/orders/…` and `orders/…`. `//` and `/\` at the start name another site.
   */
  static fixesSite(start: string): boolean {
    return (
      /^([a-z]+:)?\/\/[^/?#]+[/?#]/i.test(start) || /^\/[^/\\]/.test(start) || /^[\w.~-]*[?#]|^[\w.~-]+\//.test(start)
    );
  }

  /** Whether a text is the name of a site without a path: `example.com`, `https://example.com`. */
  static isDomain(text: string): boolean {
    return WebAddress.DOMAIN.test(text);
  }
}
