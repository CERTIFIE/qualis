/** Karp-Rabin rolling hashes of token windows, with two independent bases to make collisions negligible. */
export class RollingHash {
  private static readonly B1 = 31;
  private static readonly B2 = 131;
  private static readonly M = 2 ** 31 - 1;

  /** A number for the text of a token. */
  static image(image: string): number {
    let h = 0;

    for (let i = 0; i < image.length; i++) {
      h = (Math.imul(h, 31) + image.charCodeAt(i)) | 0;
    }

    return h >>> 0;
  }

  /** Hashes of every window of `size` consecutive tokens. */
  static windows(tokens: number[], size: number): string[] {
    const out: string[] = [];

    if (tokens.length < size) {
      return out;
    }

    const { B1, B2, M } = RollingHash;
    const p1 = RollingHash.modPow(B1, size - 1);
    const p2 = RollingHash.modPow(B2, size - 1);
    let h1 = 0;
    let h2 = 0;

    for (const [i, token] of tokens.entries()) {
      const t = token % M;

      if (i >= size) {
        const old = (tokens[i - size] ?? 0) % M;

        h1 = (h1 - RollingHash.mulMod(old, p1) + M) % M;
        h2 = (h2 - RollingHash.mulMod(old, p2) + M) % M;
      }

      h1 = (RollingHash.mulMod(h1, B1) + t) % M;
      h2 = (RollingHash.mulMod(h2, B2) + t) % M;

      if (i >= size - 1) {
        out.push(`${h1}:${h2}`);
      }
    }

    return out;
  }

  private static modPow(base: number, exp: number): number {
    let result = 1;

    for (let i = 0; i < exp; i++) {
      result = Number((BigInt(result) * BigInt(base)) % BigInt(RollingHash.M));
    }

    return result;
  }

  private static mulMod(a: number, b: number): number {
    const M = RollingHash.M;
    // a, b < 2^31: split to stay within double precision.
    const hi = Math.floor(a / 65536);
    const lo = a % 65536;

    return (((hi * b) % M) * 65536 + lo * b) % M;
  }
}
