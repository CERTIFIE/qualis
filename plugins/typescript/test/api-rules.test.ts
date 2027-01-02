import { describe, expect, it } from "vitest";
import { inLines } from "./helpers.js";

const EXPRESS = "import express from 'express'; const app = express();";

/** A rule, the lines of the code it reports and the code itself. */
const CASES: [id: string, reported: number[], code: string[]][] = [
  [
    "missing-authorization",
    [2, 3],
    [
      EXPRESS,
      "app.post('/orders', save);",
      "app.put(`/orders/${id}`, async (req, res) => { await save(req.body); });",
      "app.post('/login', signIn); app.get('/orders', list); router.post('/orders', save); app.post(path, save);",
      "app.patch('/orders', (req, res) => { if (!req.session) { stop(); } }); app.delete('/a', requireUser, save);",
      "app.post('/a', (req, res) => { if (!canEdit(req)) { stop(); } }); app.post('orders', save); app.post('/a');",
    ],
  ],
  ["missing-authorization", [], [EXPRESS, "app.use(passport.initialize());", "app.post('/orders', save);"]],
  [
    "unchecked-object-access",
    [1, 2],
    [
      "app.get('/a/:id', auth, async (req, res) => { res.json(await A.findByPk(req.params.id)); });",
      "router.delete('/a/:id', requireLogin, async (req) => { await prisma.a.delete({ where: { id: req.params.id } }); });",
      "app.get('/a/:id', auth, async (req, res) => { const a = await A.findById(req.params.id); if (a.owner !== 1) { stop(); } });",
      "app.get('/a/:id', requireAdmin, async (req, res) => { res.json(await A.findById(req.params.id)); });",
      "app.get('/a', auth, async (req, res) => { res.json(await A.findById(1)); }); app.get('/a/:id', auth, show);",
    ],
  ],
  [
    "unchecked-object-access",
    [],
    ["app.get('/a/:id', async (req, res) => { res.json(await A.findById(req.params.id)); });"],
  ],
  [
    "overposting",
    [1, 2, 3, 4, 5],
    [
      "await A.create(req.body);",
      "await prisma.a.update({ where, data: request.body });",
      "Object.assign(a, req.body);",
      "const a = new User({ ...req.body, id });",
      "await prisma.a.create({ data: { ...req.body, id } });",
      "await A.create({ name: req.body.name }); await A.create(body); log(req.body); new Date(); new error(req.body);",
      "app.post('/a', validate(schema), (req) => { A.create(req.body); });",
      "async function a(req) { schema.parse(req.body); await A.create(req.body); }",
    ],
  ],
  [
    "unbounded-page-size",
    [1, 2, 3],
    [
      "A.find().limit(Number(req.query.size));",
      "function a(req) { const size = parseInt(req.query.size, 10); return prisma.a.findMany({ take: size }); }",
      "A.findAll({ limit: +req.query.n });",
      "A.find().limit(10); A.find().limit(size); A.findAll({ limit: Math.min(req.query.n, 50) });",
      "function b(req) { const size = Number(req.query.size); if (size > 100) { stop(); } return A.find().limit(size); }",
    ],
  ],
  [
    "login-without-limit",
    [1, 2],
    ["app.post('/api/login', signIn);", "app.post('/otp', check);", "app.get('/login', page); app.post('/a', f);"],
  ],
  ["login-without-limit", [], ["app.use(limiter);", "app.post('/login', signIn);"]],
  [
    "change-on-get",
    [1, 2],
    [
      "app.get('/a', async (req, res) => { await A.updateOne({}); });",
      "router.get('/b', async (req, res) => { const a = await prisma.a.create({ data }); res.json(a); });",
      "app.get('/a', async (req, res) => { cache.delete(1); await A.find(); }); app.get('/a', show);",
      "app.get('/logout', async (req, res) => { await sessions.destroy(1); });",
    ],
  ],
  [
    "unverified-webhook",
    [1, 2],
    [
      "app.post('/hooks/a', (req, res) => { save(req.body); });",
      "app.post('/webhook', save);",
      "app.get('/webhook', save); app.post('/orders', save);",
    ],
  ],
  ["unverified-webhook", [], ["import { verify } from './a.js';", "app.post('/webhook', save);"]],
  [
    "key-in-address",
    [1, 2, 3],
    [
      "const a = req.query.apiKey;",
      "const b = req.query['access_token'];",
      "const c = url.searchParams.get('api_key');",
      "const d = req.query.page; const e = req.body.password; const f = req.query['page']; url.searchParams.get(name);",
    ],
  ],
  [
    "exposed-api-docs",
    [2],
    [
      "import ui from 'swagger-ui-express';",
      "app.use('/docs', ui.serve, ui.setup(spec));",
      "app.use('/docs', requireAuth, ui.serve); app.use('/a', files.serve); app.use('/a', b);",
      "if (isDevelopment) { app.use('/docs', ui.serve); }",
    ],
  ],
  [
    "open-graphql",
    [1, 2],
    [
      "app.use(graphqlHTTP({ schema, graphiql: true }));",
      "new ApolloServer({ schema, csrfPrevention: false });",
      "new ApolloServer({ schema, introspection, ...options }); new ApolloServer(options); create({ playground: true });",
    ],
  ],
  [
    "open-cors",
    [1],
    [
      "res.setHeader('Access-Control-Allow-Origin', req.headers.origin);",
      "const origin = pick(req); res.setHeader('Access-Control-Allow-Origin', origin);",
    ],
  ],
];

describe("rules about the functions of a server", () => {
  it.each(CASES)("%s reports the lines %j", async (id, reported, code) => {
    expect(await inLines(id, code)).toEqual(reported);
  });
});
