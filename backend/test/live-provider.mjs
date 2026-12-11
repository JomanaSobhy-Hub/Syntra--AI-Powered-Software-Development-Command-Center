// Proves the live (LLM) path without a real API key.
//
// Phase A: a stubbed OpenAI-compatible endpoint stands in for the model. The
// real server runs with NEXUS_API_KEY/NEXUS_BASE_URL/NEXUS_MODEL pointed at it,
// so every agent call goes through src/provider.js over HTTP. The stub records
// the exact request shape and answers with JSON the run state has to hold,
// including one deliberately invalid reply to exercise the JSON repair retry.
//
// Phase B: the stub fails every call with a 500. The run must still reach
// delivery on the offline fallback and log one warning.
//
// Nothing here is a real model run, and this file does not claim one.
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const STUB_PORT = 4310;
const APP_PORT = 4311;
const BASE = `http://127.0.0.1:${APP_PORT}`;

let pass = 0;
let fail = 0;
const ok = (m) => { console.log(`  PASS  ${m}`); pass += 1; };
const bad = (m, extra) => { console.log(`  FAIL  ${m}${extra ? `  [${extra}]` : ''}`); fail += 1; };
const check = (cond, m, extra) => (cond ? ok(m) : bad(m, extra));

const json = (obj) => JSON.stringify(obj);

const REQUIREMENTS = [
  { id: 'R1', title: 'Stub requirement one', detail: 'Stub detail one', acceptance: 'Stub acceptance one', priority: 'high' },
  { id: 'R2', title: 'Stub requirement two', detail: 'Stub detail two', acceptance: 'Stub acceptance two', priority: 'high' },
  { id: 'R3', title: 'Stub requirement three', detail: 'Stub detail three', acceptance: 'Stub acceptance three', priority: 'medium' },
  { id: 'R4', title: 'Stub requirement four', detail: 'Stub detail four', acceptance: 'Stub acceptance four', priority: 'low' }
];

const TASKS = [
  { title: 'Stub impl one', agentId: 'coder', priority: 'high', phase: 'implementation' },
  { title: 'Stub impl two', agentId: 'coder', priority: 'medium', phase: 'implementation' },
  { title: 'Stub impl three', agentId: 'coder', priority: 'medium', phase: 'implementation' },
  { title: 'Stub tests', agentId: 'tester', priority: 'high', phase: 'testing' },
  { title: 'Stub security pass', agentId: 'security', priority: 'high', phase: 'security' },
  { title: 'Stub review', agentId: 'reviewer', priority: 'medium', phase: 'review' },
  { title: 'Stub docs', agentId: 'docs', priority: 'medium', phase: 'documentation' },
  { title: 'Stub release plan', agentId: 'deploy', priority: 'medium', phase: 'deployment' }
];

function stubReply(messages) {
  const system = messages.find((m) => m.role === 'system')?.content || '';
  const user = messages.filter((m) => m.role === 'user').map((m) => m.content).join('\n');
  const retry = user.includes('previous reply was rejected');
  // One deliberately broken reply, so the repair retry is really exercised.
  if (user.includes('PLANT_BAD_JSON') && !retry) return 'Sure! Here is the JSON you asked for.';
  if (user.includes('"projectName"')) return json({ projectName: 'Stub Verified Project', summary: 'A project served entirely by the stub provider.' });
  if (user.includes('"requirements"')) return json({ requirements: REQUIREMENTS, risks: ['Stub risk: the API contract moves.'] });
  if (user.includes('"tasks"')) return json({ tasks: TASKS });
  if (user.includes('"topic"')) return json({ topic: 'Stub architecture decision', proposal: 'Stub proposal: one modular service.' });
  if (user.includes('"stance"')) return json({ stance: 'support', text: `Stub position from ${system.includes('Tester') ? 'the tester' : 'this role'}.` });
  if (user.includes('"consensus"')) return json({ consensus: 'Stub consensus reached.', recommendation: 'Stub recommendation: approve the stub architecture.' });
  if (user.includes('"artifacts"')) return json({ summary: 'Stub work summary.', artifacts: [{ name: 'src/stub.js', type: 'code' }] });
  if (user.includes('"summary"')) return json({ summary: 'Stub delivery summary: everything the stub was asked for is ready.' });
  return json({ ok: true });
}

const calls = [];
let failEverything = false;

function startStub() {
  const server = http.createServer((req, res) => {
    if (req.method !== 'POST' || !req.url.startsWith('/v1/chat/completions')) {
      res.writeHead(404).end('not found');
      return;
    }
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      let body = {};
      try { body = JSON.parse(raw); } catch { /* recorded as invalid below */ }
      calls.push({
        url: req.url,
        model: body.model,
        auth: req.headers.authorization,
        contentType: req.headers['content-type'],
        responseFormat: body.response_format?.type,
        roles: (body.messages || []).map((m) => m.role),
        maxTokens: body.max_tokens,
        temperature: body.temperature,
        user: (body.messages || []).filter((m) => m.role === 'user').map((m) => m.content).join('\n')
      });
      if (failEverything) {
        res.writeHead(500, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: { message: 'stub provider is down' } }));
        return;
      }
      const content = stubReply(body.messages || []);
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({
        id: `chatcmpl-stub-${calls.length}`,
        object: 'chat.completion',
        model: body.model,
        choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30 }
      }));
    });
  });
  return new Promise((resolve) => server.listen(STUB_PORT, '127.0.0.1', () => resolve(server)));
}

function startApp(extraEnv) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'syntra-live-'));
  const child = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: {
      ...process.env,
      PORT: String(APP_PORT),
      NEXUS_API_KEY: 'test-key',
      NEXUS_BASE_URL: `http://127.0.0.1:${STUB_PORT}/v1`,
      NEXUS_MODEL: 'stub-model',
      NEXUS_DATA_DIR: dataDir,
      NEXUS_MOCK_DELAY_MS: '0',
      ...extraEnv
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let log = '';
  child.stdout.on('data', (d) => { log += d.toString(); });
  child.stderr.on('data', (d) => { log += d.toString(); });
  return { child, dataDir, getLog: () => log };
}

async function waitForHealth(tries = 100) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(`${BASE}/api/health`);
      if (res.ok) return res.json();
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('app did not become healthy');
}

async function watchStream(projectId, seen, signal) {
  const res = await fetch(`${BASE}/api/projects/${projectId}/stream`, { signal });
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let cut;
      while ((cut = buffer.indexOf('\n\n')) !== -1) {
        const block = buffer.slice(0, cut);
        buffer = buffer.slice(cut + 2);
        for (const line of block.split('\n')) {
          if (line.startsWith('data: ')) {
            try { seen.push(JSON.parse(line.slice(6)).type); } catch { /* ignore */ }
          }
        }
      }
    }
  } catch { /* aborted when the test ends */ }
}

async function drive(projectId, mode = 'approve') {
  for (let i = 0; i < 400; i++) {
    const res = await fetch(`${BASE}/api/projects/${projectId}`);
    const { run } = await res.json();
    const pending = run.approvals.find((a) => a.status === 'pending');
    if (pending) {
      const decision = pending.id === 'ap_architecture' && mode === 'reject' ? 'reject' : 'approve';
      await fetch(`${BASE}/api/projects/${projectId}/approvals/${pending.id}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ decision, note: 'stub test' })
      });
    }
    if (run.status === 'delivered' || run.status === 'failed') return run;
    await new Promise((r) => setTimeout(r, 120));
  }
  throw new Error('run did not settle');
}

const stop = (child) => new Promise((resolve) => {
  child.once('exit', resolve);
  child.kill('SIGTERM');
  setTimeout(() => { try { child.kill('SIGKILL'); } catch { /* gone */ } resolve(); }, 3000);
});

async function main() {
  const stub = await startStub();
  const app = startApp();

  try {
    console.log('==============================================================');
    console.log('PHASE A  live mode against a stubbed OpenAI-compatible endpoint');
    console.log('==============================================================');
    const health = await waitForHealth();
    console.log(`health: ${JSON.stringify(health)}`);
    check(health.mode === 'live', 'health reports mode=live when NEXUS_API_KEY is set');
    check(health.provider === 'local', 'provider resolved from NEXUS_BASE_URL (local)');

    const idea = 'PLANT_BAD_JSON: a clinic appointment system for a small hospital';
    const created = await (await fetch(`${BASE}/api/projects`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ idea })
    })).json();
    const id = created.projectId;

    const seen = [];
    const controller = new AbortController();
    const streamTask = watchStream(id, seen, controller.signal);
    const run = await drive(id);
    controller.abort();
    await streamTask.catch(() => {});

    console.log(`run: status=${run.status} projectName="${run.projectName}" tasks=${run.metrics.tasksDone}/${run.metrics.tasksTotal} artifacts=${run.artifacts.length}`);
    console.log(`boardroom: ${run.boardroom.status} / ${run.boardroom.messages.length} positions / consensus="${run.boardroom.consensus}"`);
    console.log(`stream event types seen: ${[...new Set(seen)].sort().join(', ')}`);
    console.log(`stub received ${calls.length} model calls`);

    check(run.status === 'delivered', 'live-path run reached delivered');
    check(run.projectName === 'Stub Verified Project', 'run state holds the model-provided project name', run.projectName);
    check(run.boardroom.consensus === 'Stub consensus reached.', 'boardroom consensus came from the model');
    check(run.boardroom.messages.length === 5, 'boardroom recorded one position per specialist');
    check(run.artifacts.some((a) => a.name === 'src/stub.js'), 'model-provided artifact name reached the run');
    check(run.metrics.tasksTotal >= 8, 'task list came from the model plan');
    check(seen.includes('done'), 'stream delivered a done event');
    check(seen.includes('boardroom') && seen.includes('approval'), 'stream carried boardroom and approval events');

    check(calls.length >= 15, `provider called repeatedly (${calls.length} calls)`);
    check(calls.every((c) => c.model === 'stub-model'), 'every request used NEXUS_MODEL');
    check(calls.every((c) => c.auth === 'Bearer test-key'), 'every request sent the bearer key');
    check(calls.every((c) => c.contentType === 'application/json'), 'every request sent a JSON content type');
    check(calls.every((c) => c.responseFormat === 'json_object'), 'every request asked for a JSON object');
    check(calls.every((c) => c.roles[0] === 'system'), 'every request opened with a role system prompt');
    const retries = calls.filter((c) => c.user.includes('previous reply was rejected'));
    check(retries.length >= 1, `invalid JSON triggered a repair retry (${retries.length} retry call(s))`);
    const roles = new Set(calls.map((c) => c.roles.length));
    check([...roles].every((n) => n === 2), 'each call sent exactly system + user messages');

    // A rejection must change the path in live mode too.
    const rejectedRun = await drive(
      (await (await fetch(`${BASE}/api/projects`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ idea: 'a warehouse inventory control system' })
      })).json()).projectId,
      'reject'
    );
    const blocked = rejectedRun.tasks.filter((t) => t.status === 'blocked');
    check(rejectedRun.status === 'delivered', 'rejected path still delivers in live mode');
    check(rejectedRun.approvals.find((a) => a.id === 'ap_architecture')?.status === 'rejected', 'rejection recorded');
    check(blocked.length === 1, `rejection deferred one task (${blocked.length})`);
  } finally {
    await stop(app.child);
  }

  // Phase B: the provider is down.
  try {
    console.log('');
    console.log('==============================================================');
    console.log('PHASE B  provider failing: the run must survive on the fallback');
    console.log('==============================================================');
    failEverything = true;
    const before = calls.length;
    const app2 = startApp({ NEXUS_DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'syntra-down-')) });
    try {
      const health = await waitForHealth();
      check(health.mode === 'live', 'server still reports live mode');
      const created = await (await fetch(`${BASE}/api/projects`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ idea: 'a university course registration system' })
      })).json();
      const run = await drive(created.projectId);
      const warn = run.logs.find((l) => l.level === 'warn' && /Model call failed/i.test(l.message));
      console.log(`run: status=${run.status} projectName="${run.projectName}" warnLog="${warn ? warn.message.slice(0, 90) : 'none'}"`);
      console.log(`provider attempts while down: ${calls.length - before}`);
      check(run.status === 'delivered', 'run still reaches delivered when every model call fails');
      check(Boolean(warn), 'a single warning explains the fallback');
      check(run.logs.filter((l) => /Model call failed/i.test(l.message)).length === 1, 'the fallback warning is logged once, not per call');
      check(run.projectName.length > 0, 'offline planner produced a project name');
    } finally {
      await stop(app2.child);
    }
  } finally {
    stub.close();
  }

  console.log('');
  console.log(`PASS=${pass} FAIL=${fail}`);
  process.exit(fail === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(`test crashed: ${err.stack || err.message}`);
  process.exit(1);
});
