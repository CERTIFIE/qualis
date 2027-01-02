import { describe, expect, it } from "vitest";
import { inLines, linesOf } from "./helpers.js";

/** A rule, the lines of the code it reports and the code itself. */
const CASES: [id: string, reported: number[], code: string[]][] = [
  [
    "weak-content-policy",
    [2, 3, 4, 5, 6, 7, 8],
    [
      "import helmet from 'helmet';",
      "res.set({ 'Content-Security-Policy': \"script-src 'self' 'unsafe-eval'\" });",
      "headers['Content-Security-Policy'] = 'default-src *';",
      "res.header('content-security-policy', [\"default-src 'self'\", 'script-src https:'].join('; '));",
      "const rules = [{ key: 'Content-Security-Policy', value: 'script-src data:' }];",
      "app.use(helmet({ contentSecurityPolicy: false }));",
      "app.use(helmet({ contentSecurityPolicy: { directives: { scriptSrc: [\"'self'\", \"'unsafe-inline'\"] } } }));",
      "app.register(helmet, { contentSecurityPolicy: { directives: { 'script-src': ['*'] } } });",
      "app.use(helmet({ contentSecurityPolicy: { directives: { scriptSrc: [(req, res) => nonce(res), \"'unsafe-inline'\"] } } }));",
      "app.use(helmet()); app.use(other({ contentSecurityPolicy: false })); app.use(helmet(options));",
      "res.setHeader('Content-Security-Policy', policy); res.set('Content-Security-Policy', [a, 'script-src *'].join());",
      "res.setHeader('Content-Security-Policy', `script-src 'nonce-${nonce}' 'unsafe-inline'`);",
    ],
  ],
  [
    "weak-transport-security",
    [2, 3, 4, 5],
    [
      "import helmet from 'helmet';",
      "app.use(helmet({ hsts: false }));",
      "app.use(helmet.hsts({ maxAge: 60 * 60 * 24 }));",
      "app.use(helmet.strictTransportSecurity({ maxAge: 0 }));",
      "res.writeHead(200, { 'Strict-Transport-Security': 'max-age=60' });",
      "app.use(helmet.hsts({ maxAge: 60 * 60 * 24 * 365 })); app.use(helmet.hsts({ maxAge: days * 86400 })); app.use(helmet.hsts());",
      "app.use(helmet.other({ maxAge: 1 })); app.use(helmet({ hsts: { preload: true } }));",
    ],
  ],
  [
    "open-framing",
    [2, 3],
    [
      "import helmet from 'helmet';",
      "res.removeHeader('X-Frame-Options');",
      "app.use(helmet({ contentSecurityPolicy: false, frameguard: false }));",
      "app.use(helmet({ xFrameOptions: false })); map.delete('a'); res.removeHeader(name);",
      "app.use(helmet({ xFrameOptions: { action: 'deny' } }));",
    ],
  ],
  [
    "open-framing",
    [2],
    ["res.removeHeader('X-Frame-Options');", "res.setHeader('Content-Security-Policy', 'frame-ancestors *');"],
  ],
  [
    "leaky-referrer",
    [2, 3, 4],
    [
      "import helmet from 'helmet';",
      "app.use(helmet({ referrerPolicy: { policy: ['no-referrer', 'unsafe-url'] } }));",
      "fetch(url, { referrerPolicy: 'unsafe-url' });",
      "app.use(helmet.referrerPolicy({ policy: 'no-referrer-when-downgrade' }));",
      "app.use(helmet({ referrerPolicy: { policy: 'no-referrer' } })); fetch(url, { referrerPolicy: policy });",
    ],
  ],
  [
    "server-disclosure",
    [2, 3, 4, 5],
    [
      "import helmet from 'helmet';",
      "app.enable('x-powered-by');",
      "app.set('X-Powered-By', true);",
      "app.use(helmet({ hidePoweredBy: false }));",
      "export default { poweredByHeader: true };",
      "app.set('x-powered-by', false); app.use(helmet({ xPoweredBy: true })); const next = { poweredByHeader: false };",
    ],
  ],
  [
    "cross-site-cookie",
    [1, 2],
    [
      "app.use(session({ cookie: { sameSite: 'None' } }));",
      "res.setHeader('Set-Cookie', 'a=1; Secure; SameSite=None');",
      "res.cookie('a', 1, { sameSite: 'strict' }); res.cookie('a', 1, { sameSite });",
    ],
  ],
  [
    "shared-private-page",
    [1, 2],
    [
      "app.get('/a', (req, res) => { res.cookie('a', 1); res.set('Cache-Control', 's-maxage=60'); });",
      "app.get('/a', (ctx) => { ctx.set('Cache-Control', 'public'); ctx.body = ctx.state.user; });",
      "app.get('/a', (req, res) => { res.set('Cache-Control', 'public'); res.json(list); });",
      "app.get('/a', (req, res) => { res.set('Cache-Control', 'no-store'); res.json(req.user); });",
      "res.set('Cache-Control', 'public'); res.set('Cache-Control', age);",
    ],
  ],
  [
    "session-on-static-files",
    [7],
    [
      "import express, { static as files } from 'express';",
      "import session from 'cookie-session';",
      "app.use(express.static('public'));",
      "app.use(session());",
      "other.use(express.static('public'));",
      "app.use(express.json()); app.use(router); app.use(make());",
      "app.use('/files', files('public'));",
    ],
  ],
  [
    "missing-security-headers",
    [2],
    [
      "import Koa from 'koa'; import { Router } from 'express';",
      "const app = new Koa();",
      "const router = Router(); const map = new Map();",
      "ctx.set('X-Content-Type-Options', 'nosniff');",
    ],
  ],
];

describe("rules about the headers of the answers", () => {
  it.each(CASES)("%s reports the lines %j", async (id, reported, code) => {
    expect(await inLines(id, code)).toEqual(reported);
  });

  it("reads the headers a page declares in its markup", async () => {
    const page =
      'const Head = () => <head>\n<meta httpEquiv="Content-Security-Policy" content="default-src *" />\n<meta httpEquiv=\'Content-Security-Policy\' content={`default-src \'self\'`} />\n<meta httpEquiv={name} content />\n<meta charSet="utf-8" /></head>;';

    expect(await linesOf("weak-content-policy", page, { ext: ".tsx" })).toEqual([2]);
    const link = "const A = () => <a href='/a' referrerPolicy='unsafe-url'>A</a>;";

    expect(await linesOf("leaky-referrer", link, { ext: ".tsx" })).toEqual([1]);
  });
});
