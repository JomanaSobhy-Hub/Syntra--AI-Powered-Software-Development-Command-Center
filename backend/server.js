// SYNTRA - Autonomous Software Command Center (backend).
// Express + Server-Sent Events. Every stream message carries the full run
// snapshot, so the client only ever replaces its state.
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import { config } from './src/config.js';
import { Store } from './src/store.js';
import { Hub } from './src/hub.js';
import { LlmClient } from './src/provider.js';
import { Orchestrator } from './src/orchestrator.js';
import { buildPack } from './src/exportPack.js';
import { createPublicDemo } from './src/publicDemo.js';

const store = new Store(config);
const hub = new Hub();
const llm = new LlmClient(config);
const orchestrator = new Orchestrator({ store, hub, llm, config });

const recovered = orchestrator.recover();
const demo = config.publicDemo ? createPublicDemo(store, hub, { secure: config.publicDemoHttps }) : null;

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '64kb' }));
if (demo) app.use('/api', demo.protect);
else app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true); // curl, same-origin, server-to-server
      const allowed = new Set([config.corsOrigin, 'http://localhost:5173', 'http://127.0.0.1:5173']);
      return callback(null, allowed.has(origin) || allowed.has('*'));
    },
    methods: ['GET', 'POST', 'OPTIONS']
  })
);

// ---------------------------------------------------------------- API contract

app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    demo: !!demo,
    mode: config.mode,
    provider: config.mode === 'live' ? config.provider : 'offline',
    model: config.mode === 'live' ? config.model : 'offline-planner',
    ...(!demo && { runs: store.all().length, streamClients: store.all().reduce((sum, rec) => sum + hub.clients(rec.run.id), 0) })
  });
});

app.post('/api/projects', (req, res) => {
  const idea = typeof req.body?.idea === 'string' ? req.body.idea.trim() : '';
  if (idea.length < 8) {
    return res.status(400).json({ error: 'body must be {"idea": "..."} with at least 8 characters' });
  }
  if (demo && !demo.allowStart(req, res)) return;
  const run = orchestrator.start(idea.slice(0, 2000));
  if (demo) demo.claim(req, run.id);
  return res.json({ projectId: run.id, run });
});

// ---------------------------------------------------------------- accounts
// A tiny account list so the UI can show who has signed up. It is a JSON file on
// disk, not a database, and it deliberately holds no passwords: only the name,
// the email and the two timestamps.
const ACCOUNTS_FILE = path.join(config.dataDir, 'accounts.json');

function readAccounts() {
  try {
    const parsed = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    return [];
  }
}

function writeAccounts(list) {
  try {
    fs.mkdirSync(path.dirname(ACCOUNTS_FILE), { recursive: true });
    fs.writeFileSync(ACCOUNTS_FILE, JSON.stringify(list, null, 2));
  } catch (err) {
    console.error('[server] could not write accounts:', err.message);
  }
}

app.get('/api/accounts', (req, res) => {
  if (demo) return res.json({ accounts: [], demo: true });
  const accounts = readAccounts().sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  res.json({ accounts });
});

app.post('/api/accounts', (req, res) => {
  if (demo) return res.status(403).json({ error: 'Guest demo does not create accounts.' });
  const name = String(req.body?.name || '').trim().slice(0, 60);
  const email = String(req.body?.email || '').trim().toLowerCase().slice(0, 120);
  if (!name || !email) {
    return res.status(400).json({ error: 'name and email are required' });
  }
  const now = new Date().toISOString();
  const list = readAccounts();
  const existing = list.find((a) => a.email === email);
  if (existing) {
    existing.name = name;
    existing.lastSeenAt = now;
    writeAccounts(list);
    return res.json({ account: existing, created: false });
  }
  const account = { id: `acc_${Math.random().toString(36).slice(2, 12)}`, name, email, createdAt: now, lastSeenAt: now };
  list.push(account);
  writeAccounts(list);
  return res.status(201).json({ account, created: true });
});

// Recent runs, newest first. The UI uses this to reopen the last project after a
// refresh instead of showing an empty page.
app.get('/api/projects', (req, res) => {
  const projects = store
    .all()
    .filter((rec) => !demo || demo.owns(req, rec.run.id))
    .map((rec) => ({
      id: rec.run.id,
      projectName: rec.run.projectName,
      status: rec.run.status,
      createdAt: rec.run.createdAt,
      progress: rec.run.progress,
      artifacts: rec.run.artifacts.length
    }))
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
    .slice(0, 20);
  res.json({ projects });
});

// Apply guest isolation to every project route, including streams and downloads.
app.use('/api/projects/:id', (req, res, next) => {
  if (demo && !demo.owns(req, req.params.id)) return res.status(404).json({ error: 'project not found' });
  return next();
});

app.get('/api/projects/:id', (req, res) => {
  const rec = store.get(req.params.id);
  if (!rec) return res.status(404).json({ error: 'project not found' });
  return res.json({ run: rec.run });
});

app.get('/api/projects/:id/stream', (req, res) => {
  const rec = store.get(req.params.id);
  if (!rec) return res.status(404).json({ error: 'project not found' });

  if (demo && hub.clients(rec.run.id) >= 3) return res.status(429).json({ error: 'Too many open streams for this demo run.' });
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': demo ? 'no-store, no-transform' : 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
    ...(!demo && { 'Access-Control-Allow-Origin': req.headers.origin || '*' })
  });
  res.write('retry: 3000\n\n');
  hub.add(rec.run.id, res);
  hub.send(res, 'run', rec.run);
  if (rec.run.status === 'delivered' || rec.run.status === 'failed') {
    hub.send(res, 'done', rec.run);
  }
  res.on('close', () => hub.remove(rec.run.id, res));
  return undefined;
});

// The whole delivery pack as one zip: every artifact of the run plus a README.md.
// Built here with node:zlib only, so no extra package has to be installed.
app.get('/api/projects/:id/download', (req, res) => {
  const rec = store.get(req.params.id);
  if (!rec) return res.status(404).json({ error: 'project not found' });
  let pack;
  try {
    pack = buildPack(rec.run);
  } catch (err) {
    console.error('[server] pack failed:', err.message);
    return res.status(500).json({ error: 'the delivery pack could not be built' });
  }
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="${pack.filename}"`);
  res.setHeader('Content-Length', pack.buffer.length);
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
  return res.end(pack.buffer);
});

app.post('/api/projects/:id/approvals/:approvalId', (req, res) => {
  const decision = req.body?.decision;
  if (decision !== 'approve' && decision !== 'reject') {
    return res.status(400).json({ error: 'body must be {"decision": "approve" | "reject", "note"?: "..."}' });
  }
  const note = typeof req.body?.note === 'string' ? req.body.note : '';
  const result = orchestrator.decide(req.params.id, req.params.approvalId, decision, note);
  if (!result.ok) return res.status(result.code || 400).json({ error: result.error });
  return res.json({ run: result.run });
});

app.post('/api/projects/:id/reset', (req, res) => {
  if (demo && !store.get(req.params.id)) return res.status(404).json({ error: 'project not found' });
  if (demo && !demo.allowStart(req, res, { reset: true })) return;
  const result = orchestrator.reset(req.params.id);
  if (!result.ok) return res.status(result.code || 400).json({ error: result.error });
  return res.json({ run: result.run });
});

// A quick human-readable landing page so the API can be checked in a browser.
// Where the production frontend lives, when `npm run build` has produced it.
const distDir = path.join(config.rootDir, '..', 'frontend', 'dist');
const hasDist = fs.existsSync(path.join(distDir, 'index.html'));

// API landing page: only when this server has no built frontend to serve.
if (!hasDist) app.get('/', (req, res) => {
  res.type('text/plain').send(
    [
      'SYNTRA - Autonomous Software Command Center (backend)',
      `mode: ${config.mode}   provider: ${config.mode === 'live' ? config.provider : 'offline'}   model: ${config.mode === 'live' ? config.model : 'offline-planner'}`,
      '',
      'GET  /api/health',
      'POST /api/projects                    {"idea":"..."}',
      'GET  /api/projects/:id',
      'GET  /api/projects/:id/stream         (SSE)',
      'GET  /api/projects/:id/download       (zip: every artifact + README.md)',
      'POST /api/projects/:id/approvals/:approvalId   {"decision":"approve"|"reject","note":"..."}',
      'POST /api/projects/:id/reset'
    ].join('\n')
  );
});

// ---------------------------------------------------- built frontend (one service)
// When `npm run build` has produced frontend/dist, this same server serves it, so a
// single process answers both the UI and /api. Any non-API GET falls back to
// index.html because the app uses a hash router.
if (hasDist) {
  app.use(express.static(distDir, { index: false, maxAge: '1h' }));
  app.get(/^(?!\/api(\/|$)).*/, (req, res) => res.sendFile(path.join(distDir, 'index.html')));
}

app.use((req, res) => res.status(404).json({ error: 'not found' }));
app.use((err, req, res, next) => {
  console.error('[server] unhandled:', err.message);
  if (res.headersSent) return next(err);
  return res.status(500).json({ error: 'internal error' });
});

const server = app.listen(config.port, () => {
  console.log('');
  console.log('  SYNTRA backend');
  console.log(`  listening   http://localhost:${config.port}`);
  console.log(`  mode        ${config.mode}${config.mode === 'mock' ? ' (no NEXUS_API_KEY: content generated locally)' : ` (${config.provider} / ${config.model})`}`);
  if (config.mode === 'live') console.log(`  endpoint    ${config.baseUrl}/chat/completions`);
  console.log(`  storage     ${demo ? 'temporary guest run memory' : `${config.dataDir}/runs.json`}`);
  console.log(`  frontend    ${hasDist ? 'serving frontend/dist on the same port' : 'not built (API only)'}`);
  console.log(`  recovered   ${recovered.loaded} run(s) from disk${recovered.interrupted ? `, ${recovered.interrupted} marked failed after restart` : ''}`);
  console.log('');
});

function shutdown(signal) {
  console.log(`\n[server] ${signal} received, saving runs and closing.`);
  try {
    store.flush();
  } catch (err) {
    console.warn(`[server] flush failed: ${err.message}`);
  }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 2000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
