import { describe, expect, it } from "vitest";
import { inLines, linesOf } from "./helpers.js";

/** The start of an address in clear, which the lint of this repository does not want written. */
const CLEAR = ["http", ""].join("://");

/** A rule, the lines of the code it reports and the code itself. */
const CASES: [id: string, reported: number[], code: string[]][] = [
  [
    "no-ssrf",
    [2, 3, 4, 5, 6],
    [
      "import axios from 'axios'; import http from 'node:http';",
      "fetch(req.query.url);",
      "axios.get(`${req.body.host}/a`);",
      "axios({ url: String(ctx.query.url), method: 'get' });",
      "function a(req) { const { url } = req.query; const copy = url.trim(); http.get(copy); }",
      "fetch('https://' + req.params.host);",
      "fetch('https://a.example/' + req.params.id);",
      "fetch(`/api/${req.params.id}`);",
      "function b(req) { const url = req.query.url; if (!ALLOWED.has(url)) return; fetch(url); }",
      "fetch(url); load(req.query.url); axios.get();",
      "const BASE = 'https://b.example/v1'; fetch(`${BASE}/${req.query.id}`);",
      "const full = 'https://c.example/' + req.query.id; fetch(full);",
      "fetch(process.env.API + '/a/' + req.query.id); fetch(`${config.host}/${req.query.id}`); fetch('a/' + req.query.id);",
    ],
  ],
  [
    "no-path-traversal",
    [2, 3, 4, 5],
    [
      "import fs from 'node:fs'; import path from 'node:path';",
      "fs.readFileSync(path.join('a', req.query.name));",
      "fs.promises.readFile(req.body.path);",
      "res.sendFile(`/a/${req.params.name}`);",
      "function a({ query: { name } }, res) {} function b(req) { const { query: { name } } = req; fs.rmSync(name); }",
      "res.sendFile(req.params.name, { root: '/a' });",
      "fs.readFileSync(path.join('a', path.basename(req.query.name)));",
      "function c(req) { const p = path.resolve('a', req.query.p); if (!p.startsWith('a')) return; fs.readFileSync(p); }",
      "fs.readFileSync('a'); fs.readFileSync(name);",
      "function d(req) { const p = path.join('a', req.url); if (path.relative('a', p)[0] === '.') return; fs.readFileSync(p); }",
      "fs.readFileSync(pages[req.query.name]);",
      "fs.readFileSync(String(req.query.name.length));",
    ],
  ],
  [
    "no-request-code",
    [2, 3, 4],
    [
      "import vm from 'node:vm';",
      "new vm.Script(req.body.code);",
      "import(`./${req.query.page}.js`);",
      "require(req.query.page || 'a');",
      "import('./a.js'); require(name); vm.runInNewContext('1');",
    ],
  ],
  [
    "no-nosql-injection",
    [1, 2, 3],
    [
      "users.findOne({ name: req.body.name });",
      "users.find(req.query);",
      "function a(req) { const filter = { id: req.query.id }; users.deleteMany(filter); }",
      "users.findOne({ name: String(req.body.name) });",
      "users.findOne({ id: req.params.id });",
      "list.find((u) => u.id === req.body.id);",
      "users.findOne({ where: { id: req.body.id } });",
      "users.insertOne({ name: req.body.name });",
    ],
  ],
  [
    "no-open-redirect",
    [1, 2, 3, 4, 5],
    [
      "res.redirect(302, req.query.next);",
      "location.href = new URLSearchParams(location.search).get('next');",
      "window.location = location.hash.slice(1);",
      "location.assign(url.searchParams.get('to'));",
      "redirect('//' + searchParams.get('to'));",
      "res.redirect('/users/' + req.params.id);",
      "res.redirect('/home'); location.reload();",
      "link.href = location.hash;",
    ],
  ],
  [
    "no-prototype-pollution",
    [2, 3],
    [
      "import _ from 'lodash';",
      "o[req.body.a][req.body.b] = 1;",
      "_.set(o, req.body.path, 1);",
      "o[req.body.a] = 1;",
      "o[a][b] = 1;",
      "_.get(o, req.body.path); map.set(a, req.body.b);",
    ],
  ],
  [
    "no-request-regex",
    [1, 2],
    [
      "new RegExp(req.query.q);",
      "RegExp(`^${req.query.q}`);",
      "new RegExp(escapeRegExp(req.query.q));",
      "new RegExp(q);",
    ],
  ],
  [
    "no-unsafe-deserialization",
    [2, 3, 4],
    [
      "import { unserialize } from 'node-serialize'; import v8 from 'node:v8'; import yaml from 'js-yaml';",
      "unserialize(a);",
      "v8.deserialize(req.body);",
      "yaml.load(a, { schema: yaml.DEFAULT_FULL_SCHEMA });",
      "v8.deserialize(a); yaml.load(a); unserialize(); parse(a);",
    ],
  ],
  [
    "no-reflected-xss",
    [1, 2, 3, 4],
    [
      "res.send('Hi ' + req.query.name);",
      "res.status(200).send(req.query.name);",
      "res.write(`<b>${req.query.name}</b>`);",
      "res.type('html').end(req.query.name);",
      "res.send(req.body);",
      "res.type('text').send(req.query.name);",
      "res.end(req.query.name);",
      "res.json(req.query.name);",
      "socket.send(req.query.name);",
      "res.send(escapeHtml(req.query.name)); res.send();",
    ],
  ],
  [
    "open-cors",
    [2, 3, 4, 5, 6],
    [
      "import cors from 'cors';",
      "app.use(cors());",
      "app.use(cors({ origin: '*' }));",
      "app.use(cors({ origin: true, credentials: true }));",
      "res.setHeader('access-control-allow-origin', '*');",
      "const headers = { 'Access-Control-Allow-Origin': '*' };",
      "app.use(cors({ origin: 'https://a.example' }));",
      "app.use(cors({ origin })); app.use(cors(options)); app.use(other());",
      "res.setHeader('Access-Control-Allow-Origin', origin);",
    ],
  ],
  [
    "insecure-cookie",
    [2, 3, 4, 5, 6],
    [
      "import session from 'express-session';",
      "res.cookie('session', id);",
      "res.cookie('theme', 'dark', { secure: false });",
      "cookies.set('auth_token', id, { httpOnly: true });",
      "app.use(session({ cookie: { secure: false } }));",
      "document.cookie = 'session=' + id;",
      "res.cookie('session', id, { httpOnly: true, secure: isProduction });",
      "res.cookie('session', id, options); res.cookie('sid', id, { ...options });",
      "res.cookie('theme', 'dark'); document.cookie = 'theme=dark';",
      "app.use(session({ secret })); map.set('session', id);",
    ],
  ],
  [
    "exposed-error",
    [2, 3, 4, 5],
    [
      "import errorhandler from 'errorhandler';",
      "res.status(500).send(err.stack);",
      "res.json({ error: err });",
      "res.send(error);",
      "app.use(errorhandler());",
      "res.json({ error: err.message });",
      "res.json({ error: 'x' }); log.send(err);",
      "if (isDevelopment) { app.use(errorhandler()); }",
    ],
  ],
  [
    "unrestricted-upload",
    [2, 3, 4],
    [
      "import multer from 'multer'; import fileUpload from 'express-fileupload';",
      "multer();",
      "multer({ dest: './public/files', limits });",
      "app.use(fileUpload({ useTempFiles: true }));",
      "multer({ dest: 'files', limits: { fileSize: 1 } });",
      "multer(options); multer({ ...options }); other({});",
    ],
  ],
  [
    "logged-secret",
    [1, 2, 3, 4],
    [
      "console.log('a', password);",
      "logger.info(`a ${user.apiKey}`);",
      "this.log.debug({ user, accessToken });",
      "log.warn('a' + (b + secret), { key: client_secret });",
      "console.log(password.length, mask(password), token);",
      "console.table(password); vault.info(password);",
    ],
  ],
  [
    "log-injection",
    [1, 2],
    [
      "console.log('a ' + req.query.user);",
      "logger.warn(`a ${req.headers.host}`);",
      "console.log('a', { user: req.query.user });",
      "console.log(req.query.user.replace(/\\n/g, ''));",
    ],
  ],
  [
    "unverified-jwt",
    [2, 3, 4, 5],
    [
      "import jwt, { decode } from 'jsonwebtoken'; import other from 'jose';",
      "decode(a);",
      "jwt.verify(a, key, { algorithms: ['none'] });",
      "jwt.verify(a, null);",
      "jwt.verify(a, key, { ignoreExpiration: true });",
      "jwt.verify(a, key); jwt.sign(a, key); other.decode(a);",
    ],
  ],
  [
    "predictable-secret",
    [1, 2, 3, 4],
    [
      "const token = Math.random();",
      "const a = { salt: String(Math.random()) };",
      "function resetCode() { return Math.random(); }",
      "user.otp = Math.floor(Math.random() * 1e6);",
      "const color = Math.random();",
      "const secret = other.random(); Math.random();",
    ],
  ],
  [
    "weak-password-hash",
    [2, 3, 4],
    [
      "import { createHash, pbkdf2Sync } from 'node:crypto'; import bcrypt from 'bcrypt';",
      "createHash('sha512').update(user + password);",
      "pbkdf2Sync(a, b, 1_000, 32, 'sha256');",
      "bcrypt.hash(a, 4);",
      "createHash('sha256').update(content); hash.update(password); createHmac('a', b).update(password);",
      "pbkdf2Sync(a, b, 600000, 32, 'sha256'); pbkdf2Sync(a, b, n, 32, 'sha256'); bcrypt.hashSync(a, 12);",
      "bcrypt.compare(a, 4);",
    ],
  ],
  [
    "timing-unsafe-comparison",
    [1, 2, 3],
    [
      "if (signature === expected) {}",
      "if (req.headers['x-hmac'] !== hmac(body)) {}",
      "if (user.apiKey == given) {}",
      "if (signature === undefined || signature === 'x') {}",
      "if (token === next || hash === previous) {}",
      "if (secret.length === size) {}",
    ],
  ],
  [
    "stored-token",
    [1, 2, 3],
    [
      "localStorage.setItem('accessToken', a);",
      "window.sessionStorage.setItem(tokenKey.jwt, a);",
      "const KEY = 'user-token'; localStorage.setItem(KEY, a);",
      "localStorage.setItem('theme', a); localStorage.getItem('token'); cache.setItem('token', a);",
    ],
  ],
  [
    "no-old-tls",
    [1, 2],
    [
      "a({ minVersion: 'TLSv1.1' });",
      "a({ secureProtocol: 'TLSv1_method' });",
      "a({ minVersion: 'TLSv1.3', other: 'TLSv1' });",
    ],
  ],
  [
    "fixed-iv",
    [2, 3, 4, 5],
    [
      "import { createCipheriv, randomBytes } from 'node:crypto';",
      "const iv = Buffer.from('000'); createCipheriv('a', key, iv);",
      "createCipheriv('a', key, Buffer.alloc(16));",
      "createCipheriv('a', key, new Uint8Array(16));",
      "createCipheriv('a', key, Buffer.from([1, 2]));",
      "createCipheriv('a', key, randomBytes(12)); createCipheriv('aes-256-ecb', key, null);",
      "const other = new Uint8Array(12); crypto.getRandomValues(other); createCipheriv('a', key, other);",
      "createCipheriv('a', key, given);",
    ],
  ],
  [
    "short-rsa-key",
    [1],
    ["a({ modulusLength: 1024 });", "a({ modulusLength: 4096 });", "a({ modulusLength: n, other: 1 });"],
  ],
  [
    "no-clear-text",
    [2, 3],
    [
      "import axios from 'axios';",
      `fetch('${CLEAR}api.acme.io/a');`,
      `axios.post(\`${CLEAR}api.acme.io/\${id}\`);`,
      `fetch('${CLEAR}localhost:3000'); fetch('https://api.acme.io');`,
      `const NS = '${CLEAR}api.acme.io';`,
    ],
  ],
  [
    "no-external-entities",
    [2],
    [
      "import libxml from 'libxmljs2'; import other from 'xml';",
      "libxml.parseXml(a, { noent: true });",
      "libxml.parseXml(a, { noent: false }); other.parse(a, { noent: true });",
    ],
  ],
  ["slow-regex", [1, 2], ["/^(a+)+$/.test(a);", "new RegExp('^(b*)*c');", "/^a+$/.test(a); new RegExp(a);"]],
  [
    "unchecked-message",
    [1, 2, 3],
    [
      "w.postMessage(a, '*');",
      "window.addEventListener('message', (e) => run(e.data));",
      "window.onmessage = function (e) { run(e.data); };",
      "w.postMessage(a, origin); worker.postMessage(a);",
      "addEventListener('message', (e) => { if (e.origin === a) run(e.data); });",
      "worker.addEventListener('message', (e) => run(e.data)); window.addEventListener('click', () => a());",
      "window.addEventListener('message', handler);",
    ],
  ],
  [
    "incomplete-escape",
    [1, 2, 3],
    [
      "a.replace('<', '&lt;');",
      `a.replace("'", "\\\\'");`,
      `a.replace("'", "''");`,
      "a.replace(/</g, '&lt;'); a.replaceAll('<', '&lt;'); a.replace('/', '-'); a.replace('a', 'b');",
    ],
  ],
  [
    "loose-domain-check",
    [1, 2, 3],
    [
      "url.includes('example.com');",
      "req.headers.origin.startsWith('https://example.com');",
      "host.endsWith('example.com');",
      "host.endsWith('.example.com'); url.startsWith('https://example.com/');",
      "text.includes('example.com'); url.includes('/a'); url.match('example.com');",
    ],
  ],
  [
    "script-url",
    [1, 2],
    ["a.href = 'javascript:b()';", "const a = { href: 'javascript:void(0)' };", "const re = f('javascript:b');"],
  ],
  [
    "open-electron-window",
    [1, 2],
    [
      "new BrowserWindow({ webPreferences: { nodeIntegration: true } });",
      "const o = { webPreferences: { contextIsolation: false, preload } };",
      "const p = { webPreferences: { nodeIntegration: false }, webSecurity: false };",
    ],
  ],
  [
    "archive-path",
    [2, 3, 4],
    [
      "import fs from 'node:fs'; import path from 'node:path';",
      "function a(entry) { fs.writeFileSync(path.join('o', entry.path), b); }",
      "function b(e) { const file = path.join('o', e.name); fs.createWriteStream(file); }",
      "function c(z) { fs.mkdirSync(z.entryName); }",
      "function d(entry) { if (entry.path.includes('..')) return; fs.writeFileSync(entry.path, b); }",
      "function e(user) { fs.writeFileSync(user.name, b); fs.readFileSync(entry.path); }",
    ],
  ],
  [
    "world-writable",
    [2, 3, 4],
    [
      "import fs from 'node:fs';",
      "fs.chmodSync(a, 0o777);",
      "fs.chmod(a, '666', b);",
      "fs.writeFileSync(a, b, { mode: 0o666 });",
      "fs.chmodSync(a, 0o755); fs.writeFileSync(a, b, { mode: 'production' }); chmod(a, 0o777);",
    ],
  ],
];

describe("the security rules", () => {
  it.each(CASES)("%s reports the lines it should", async (id, reported, code) => {
    expect([...new Set(await inLines(id, code))]).toEqual(reported);
  });

  it("no-ssrf knows the parameters of NestJS", async () => {
    const code = [
      "class Pages {",
      "  @Get() load(@Query('url') url: string, name: string) {",
      "    fetch(url);",
      "    fetch(name);",
      "  }",
      "}",
    ];

    expect(await inLines("no-ssrf", code)).toEqual([3]);
  });

  it("open-frame asks for a sandbox on external pages", async () => {
    const code = [
      "const a = <iframe src='https://a.example' />;",
      "const b = <iframe src={`https://a.example/${id}`}></iframe>;",
      "const c = <iframe src='https://a.example' sandbox='' />;",
      "const d = <iframe src='/a' />;",
      "const e = <iframe src='https://a.example' {...props} />;",
      "const f = <img src='https://a.example' />;",
    ];

    expect(await linesOf("open-frame", code.join("\n"), { ext: ".tsx" })).toEqual([1, 2]);
  });
});
