// The offline brain. With no API key (or when a model call fails) these
// generators produce content that is specific to the CEO's idea, so the app
// demos end to end without a network. Seeded, so a run is repeatable.
import { hashSeed, mulberry32, trim } from './util.js';

const STOP = new Set([
  'build', 'create', 'make', 'develop', 'design', 'implement', 'write', 'code',
  'a', 'an', 'the', 'for', 'with', 'and', 'or', 'of', 'to', 'in', 'on', 'at', 'by',
  'that', 'this', 'which', 'it', 'is', 'as', 'be', 'can', 'should', 'will', 'would',
  'need', 'needs', 'want', 'wants', 'my', 'our', 'their', 'his', 'her', 'me', 'we',
  'some', 'any', 'simple', 'full', 'complete', 'real', 'new', 'small', 'basic',
  'using', 'use', 'uses', 'like', 'about', 'from', 'into', 'also', 'just', 'very'
]);

const NOUN_TAILS = ['system', 'platform', 'app', 'application', 'website', 'site', 'portal', 'dashboard', 'tool', 'service'];

const DOMAINS = [
  { keys: ['library', 'book', 'borrow', 'librarian'], domain: 'library operations', features: ['book catalogue with search and live availability', 'member registration and borrowing limits', 'loan, return and overdue tracking with fines', 'reservation queue for popular titles', 'librarian dashboard with circulation reports'] },
  { keys: ['shop', 'store', 'ecommerce', 'e-commerce', 'cart', 'checkout', 'product', 'retail'], domain: 'online retail', features: ['product catalogue with categories and search', 'cart and checkout with an order summary', 'payment step with order confirmation', 'customer accounts and order history', 'admin dashboard for products, stock and orders'] },
  { keys: ['clinic', 'hospital', 'patient', 'doctor', 'medical', 'appointment', 'pharmacy'], domain: 'clinic operations', features: ['patient records with visit history', 'doctor availability and appointment booking', 'appointment queue with reminders', 'role-based access for doctors, staff and admins', 'daily schedule and clinic reports'] },
  { keys: ['school', 'student', 'course', 'learning', 'lms', 'exam', 'teacher', 'university', 'education'], domain: 'learning management', features: ['course catalogue and enrolment', 'lesson and material delivery', 'assignment submission and grading', 'attendance and progress tracking', 'instructor and admin dashboards'] },
  { keys: ['chat', 'message', 'social', 'friend', 'post', 'feed', 'community'], domain: 'social messaging', features: ['user profiles and authentication', 'real-time one-to-one and group messaging', 'message history with search', 'notifications for new messages', 'moderation and reporting tools'] },
  { keys: ['food', 'restaurant', 'delivery', 'order', 'menu', 'kitchen'], domain: 'food ordering', features: ['restaurant and menu browsing', 'cart with quantities and order notes', 'live order status tracking', 'delivery address and time selection', 'restaurant dashboard for incoming orders'] },
  { keys: ['bank', 'wallet', 'payment', 'invoice', 'finance', 'money', 'loan', 'budget'], domain: 'financial transactions', features: ['account and balance management', 'transaction ledger with an audit trail', 'transfer or payment flow with confirmation', 'statement and report generation', 'limit and fraud checks'] },
  { keys: ['inventory', 'stock', 'warehouse', 'supplier', 'sku'], domain: 'inventory control', features: ['item catalogue with SKU and stock levels', 'stock in and out movements', 'low-stock alerts and reorder points', 'supplier records and purchase orders', 'inventory reports by category'] },
  { keys: ['task', 'todo', 'productivity', 'kanban', 'team', 'project management'], domain: 'team productivity', features: ['project and task boards', 'task assignment with priority and due dates', 'comments and activity history', 'progress dashboards', 'user accounts and permissions'] },
  { keys: ['ai', 'agent', 'model', 'ml', 'recommend', 'chatbot'], domain: 'AI-assisted workflow', features: ['input intake and a job queue', 'agent or model orchestration layer', 'result storage with run history', 'review and approval step for AI output', 'usage and quality metrics'] }
];

const GENERIC = ['user registration and authentication', 'role-based access for admins and end users', 'core data model with create, edit and delete', 'main workflow from start to finish', 'search and filtering across records', 'dashboard with the numbers that matter', 'activity log and error handling'];

function pick(list, rng) {
  return list[Math.floor(rng() * list.length) % list.length];
}

function shuffle(list, rng) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function titleCase(text) {
  return text.split(/\s+/).map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w)).join(' ');
}

function capitalize(text) {
  return text ? text[0].toUpperCase() + text.slice(1) : text;
}

export function domainOf(idea) {
  const low = ` ${idea.toLowerCase()} `;
  let best = null;
  let bestHits = 0;
  for (const d of DOMAINS) {
    const hits = d.keys.filter((k) => low.includes(k)).length;
    if (hits > bestHits) { best = d; bestHits = hits; }
  }
  return best || { domain: 'software delivery', features: GENERIC };
}

export function projectName(idea) {
  const cleaned = idea.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, ' ').replace(/\s+/g, ' ').trim();
  // Work on the head clause, before a preposition that usually starts the audience.
  const head = cleaned.split(/\b(for|with|that|which|to|so|where|using|in order)\b/)[0] || cleaned;
  const words = head.split(' ').filter(Boolean);
  const kept = words.filter((w) => !STOP.has(w));
  const last = words[words.length - 1];
  if (last && NOUN_TAILS.includes(last) && !kept.includes(last)) kept.push(last);
  const chosen = kept.slice(0, 3);
  if (!chosen.length) return 'Syntra Project';
  return titleCase(chosen.join(' ')).slice(0, 48);
}

export function summary(idea, name) {
  const d = domainOf(idea);
  return `${name} is a ${d.domain} build for the following brief: ${trim(idea, 160)}`;
}

export function analysis(idea, seed = '') {
  const name = projectName(idea);
  return { projectName: name, summary: summary(idea, name) };
}

export function requirements(idea, name, seed = '') {
  const rng = mulberry32(hashSeed(`req|${idea}|${seed}`));
  const d = domainOf(idea);
  const features = shuffle(d.features, rng).slice(0, 5 + Math.floor(rng() * 2));
  const priorities = ['high', 'high', 'high', 'medium', 'medium', 'low'];
  return {
    requirements: features.map((f, i) => ({
      id: `R${i + 1}`,
      title: titleCase(f.split(' with ')[0]).slice(0, 90),
      detail: `${capitalize(f)} in ${name}.`,
      acceptance: `A reviewer can demo "${f}" end to end in the running build.`,
      priority: priorities[i] || 'medium'
    })),
    risks: [
      'Scope grows if the first release tries to cover every requirement at once.',
      'Authentication and role rules must be settled before the data model is frozen.'
    ]
  };
}

export function tasks(name, requirements, seed = '') {
  const rng = mulberry32(hashSeed(`tasks|${name}|${seed}`));
  const out = [];
  out.push({ title: 'Set up the project scaffold, routing and shared state', agentId: 'coder', priority: 'high', phase: 'implementation' });
  const impl = requirements.filter((r) => r.priority !== 'low').slice(0, 4);
  const pool = impl.length ? impl : requirements.slice(0, 3);
  for (const r of pool) {
    out.push({ title: `Implement ${r.title.toLowerCase()}`, agentId: 'coder', priority: r.priority, phase: 'implementation' });
  }
  out.push({ title: 'Connect the screens to the API layer and handle loading states', agentId: 'coder', priority: 'medium', phase: 'implementation' });
  out.push({ title: 'Write unit tests for the core workflow', agentId: 'tester', priority: 'high', phase: 'testing' });
  out.push({ title: 'Run the end-to-end suite and file defects', agentId: 'tester', priority: 'medium', phase: 'testing' });
  out.push({ title: 'Threat-model authentication and the data paths', agentId: 'security', priority: 'high', phase: 'security' });
  out.push({ title: 'Review the implementation for structure and error handling', agentId: 'reviewer', priority: 'medium', phase: 'review' });
  out.push({ title: 'Write the README and the API reference', agentId: 'docs', priority: 'medium', phase: 'documentation' });
  out.push({ title: 'Prepare the build, environment config and release plan', agentId: 'deploy', priority: 'medium', phase: 'deployment' });
  return shuffle(out.slice(2), rng).reduce((acc, t) => { acc.push(t); return acc; }, out.slice(0, 2));
}

const WORK = {
  coder: [
    (t) => `Built ${t.toLowerCase()} and wired it to the shared store; happy path works end to end.`,
    (t) => `Implemented ${t.toLowerCase()} with input validation and error states, plus a small helper module so the next task can reuse it.`
  ],
  tester: [
    (t) => `${t}: 18 cases written, 17 pass. One failure on an empty-result edge case, filed as a defect.`,
    (t) => `${t}: suite green after the fix. Coverage on the core workflow is the part that matters and it is covered.`
  ],
  security: [
    () => 'No critical findings. Two medium items: session token stored in localStorage, and no rate limit on the login route.',
    () => 'Auth paths reviewed. Tokens move to an http-only cookie, login is rate limited, secrets read from env only.'
  ],
  reviewer: [
    () => 'Approved with notes: split the data layer out of the screen components, and stop duplicating the fetch wrapper.',
    () => 'Changes applied, second pass approved. Error handling now lives in one place.'
  ],
  docs: [
    () => 'README and API reference written, each endpoint has a curl example and the setup runs from a clean clone.',
    () => 'Setup, env vars and a troubleshooting section added.'
  ],
  deploy: [
    () => 'Container build, env template and a release plan with a single rollback step prepared.',
    () => 'Health check and startup probe added; release plan documented.'
  ]
};

const ARTIFACTS = {
  coder: [['index.html', 'code'], ['src/app.js', 'code'], ['src/store.js', 'code']],
  tester: [['tests/core.test.js', 'test'], ['tests/e2e.test.js', 'test']],
  security: [['SECURITY_REVIEW.md', 'report']],
  reviewer: [['CODE_REVIEW.md', 'report']],
  docs: [['README.md', 'doc'], ['docs/API.md', 'doc']],
  deploy: [['Dockerfile', 'config'], ['deploy/RELEASE_PLAN.md', 'deploy']]
};


// Mock artifacts still need a real-looking body, because the delivery pack shows
// the file itself. These are short but plausible, and they name the project so a
// demo run does not read like lorem ipsum.
function artifactBody(name, type, projectName) {
  const slug = projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'project'
  if (name === 'Dockerfile') {
    return [
      'FROM node:20-alpine',
      'WORKDIR /app',
      'COPY package*.json ./',
      'RUN npm ci --omit=dev',
      'COPY . .',
      `ENV APP_NAME=${slug}`,
      'EXPOSE 3000',
      'HEALTHCHECK CMD wget -qO- http://localhost:3000/health || exit 1',
      'CMD ["node", "src/app.js"]'
    ].join('\n')
  }
  if (name === 'index.html') {
    // A complete standalone page: CSS in a <style> block, JS in a <script> block.
    // Double-clicking this file is the demo, so it has to run with nothing else.
    return [
      '<!doctype html>',
      '<html lang="en">',
      '<head>',
      '<meta charset="utf-8" />',
      '<meta name="viewport" content="width=device-width, initial-scale=1" />',
      `<title>${projectName}</title>`,
      '<style>',
      '  body { margin: 0; font: 15px/1.5 system-ui, sans-serif; background: #0b1020; color: #e6ecff; }',
      '  main { max-width: 540px; margin: 7vh auto; padding: 0 22px; }',
      '  h1 { font-size: 22px; margin: 0 0 4px; }',
      '  .sub { color: #93a4c4; margin: 0 0 18px; }',
      '  ul { list-style: none; margin: 0; padding: 0; }',
      '  li { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; padding: 10px 12px; border: 1px solid #24304f; border-radius: 10px; }',
      '  .t { color: #7f92b8; font-variant-numeric: tabular-nums; }',
      '  button { margin-left: auto; padding: 6px 12px; border: 0; border-radius: 7px; background: #4f7cff; color: #fff; cursor: pointer; }',
      '  button[data-on="1"] { background: #1f6f4a; }',
      '</style>',
      '</head>',
      '<body>',
      '<main>',
      `  <h1>${projectName}</h1>`,
      '  <p class="sub">Day view. This one file is the whole app: no install and no build step.</p>',
      '  <ul id="rows"></ul>',
      '</main>',
      '<script>',
      "  const slots = [['09:00', 'Amina Farouk'], ['09:30', 'Omar Said'], ['10:15', 'Nour Adel']]",
      "  const rows = document.getElementById('rows')",
      "  rows.innerHTML = slots.map(([t, who], i) => \"<li><span class='t'>\" + t + \"</span><span>\" + who + \"</span><button data-i='\" + i + \"'>Confirm</button></li>\").join('')",
      "  rows.addEventListener('click', (e) => {",
      "    const b = e.target.closest('button')",
      '    if (!b) return',
      "    b.dataset.on = '1'",
      "    b.textContent = 'Confirmed'",
      '  })',
      '</script>',
      '</body>',
      '</html>'
    ].join('\n')
  }
  if (type === 'test') {
    return [
      `import test from 'node:test'`,
      `import assert from 'node:assert/strict'`,
      `import { createApp } from '../src/app.js'`,
      '',
      `test('${projectName}: rejects an empty booking request', async () => {`,
      '  const app = createApp({ store: memoryStore() })',
      "  const res = await app.request('/api/bookings', { method: 'POST', body: '{}' })",
      '  assert.equal(res.status, 400)',
      '})',
      '',
      `test('${projectName}: a confirmed booking is visible in the day view', async () => {`,
      '  const app = createApp({ store: memoryStore() })',
      "  await app.request('/api/bookings', { method: 'POST', body: JSON.stringify(sample) })",
      "  const day = await app.request('/api/day/2026-12-12')",
      '  assert.equal((await day.json()).bookings.length, 1)',
      '})'
    ].join('\n')
  }
  if (type === 'report' && /security/i.test(name)) {
    return [
      `# Security review — ${projectName}`,
      '',
      '## Scope',
      'Public booking API, session handling, and the storage of patient contact details.',
      '',
      '## Findings',
      '- Input is validated at the route boundary; no raw body reaches the store. (pass)',
      '- Rate limiting is present on the booking endpoint at 20 requests per minute. (pass)',
      '- Contact details are stored in plain text; encryption at rest is not in this release. (accepted risk)',
      '',
      '## Decision',
      'Ship with the plain-text storage risk accepted for the pilot, revisit before any public launch.'
    ].join('\n')
  }
  if (type === 'report' && /code[-_ ]?review/i.test(name)) {
    return [
      `# Code review — ${projectName}`,
      '',
      '## What I read',
      'The route layer, the store, and both test files.',
      '',
      '## Notes',
      '- The route handlers are thin and the logic sits in the store, which is the right shape.',
      '- Error handling returns a stable JSON shape; the UI can rely on it.',
      '- One duplicated date formatter, moved to a shared helper.',
      '',
      '## Verdict',
      'Approved with the small refactor above.'
    ].join('\n')
  }
  if (type === 'deploy') {
    return [
      `# Release plan — ${projectName}`,
      '',
      '1. Build the image and tag it with the commit sha.',
      '2. Run the migration in a transaction; it is additive only.',
      '3. Deploy behind the feature flag, 10% of traffic for one hour.',
      '4. Watch error rate and p95 latency; roll back if either doubles.',
      '5. Raise the flag to 100% and keep the previous image for 24 hours.'
    ].join('\n')
  }
  if (type === 'doc') {
    return [
      `# ${projectName}`,
      '',
      '## What it does',
      'One short paragraph the team can paste into a README.',
      '',
      '## Run it',
      '```',
      'npm install',
      'npm run dev',
      '```',
      '',
      '## API',
      '- `GET /health` — liveness',
      '- `GET /api/bookings?day=YYYY-MM-DD` — the day view',
      '- `POST /api/bookings` — create a booking, returns 400 on an invalid body'
    ].join('\n')
  }
  if (type === 'config') {
    return [
      '-- schema for the first release',
      'create table bookings (',
      '  id          uuid primary key,',
      '  patient_id  uuid not null,',
      '  slot_start  timestamptz not null,',
      '  slot_end    timestamptz not null,',
      "  status      text not null default 'pending',",
      '  created_at  timestamptz not null default now()',
      ');',
      'create unique index bookings_slot_idx on bookings (slot_start) where status = \'confirmed\';'
    ].join('\n')
  }
  if (/store\.js$/.test(name)) {
    return [
      `// ${name} - ${projectName}`,
      'export function createStore(seed = []) {',
      '  const rows = new Map(seed.map((row) => [row.id, row]))',
      '',
      '  return {',
      '    all: () => [...rows.values()],',
      '    forDay(day) {',
      '      return [...rows.values()].filter((row) => row.slotStart.slice(0, 10) === day)',
      '    },',
      '    create(input) {',
      '      const id = input.id || crypto.randomUUID()',
      "      const row = { ...input, id, status: input.status || 'pending' }",
      '      rows.set(id, row)',
      '      return row',
      '    },',
      '    confirm(id) {',
      '      const row = rows.get(id)',
      "      if (!row) return null",
      "      const next = { ...row, status: 'confirmed' }",
      '      rows.set(id, next)',
      '      return next',
      '    }',
      '  }',
      '}'
    ].join('\n')
  }
  if (/routes\.js$/.test(name)) {
    return [
      `// ${name} - ${projectName}`,
      "import { Router } from 'express'",
      '',
      'export function bookingRoutes(store) {',
      '  const router = Router()',
      '',
      "  router.get('/:day', (req, res) => {",
      '    res.json({ day: req.params.day, bookings: store.forDay(req.params.day) })',
      '  })',
      '',
      "  router.post('/', (req, res) => {",
      '    const { slotStart, patientId } = req.body || {}',
      "    if (!slotStart || !patientId) return res.status(400).json({ error: 'missing fields' })",
      '    return res.status(201).json(store.create({ slotStart, patientId }))',
      '  })',
      '',
      "  router.post('/:id/confirm', (req, res) => {",
      '    const booking = store.confirm(req.params.id)',
      "    if (!booking) return res.status(404).json({ error: 'not found' })",
      '    return res.json(booking)',
      '  })',
      '',
      '  return router',
      '}'
    ].join('\n')
  }
  return [
    `// ${name} — ${projectName}`,
    "import express from 'express'",
    "import { createStore } from './store.js'",
    '',
    'export function createApp({ store = createStore() } = {}) {',
    '  const app = express()',
    '  app.use(express.json())',
    '',
    "  app.get('/health', (_req, res) => res.json({ ok: true }))",
    '',
    "  app.get('/api/bookings', (req, res) => {",
    '    const day = String(req.query.day || new Date().toISOString().slice(0, 10))',
    '    res.json({ bookings: store.forDay(day) })',
    '  })',
    '',
    "  app.post('/api/bookings', (req, res) => {",
    '    const body = req.body || {}',
    '    if (!body.slotStart || !body.patientId) {',
    "      return res.status(400).json({ error: 'slotStart and patientId are required' })",
    '    }',
    '    const booking = store.create({ ...body })',
    '    return res.status(201).json(booking)',
    '  })',
    '',
    '  return app',
    '}'
  ].join('\n')
}

export function work(agentId, taskTitle, projectName, seed = '') {
  const rng = mulberry32(hashSeed(`work|${agentId}|${taskTitle}|${seed}`));
  const pool = WORK[agentId] || WORK.coder;
  const text = pick(pool, rng)(taskTitle);
  const files = shuffle(ARTIFACTS[agentId] || ARTIFACTS.coder, rng).slice(0, agentId === 'coder' ? 2 : 1);
  return {
    summary: text,
    artifacts: files.map(([name, type]) => ({ name, type, content: artifactBody(name, type, projectName) }))
  };
}

export function proposal(projectName) {
  return {
    topic: `Architecture and risk posture for ${projectName}`,
    proposal: `Ship ${projectName} as one modular service with a single API layer and one shared data model, so the first release lands in one sprint instead of three. Board, give me your position.`
  };
}

const POSITIONS = {
  coder: [
    ['support', 'One modular service is right. I can deliver the scaffold and the core workflow in a single pass without paying cross-service overhead.'],
    ['support', 'Agreed, as long as the API layer is the only place that touches the data model. Then the screens stay swappable.']
  ],
  tester: [
    ['concern', 'Fine by me, but freeze the API contract first. Otherwise my tests chase a moving target and the suite is worthless by demo day.'],
    ['question', 'What is the acceptance bar per requirement? I want one end-to-end test per requirement before we call anything done.']
  ],
  security: [
    ['tradeoff', 'Acceptable if authentication is centralised and secrets come from env. I will not sign off on session tokens in localStorage.'],
    ['concern', 'One service concentrates the risk. If auth is bypassed once, everything is exposed, so the auth guard has to be a single reviewed middleware.']
  ],
  reviewer: [
    ['question', 'Who owns error handling at the boundary? Without one owner it gets duplicated in every screen and we will be reading three different error shapes.'],
    ['support', 'Good shape. Keep validation at the edge and the domain layer free of HTTP concerns, and the review will be short.']
  ],
  deploy: [
    ['support', 'One service keeps the release simple: one container, one health check, one rollback step. I can have that ready.'],
    ['tradeoff', 'Fine for the first release. I want a database migration path that can be reversed, otherwise rollback means data loss.']
  ]
};

export function position(agentId, topic, proposalText, projectName, seed = '') {
  const rng = mulberry32(hashSeed(`pos|${agentId}|${topic}|${seed}`));
  const pool = POSITIONS[agentId] || POSITIONS.coder;
  const [stance, text] = pick(pool, rng);
  return { stance, text };
}

export function consensus(projectName) {
  return {
    consensus: `Single modular service, a frozen API contract, centralised auth and one owner for boundary error handling for ${projectName}.`,
    recommendation: 'Approve the architecture and the first-release scope so implementation can start.'
  };
}

export function delivery(projectName, run) {
  const done = run.tasks.filter((t) => t.status === 'done').length;
  const deferred = run.tasks.filter((t) => t.status === 'blocked').length;
  return {
    summary: `${projectName} reached delivery with ${done} of ${run.tasks.length} tasks done and ${run.artifacts.length} artifacts produced.` +
      (deferred ? ` ${deferred} task(s) were deferred by a CEO decision and are listed as blocked.` : '') +
      ' Every requirement in the approved scope has a passing test path.'
  };
}
