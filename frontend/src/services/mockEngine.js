/**
 * Mock engine: the local implementation behind nexusApi.
 *
 * It produces exactly the run object documented in runSchema.js, advances it on a
 * timer, and pushes a full snapshot to every subscriber on each change, the same way
 * the live SSE stream does. Nothing here is random at render time: the plan for a run
 * is built once from a hash of the brief, so a demo is repeatable.
 *
 * Internal (never sent to the UI): { run, plan, cursor, clock, endAt }.
 */
import { createEmptyRun, phaseObject, BOARDROOM_STATUS } from './runSchema.js'
import { hashString, int, mulberry32, pick } from './random.js'

const TICK_MS = 420
const STORAGE_PREFIX = 'syntra.mock.run.'
const MAX_LOGS = 300
const instances = new Map()

const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s)
const nowIso = () => new Date().toISOString()
let logSeq = 0
const nextLogId = () => `log-${Date.now().toString(36)}${(logSeq++).toString(36)}`

/* ------------------------------- analysis -------------------------------- */

const DOMAINS = [
  { key: 'health', label: 'healthcare', words: ['clinic', 'hospital', 'doctor', 'patient', 'appointment', 'medical', 'pharmacy', 'عيادة', 'مستشفى', 'دكتور', 'طبيب', 'مريض', 'صيدلية'] },
  { key: 'commerce', label: 'commerce', words: ['shop', 'store', 'cart', 'checkout', 'product', 'order', 'marketplace', 'متجر', 'سلة', 'شراء', 'طلب', 'منتج'] },
  { key: 'education', label: 'education', words: ['course', 'student', 'learning', 'exam', 'school', 'university', 'lms', 'lesson', 'كورس', 'طالب', 'تعليم', 'امتحان', 'جامعة', 'درس'] },
  { key: 'fintech', label: 'fintech', words: ['payment', 'wallet', 'invoice', 'bank', 'loan', 'budget', 'finance', 'دفع', 'محفظة', 'بنك', 'فاتورة', 'ميزانية'] },
  { key: 'logistics', label: 'logistics', words: ['delivery', 'fleet', 'shipment', 'driver', 'tracking', 'courier', 'توصيل', 'شحنة', 'سائق', 'تتبع', 'مندوب'] },
  { key: 'social', label: 'social', words: ['chat', 'social', 'post', 'follow', 'feed', 'community', 'message', 'شات', 'مجتمع', 'منشور', 'رسائل'] },
  { key: 'ai', label: 'AI', words: ['ai', 'agent', 'model', 'llm', 'automation', 'assistant', 'ذكاء', 'وكيل', 'نموذج', 'أتمتة', 'مساعد'] },
  { key: 'property', label: 'real estate', words: ['property', 'rent', 'listing', 'apartment', 'real estate', 'عقار', 'إيجار', 'شقة', 'عقارات'] },
  { key: 'food', label: 'food', words: ['restaurant', 'menu', 'food', 'kitchen', 'cafe', 'مطعم', 'طعام', 'أكل', 'كافيه'] },
  { key: 'booking', label: 'booking', words: ['booking', 'reservation', 'schedule', 'ticket', 'event', 'حجز', 'موعد', 'تذكرة', 'فعالية'] },
]

const FEATURES = [
  { key: 'auth', label: 'Authentication and role-based access', module: 'auth', core: true, words: ['login', 'account', 'user', 'auth', 'sign', 'role', 'admin', 'profile', 'تسجيل', 'حساب', 'مستخدم', 'دخول'], acceptance: ['Email and password sign-up with verification', 'Three roles: admin, staff and end user', 'Password reset through an expiring link'] },
  { key: 'catalog', label: 'Searchable catalog with filters', module: 'catalog', core: true, words: ['search', 'filter', 'catalog', 'browse', 'listing', 'product', 'menu', 'بحث', 'فلتر', 'تصفح', 'منتج', 'قائمة'], acceptance: ['Full-text search with paging', 'Filter by category, price and availability', 'Empty, loading and error states designed'] },
  { key: 'booking', label: 'Booking flow with availability checks', module: 'booking', words: ['book', 'appointment', 'reservation', 'slot', 'schedule', 'حجز', 'موعد', 'جدول', 'توقيت'], acceptance: ['Slot picker driven by live availability', 'Double booking blocked on the server', 'Confirmation and reminder messages'] },
  { key: 'payments', label: 'Payments and invoicing', module: 'payments', words: ['payment', 'pay', 'invoice', 'checkout', 'wallet', 'price', 'دفع', 'فاتورة', 'سعر', 'محفظة'], acceptance: ['Card payment through a hosted checkout', 'Idempotent order creation', 'Refund path covered by tests'] },
  { key: 'dashboard', label: 'Operations dashboard', module: 'dashboard', core: true, words: ['dashboard', 'report', 'analytics', 'chart', 'metric', 'kpi', 'لوحة', 'تقارير', 'احصائيات', 'مؤشر'], acceptance: ['KPI cards with 7 and 30 day windows', 'Sortable table with CSV export', 'Data scoped by role'] },
  { key: 'notifications', label: 'Notifications and alerts', module: 'notifications', core: true, words: ['notify', 'notification', 'alert', 'email', 'sms', 'push', 'تنبيه', 'اشعار', 'بريد'], acceptance: ['Email templates with retry and backoff', 'In-app inbox with read state', 'Per-user notification preferences'] },
  { key: 'chat', label: 'Real-time messaging', module: 'messaging', words: ['chat', 'message', 'conversation', 'شات', 'رسائل', 'محادثة'], acceptance: ['Channel with reconnect handling', 'Message history paging', 'Delivery and read receipts'] },
  { key: 'admin', label: 'Admin console', module: 'admin', core: true, words: ['admin', 'manage', 'moderate', 'إدارة', 'مشرف'], acceptance: ['Create, edit and archive core records', 'Audit entry written on every mutation', 'Bulk actions behind a confirmation'] },
  { key: 'uploads', label: 'File uploads and media', module: 'uploads', words: ['upload', 'image', 'file', 'photo', 'media', 'رفع', 'صورة', 'ملف'], acceptance: ['Uploads limited by type and size', 'Images resized on ingest', 'Virus scan hook wired in'] },
  { key: 'reports', label: 'Reporting and exports', module: 'reports', words: ['export', 'csv', 'report', 'تقارير', 'تصدير'], acceptance: ['CSV and PDF export', 'Scheduled email digest', 'Row level access control'] },
  { key: 'tracking', label: 'Live tracking map', module: 'tracking', words: ['track', 'map', 'location', 'gps', 'تتبع', 'خريطة', 'موقع'], acceptance: ['Map with live markers', 'ETA calculation with fallback', 'Polling that tolerates offline clients'] },
  { key: 'reviews', label: 'Reviews and ratings', module: 'reviews', words: ['review', 'rating', 'feedback', 'تقييم', 'مراجعة'], acceptance: ['One review per completed item', 'Moderation queue for flagged reviews', 'Aggregate score cached and invalidated'] },
  { key: 'ai', label: 'Recommendation engine', module: 'intelligence', words: ['ai', 'recommend', 'predict', 'agent', 'ذكاء', 'توصية', 'تنبؤ'], acceptance: ['Signal table for user events', 'Ranking endpoint inside the latency budget', 'Offline evaluation harness'] },
  { key: 'multi', label: 'Multi-tenant workspaces', module: 'tenancy', words: ['tenant', 'workspace', 'organization', 'team', 'فريق', 'مؤسسة'], acceptance: ['Tenant isolation enforced in every query', 'Invite flow with roles', 'Per-tenant rate limits'] },
]

const STRIP_LEAD = /^(please|build|create|make|design|develop|implement|i want|i need|we want|we need|a|an|the|app|application|platform|system|website|site|project|for|me|my|our|اعمل|اعملي|عايز|عايزه|عايزة|مشروع|تطبيق|موقع|منصة|نظام)\b[\s,:-]*/i

function deriveName(text, domain) {
  const first = (String(text).split(/[.!?\n]/)[0] || '').replace(/\s+/g, ' ').trim()
  let out = first
  for (let i = 0; i < 10; i++) {
    const next = out.replace(STRIP_LEAD, '').trim()
    if (next === out) break
    out = next
  }
  if (!out || out.length < 3) out = `${domain.label} platform`
  const STOP_TAIL = /\s+(by|for|with|and|or|where|that|which|while|to|of|in|on|the|a|an)$/i
  let words = out.split(' ').slice(0, 7).join(' ')
  for (let i = 0; i < 4; i++) words = words.replace(STOP_TAIL, '')
  return cap(words).slice(0, 56)
}

function analyze(idea) {
  const text = String(idea || '').trim()
  const lower = text.toLowerCase()
  const rnd = mulberry32(hashString(lower) || 7)
  const domain = DOMAINS.find((d) => d.words.some((w) => lower.includes(w))) || { key: 'platform', label: 'digital product', words: [] }
  const matched = FEATURES.filter((f) => f.words.some((w) => lower.includes(w)))
  const core = FEATURES.filter((f) => f.core && !matched.includes(f))
  const features = [...matched, ...core].slice(0, 5)
  while (features.length < 4) {
    const spare = FEATURES.find((f) => !features.includes(f))
    if (!spare) break
    features.push(spare)
  }
  const constraints = [
    'p95 latency under 300 ms on read endpoints',
    'Accessibility to WCAG 2.1 AA on primary flows',
    'One command local setup with seeded demo data',
    pick(rnd, ['Audit trail retained for 12 months', 'Data encrypted at rest and in transit', 'Nightly backups with 7 day retention']),
  ]
  const stack = {
    frontend: 'React 18 with Vite',
    backend: pick(rnd, ['Node.js with Express', 'Node.js with Fastify']),
    db: pick(rnd, ['PostgreSQL', 'PostgreSQL with a Redis cache']),
    auth: 'JWT access tokens with rotating refresh tokens',
    deploy: 'Docker image behind a CI pipeline',
  }
  return {
    name: deriveName(text, domain),
    domain,
    features,
    constraints,
    stack,
    wordCount: text.split(/\s+/).filter(Boolean).length,
  }
}

/* --------------------------------- plan ---------------------------------- */

function buildPlan(an, runId) {
  const { features, constraints, stack, domain } = an
  const rnd = mulberry32(hashString(runId))
  const steps = []
  let t = 0
  let taskSeq = 0

  // Delays are written in seconds; the plan stores absolute times in milliseconds.
  const push = (d, step) => {
    t += d * 1000
    steps.push({ at: t, ...step })
  }
  const phase = (d, key) => push(d, { type: 'phase', phase: key })
  const log = (d, agentId, level, message, when) => push(d, { type: 'log', agentId, level, message, when })
  const agent = (d, agentId, status, currentTask = null, points = 0) =>
    push(d, { type: 'agent', agentId, status, currentTask, points })
  const addTask = (d, task, when) => push(d, { type: 'task.create', task, when })
  const task = (d, id, patch, when) => push(d, { type: 'task.update', id, patch, when })
  const board = (d, agentId, stance, text) => push(d, { type: 'boardroom.message', agentId, stance, text })
  const approval = (d, ap, when) => push(d, { type: 'approval.request', approval: ap, when })
  const artifact = (d, name, type, when) =>
    push(d, { type: 'artifact', artifact: { id: `art-${steps.length}`, name, type, status: 'ready' }, when })
  const nextTaskId = () => `T-${String(++taskSeq).padStart(2, '0')}`

  const nf = features.length
  const featureList = features.map((f) => f.label.toLowerCase())

  /* ---------------------------- intake ---------------------------- */
  push(0.4, { type: 'phase', phase: 'intake' })
  log(0.6, 'pm', 'info', `Brief received. ${an.wordCount} words parsed, run ${runId} opened.`)
  agent(0.4, 'pm', 'working', 'Intake and intent extraction', 2)
  log(1.4, 'pm', 'info', `Domain classified as ${domain.label}. ${nf} capability areas detected.`)
  log(1.6, 'pm', 'success', `Intent parsed: ${featureList.slice(0, 3).join(', ')}${nf > 3 ? ' and ' + (nf - 3) + ' more' : ''}.`)
  artifact(1.2, 'intake-brief.md', 'doc')
  log(1.4, 'pm', 'info', `Stack baseline for review: ${stack.frontend}, ${stack.backend}, ${stack.db}.`)
  agent(0.8, 'pm', 'working', 'Drafting the requirement set', 3)

  /* -------------------------- requirements ------------------------ */
  phase(1.2, 'requirements')
  features.forEach((f, i) => {
    const id = nextTaskId()
    addTask(0.9, { id, title: `Specify: ${f.label}`, agentId: 'pm', status: 'in_progress', priority: i === 0 ? 'high' : 'medium', phase: 'requirements' })
    log(1.1, 'pm', 'info', `REQ-${String(i + 1).padStart(2, '0')} drafted. Acceptance: ${f.acceptance[0].toLowerCase()}.`)
    task(0.8, id, { status: 'done' })
    agent(0.2, 'pm', 'working', `Specifying ${f.module}`, 3)
  })
  log(1.4, 'tester', 'info', 'Test approach written per requirement, one risk note on each external dependency.')
  log(1.2, 'pm', 'success', `Requirement set locked at ${nf} items with ${constraints.length} constraints.`)
  artifact(0.8, 'requirements-spec.md', 'doc')

  /* -------------------------- architecture ------------------------ */
  phase(1.4, 'architecture')
  log(0.8, 'pm', 'info', 'Architecture review convened. Seven agents in the room.')
  agent(0.4, 'pm', 'working', 'Chairing the architecture review', 3)
  push(1.0, { type: 'boardroom.start', topic: 'Service boundaries and the data layer' })
  board(1.6, 'pm', 'framing', `On the table: does release 1 ship as one deployable, or split the ${nf} capability areas into separate services? And one relational store, or one store per service?`)
  board(1.7, 'coder', 'proposal', `One deployable. ${nf} capability areas inside a single ${stack.backend} app, each behind its own module interface. Splitting now buys isolation we do not need at this traffic and costs a week of plumbing.`)
  board(1.8, 'security', 'objection', 'Isolation limits blast radius. One process means one compromised module reaches everything. I can accept a single deployable only with enforced module contracts, no cross-module table access, and a dependency audit in CI.')
  board(1.8, 'deploy', 'concern', 'Seven services is seven pipelines, seven health checks and a version matrix I maintain alone. One image, one pipeline, one rollback command. I back the single deployable.')
  board(1.7, 'tester', 'support', 'Integration tests stay cheap against one process. With separate services I need contract tests and a broker before the first release.')
  board(1.8, 'reviewer', 'condition', 'Acceptable if the boundaries are enforced by tooling, not good intentions: lint rules that fail on deep imports, one schema owner per module, and a public interface per module.')
  board(1.6, 'docs', 'support', 'One runbook, one place to look when it breaks at 3am. That matters more than theoretical scale for a first release.')
  board(1.7, 'pm', 'closing', `Consensus is forming: single deployable, enforced module boundaries, one ${stack.db} instance with a schema per module. Security's conditions are the price of agreement.`)
  push(1.2, {
    type: 'boardroom.consensus',
    consensus: `Modular monolith: one deployable, enforced module boundaries, a single ${stack.db} instance.`,
    recommendation: 'Ship release 1 as one deployable with lint-enforced module contracts and one schema owner per module. Revisit service extraction when sustained traffic passes 200 requests per second. Security conditions are accepted and tracked as tasks.',
  })
  log(0.6, 'pm', 'success', 'Consensus reached in six rounds. Recommendation written.')
  log(1.0, 'reviewer', 'info', 'Module contract rules added to the definition of done for every task.')
  artifact(1.0, 'architecture.md', 'doc')
  agent(0.4, 'pm', 'waiting', 'Waiting for CEO sign-off')
  approval(1.2, {
    id: 'ap_architecture',
    title: 'Architecture decision',
    detail: `Recommendation: modular monolith, one deployable, one ${stack.db} instance with a schema per module. Security and Deployment both attached conditions, and both are tracked as tasks either way. Approving freezes the interfaces. Rejecting re-plans around separated services.`,
    risk: 'medium',
    status: 'pending',
    decidedAt: null,
    note: null,
  })

  log(0.9, 'pm', 'success', 'Architecture approved. Interfaces frozen for the run.', { id: 'ap_architecture', decision: 'approve' })
  log(0.9, 'pm', 'warn', 'CEO overrode the consensus. Re-planning around separated services.', { id: 'ap_architecture', decision: 'reject' })
  log(1.3, 'pm', 'info', 'Alternative accepted: three services (identity, core, notifications) behind a shared gateway. Extraction work added to the plan.', { id: 'ap_architecture', decision: 'reject' })
  artifact(1.0, 'architecture-alternative.md', 'doc', { id: 'ap_architecture', decision: 'reject' })
  addTask(0.8, { id: nextTaskId(), title: 'Split service boundaries and add the gateway', agentId: 'coder', status: 'todo', priority: 'high', phase: 'implementation' }, { id: 'ap_architecture', decision: 'reject' })

  /* --------------------------- planning --------------------------- */
  phase(1.4, 'planning')
  log(0.8, 'pm', 'info', 'Decomposing the architecture into agent tasks.')
  agent(0.3, 'pm', 'working', 'Decomposing the architecture into tasks', 2)
  const implIds = []
  const testIds = []
  features.forEach((f, i) => {
    const implId = nextTaskId()
    implIds.push({ id: implId, f })
    addTask(0.55, { id: implId, title: `Implement ${f.label.toLowerCase()}`, agentId: 'coder', status: 'todo', priority: i < 2 ? 'high' : 'medium', phase: 'implementation' })
    const testId = nextTaskId()
    testIds.push({ id: testId, f })
    addTask(0.45, { id: testId, title: `Test ${f.label.toLowerCase()}`, agentId: 'tester', status: 'todo', priority: 'medium', phase: 'testing' })
  })
  const reviewIds = features.slice(0, 3).map((f) => {
    const id = nextTaskId()
    addTask(0.4, { id, title: `Review the ${f.module} module`, agentId: 'reviewer', status: 'todo', priority: 'medium', phase: 'review' })
    return id
  })
  const secTaskId = nextTaskId()
  addTask(0.4, { id: secTaskId, title: 'Threat model and dependency audit', agentId: 'security', status: 'todo', priority: 'high', phase: 'security' })
  const docsTaskId = nextTaskId()
  addTask(0.4, { id: docsTaskId, title: 'Write the API reference and runbook', agentId: 'docs', status: 'todo', priority: 'low', phase: 'documentation' })
  const deployTaskId = nextTaskId()
  addTask(0.4, { id: deployTaskId, title: 'Containerise and deploy to staging', agentId: 'deploy', status: 'todo', priority: 'high', phase: 'deployment' })
  artifact(0.8, 'task-graph.json', 'config')
  log(1.1, 'pm', 'success', `Task graph created: ${taskSeq} tasks across seven agents, one owner each.`)
  log(1.0, 'pm', 'info', `Constraints carried into every task: ${constraints.slice(0, 2).join('; ').toLowerCase()}.`)

  /* ------------------------ implementation ------------------------ */
  phase(1.2, 'implementation')
  log(0.7, 'pm', 'info', 'Implementation started. Coder has the first three tasks.')
  agent(0.3, 'pm', 'working', 'Coordinating implementation', 2)
  features.forEach((f, i) => {
    const impl = implIds[i]
    task(0.5, impl.id, { status: 'in_progress' })
    agent(0.2, 'coder', 'working', impl.id, 1)
    log(1.2, 'coder', 'info', `Scaffolding src/modules/${f.module}/ with routes, service and schema.`)
    log(1.4, 'coder', 'info', `${f.acceptance[0]} implemented and wired to the API client.`)
    if (i === 1) log(0.9, 'coder', 'info', 'Shared request validator extracted after the second module repeated it.')
    log(1.2, 'coder', 'success', `Committed ${int(rnd, 3, 7)} files. Module boundary check passed for ${f.module}.`)
    task(0.4, impl.id, { status: 'done' })
    agent(0.2, 'coder', 'idle', null, 12)
    const test = testIds[i]
    task(0.4, test.id, { status: 'in_progress' })
    agent(0.2, 'tester', 'working', test.id, 1)
    log(1.1, 'tester', 'success', `${int(rnd, 8, 18)} tests added for ${f.module}, all green.`)
    task(0.3, test.id, { status: 'done' })
    agent(0.2, 'tester', 'idle', null, 7)
  })
  log(0.8, 'reviewer', 'info', 'Reviewing the first modules while the coder finishes the rest.')

  /* ---------------------------- testing --------------------------- */
  phase(1.2, 'testing')
  agent(0.3, 'tester', 'working', 'Full suite in CI', 2)
  log(0.8, 'tester', 'info', 'Full suite running in CI against the seeded database.')
  log(1.6, 'tester', 'success', `${int(rnd, 180, 240)} tests passed. Coverage ${int(rnd, 78, 92)} percent on the core modules.`)
  log(1.4, 'tester', 'warn', 'One integration test failed on cold start. Fixed with a readiness probe, not a retry loop.')
  log(1.2, 'tester', 'success', 'Suite stable across three consecutive runs. No flaky tests left.')
  artifact(0.8, 'test-report.md', 'report')
  agent(0.4, 'tester', 'idle', null, 10)

  /* ---------------------------- security -------------------------- */
  phase(1.2, 'security')
  agent(0.3, 'security', 'working', secTaskId, 2)
  log(0.8, 'security', 'info', 'Threat model reviewed against OWASP ASVS level 2.')
  task(0.5, secTaskId, { status: 'in_progress' })
  log(1.4, 'security', 'info', 'Migration plan drafted: module schemas, session table rebuild, reversible in one step.')
  log(1.6, 'security', 'error', 'CRITICAL: refresh tokens are stored in localStorage and a stale token stays replayable for 24 hours.')
  log(1.4, 'security', 'warn', 'Two medium findings: no rate limit on the login route, verbose error payloads leaking stack traces.')
  artifact(1.0, 'security-report.md', 'report')
  agent(0.4, 'security', 'waiting', 'Waiting for the CEO decision', 6)
  approval(1.0, {
    id: 'ap_migration',
    title: 'Schema migration and token hardening',
    detail: 'The migration adds a schema per module and rebuilds the session table, reversible in one step. Aegis found a critical issue on the way: refresh tokens sit in localStorage and a stale token stays replayable for 24 hours. Approving runs the migration with the token patch included, about two hours of run time and one extra review pass. Rejecting runs the migration alone and ships the token flow with a written risk acceptance.',
    risk: 'high',
    status: 'pending',
    decidedAt: null,
    note: null,
  })

  log(0.8, 'security', 'success', 'Patch merged: httpOnly cookies, rotation on every use, 15 minute lifetime.', { id: 'ap_migration', decision: 'approve' })
  log(1.1, 'tester', 'info', 'Rotation regression suite added, refresh path re-tested on both clients.', { id: 'ap_migration', decision: 'approve' })
  artifact(0.8, 'security-patch.diff', 'diff', { id: 'ap_migration', decision: 'approve' })
  log(0.9, 'security', 'warn', 'CEO accepted the risk. Compensating controls: 15 minute token lifetime and anomaly alerts on replay.', { id: 'ap_migration', decision: 'reject' })
  artifact(1.1, 'risk-acceptance.md', 'doc', { id: 'ap_migration', decision: 'reject' })
  task(0.6, secTaskId, { status: 'review' })
  agent(0.4, 'security', 'done', null, 8)

  /* ----------------------------- review --------------------------- */
  phase(1.2, 'review')
  agent(0.3, 'reviewer', 'working', reviewIds[0], 2)
  log(0.8, 'reviewer', 'info', `Reviewing ${int(rnd, 28, 44)} changed files across the run.`)
  task(0.9, reviewIds[0], { status: 'in_progress' })
  log(1.5, 'reviewer', 'warn', 'Naming drift in the booking module. Extracted a shared validator instead of duplicating it.')
  task(0.7, reviewIds[0], { status: 'done' })
  if (reviewIds[1]) {
    task(0.4, reviewIds[1], { status: 'in_progress' })
    agent(0.2, 'reviewer', 'working', reviewIds[1], 2)
    log(1.3, 'reviewer', 'info', 'Error handling in the payment module returns the right status codes now.')
    task(0.6, reviewIds[1], { status: 'done' })
  }
  if (reviewIds[2]) {
    task(0.4, reviewIds[2], { status: 'in_progress' })
    log(1.1, 'reviewer', 'info', 'Dashboard queries reviewed, two N+1 queries removed.')
    task(0.5, reviewIds[2], { status: 'done' })
  }
  task(0.4, secTaskId, { status: 'done' })
  log(1.2, 'reviewer', 'success', `Code review complete. ${int(rnd, 9, 16)} comments, all but one resolved, the last one has a ticket.`)
  artifact(0.8, 'code-review.md', 'report')
  agent(0.4, 'reviewer', 'done', null, 9)

  /* -------------------------- documentation ----------------------- */
  phase(1.2, 'documentation')
  agent(0.3, 'docs', 'working', docsTaskId, 2)
  task(0.5, docsTaskId, { status: 'in_progress' })
  log(1.2, 'docs', 'info', 'API reference generated from the route table, one example per endpoint.')
  log(1.3, 'docs', 'success', 'README, runbook and the rollback procedure written.')
  task(0.5, docsTaskId, { status: 'done' })
  artifact(0.7, 'README.md', 'doc')
  artifact(0.4, 'api-reference.md', 'doc')
  agent(0.3, 'docs', 'done', null, 7)

  /* --------------------------- deployment ------------------------- */
  phase(1.2, 'deployment')
  agent(0.3, 'deploy', 'working', deployTaskId, 2)
  task(0.5, deployTaskId, { status: 'in_progress' })
  log(1.3, 'deploy', 'info', `Multi-stage build finished. Image ${int(rnd, 78, 96)} MB.`)
  log(1.4, 'deploy', 'success', 'Staging deploy healthy, smoke tests green on all primary routes.')
  log(1.2, 'deploy', 'info', 'Production manifest prepared: two replicas, readiness probe, one command rollback.')
  task(0.4, deployTaskId, { status: 'done' })
  artifact(0.6, 'docker-compose.yml', 'config')
  artifact(0.4, 'deploy-plan.md', 'doc')
  agent(0.3, 'deploy', 'waiting', 'Waiting for the release decision', 6)
  log(0.6, 'pm', 'info', 'Release candidate 1.0.0 is ready. The run is waiting on the CEO.')
  agent(0.2, 'pm', 'waiting', 'Waiting for the release decision')
  approval(1.0, {
    id: 'ap_release',
    title: 'Production release 1.0.0',
    detail: 'Staging is green, the image is built and rollback is a single command. Approving delivers the run and closes it. Rejecting halts the run without a delivery: the release is not re-submitted in this run.',
    risk: 'high',
    status: 'pending',
    decidedAt: null,
    note: null,
  })

  /* --------------------------- release ---------------------------- */
  const approved = { id: 'ap_release', decision: 'approve' }
  phase(1.0, 'delivery')
  log(0.6, 'pm', 'success', 'Release approved. Handing over the delivery pack.', approved)
  log(1.0, 'deploy', 'success', 'Release 1.0.0 live behind the feature flag. Health checks green.', approved)
  artifact(1.0, 'release-notes.md', 'doc', approved)
  log(1.2, 'pm', 'info', `Run closed. ${taskSeq} tasks, seven agents, no open blockers.`, approved)
  push(1.2, { type: 'delivery', when: approved })

  log(0.9, 'pm', 'error', 'Release rejected by the CEO. The run halts without a delivery.', { id: 'ap_release', decision: 'reject' })
  push(1.0, { type: 'fail', reason: 'Production release rejected by the CEO. No delivery in this run.', when: { id: 'ap_release', decision: 'reject' } })

  return steps
}

/* -------------------------------- engine --------------------------------- */

const save = (engine) => {
  try {
    localStorage.setItem(STORAGE_PREFIX + engine.st.run.id, JSON.stringify(engine.st))
  } catch (err) {
    /* storage full or blocked: the run still works in memory */
  }
}

const hydrate = (id) => {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + id)
    if (!raw) return null
    const st = JSON.parse(raw)
    if (!st || !st.run) return null
    const engine = { st, timer: null, subs: new Set() }
    instances.set(id, engine)
    startTimer(engine)
    return engine
  } catch (err) {
    return null
  }
}

const emit = (engine, type) => {
  if (!engine.subs.size) return
  const payload = { type, run: engine.st.run }
  engine.subs.forEach((fn) => {
    try {
      fn(payload)
    } catch (err) {
      /* a broken subscriber must not stop the run */
    }
  })
}

function startTimer(engine) {
  if (engine.timer) return
  if (engine.st.run.status === 'delivered' || engine.st.run.status === 'failed') return
  engine.timer = setInterval(() => tick(engine), TICK_MS)
}

function stopTimer(engine) {
  if (engine.timer) {
    clearInterval(engine.timer)
    engine.timer = null
  }
}

const gateAllows = (run, step) => {
  if (!step.when) return true
  const ap = run.approvals.find((a) => a.id === step.when.id)
  if (!ap) return false
  return step.when.decision === 'approve' ? ap.status === 'approved' : ap.status === 'rejected'
}

function pushLog(run, step) {
  run.logs.push({
    id: nextLogId(),
    ts: nowIso(),
    agentId: step.agentId,
    level: step.level || 'info',
    message: step.message,
  })
  if (run.logs.length > MAX_LOGS) run.logs.splice(0, run.logs.length - MAX_LOGS)
}

function applyStep(engine, step) {
  const run = engine.st.run
  if (!gateAllows(run, step)) return null

  switch (step.type) {
    case 'phase':
      run.phase = phaseObject(step.phase)
      return 'phase'
    case 'log':
      pushLog(run, step)
      return 'log'
    case 'agent': {
      const a = run.agents.find((x) => x.id === step.agentId)
      if (a) {
        a.status = step.status
        a.currentTask = step.currentTask || null
        if (step.points) a.contribution = (a.contribution || 0) + step.points
      }
      return 'agent'
    }
    case 'task.create':
      if (!run.tasks.some((x) => x.id === step.task.id)) run.tasks.push({ ...step.task })
      return 'task'
    case 'task.update': {
      const task = run.tasks.find((x) => x.id === step.id)
      if (task) Object.assign(task, step.patch)
      return 'task'
    }
    case 'boardroom.start':
      run.boardroom = {
        topic: step.topic,
        status: BOARDROOM_STATUS.DEBATING,
        messages: [],
        consensus: null,
        recommendation: null,
      }
      return 'boardroom'
    case 'boardroom.message':
      run.boardroom.messages.push({
        id: `msg-${run.boardroom.messages.length + 1}`,
        agentId: step.agentId,
        stance: step.stance,
        text: step.text,
      })
      return 'boardroom'
    case 'boardroom.consensus':
      run.boardroom.status = BOARDROOM_STATUS.CONSENSUS
      run.boardroom.consensus = step.consensus
      run.boardroom.recommendation = step.recommendation
      return 'boardroom'
    case 'approval.request': {
      if (!run.approvals.some((a) => a.id === step.approval.id)) {
        run.approvals.push({ ...step.approval })
      }
      run.status = 'awaiting_approval'
      return 'approval'
    }
    case 'artifact':
      if (!run.artifacts.some((a) => a.name === step.artifact.name)) run.artifacts.push({ ...step.artifact })
      return 'run'
    case 'delivery':
      run.status = 'delivered'
      run.progress = 100
      run.phase = phaseObject('delivery')
      run.agents.forEach((a) => {
        a.status = 'done'
        a.currentTask = null
      })
      return 'delivery'
    case 'fail':
      run.status = 'failed'
      pushLog(run, { agentId: 'pm', level: 'error', message: step.reason })
      return 'done'
    default:
      return null
  }
}

const RANK = { run: 0, log: 1, task: 2, agent: 3, boardroom: 4, phase: 5, approval: 6, delivery: 7, done: 7 }

function tick(engine) {
  const st = engine.st
  const run = st.run

  if (run.status === 'delivered' || run.status === 'failed') {
    stopTimer(engine)
    return
  }
  if (run.status === 'awaiting_approval') {
    run.metrics.elapsedSec = Math.round(st.clock / 1000)
    return
  }

  st.clock += TICK_MS
  let eventType = null

  while (st.cursor < st.plan.length && st.plan[st.cursor].at <= st.clock) {
    const step = st.plan[st.cursor]
    st.cursor += 1
    const applied = applyStep(engine, step)
    if (applied && (eventType === null || RANK[applied] >= RANK[eventType])) eventType = applied
    if (run.status === 'awaiting_approval') break
  }

  run.metrics.elapsedSec = Math.round(st.clock / 1000)
  run.metrics.tasksTotal = run.tasks.length
  run.metrics.tasksDone = run.tasks.filter((x) => x.status === 'done').length
  run.metrics.agentsActive = run.agents.filter((a) => a.status === 'working').length
  if (run.status !== 'delivered') {
    const pct = st.endAt > 0 ? Math.round((st.clock / st.endAt) * 100) : 0
    run.progress = Math.max(run.progress, Math.min(99, pct))
  }

  save(engine)
  if (eventType) emit(engine, eventType)
  if (run.status === 'delivered' || run.status === 'failed') {
    stopTimer(engine)
    emit(engine, 'done')
  }
}

function createEngine(idea) {
  const an = analyze(idea)
  const id = `NX-${Math.random().toString(36).slice(2, 6).toUpperCase()}${String(Date.now()).slice(-2)}`
  const run = createEmptyRun({ id, idea: String(idea || '').trim(), projectName: an.name })
  const plan = buildPlan(an, id)
  const st = { run, plan, cursor: 0, clock: 0, endAt: plan.length ? plan[plan.length - 1].at : 0 }
  const engine = { st, timer: null, subs: new Set() }
  instances.set(id, engine)
  save(engine)
  startTimer(engine)
  return engine
}

const ensure = (id) => instances.get(id) || hydrate(id)

/* ---------------------------------- api ---------------------------------- */

export const mockApi = {
  // The simulator keeps runs in memory only, so there is nothing to list on boot.
  async listProjects() {
    return { projects: [] }
  },

  async health() {
    // Mirrors the live server's shape: provider and model are identifiers, not vendor names.
    return { ok: true, mode: 'mock', provider: 'offline', model: 'offline-planner' }
  },

  async createProject(idea) {
    const engine = createEngine(idea)
    return { projectId: engine.st.run.id, run: engine.st.run }
  },

  async getProject(id) {
    const engine = ensure(id)
    return { run: engine ? engine.st.run : null }
  },

  streamProject(id, handlers = {}) {
    const engine = ensure(id)
    if (!engine) {
      if (handlers.onError) handlers.onError(new Error(`Unknown run ${id}`))
      return () => {}
    }
    const fn = (payload) => {
      if (handlers.onEvent) handlers.onEvent(payload)
      if (payload.type === 'done' && handlers.onDone) handlers.onDone(payload.run)
    }
    engine.subs.add(fn)
    startTimer(engine)
    // Replay the current snapshot immediately, the way a stream would on connect.
    setTimeout(() => fn({ type: 'run', run: engine.st.run }), 0)
    return () => engine.subs.delete(fn)
  },

  async decideApproval(id, approvalId, payload = {}) {
    const engine = ensure(id)
    if (!engine) return { run: null }
    const run = engine.st.run
    const ap = run.approvals.find((a) => a.id === approvalId)
    if (!ap || ap.status !== 'pending') return { run }

    const approved = payload.decision === 'approve'
    ap.status = approved ? 'approved' : 'rejected'
    ap.decidedAt = nowIso()
    if (payload.note) ap.note = payload.note
    run.status = 'running'
    run.logs.push({
      id: nextLogId(),
      ts: nowIso(),
      agentId: 'pm',
      level: approved ? 'success' : 'warn',
      message: `${approvalId} ${approved ? 'approved' : 'rejected'} by the CEO.`,
    })
    if (run.logs.length > MAX_LOGS) run.logs.splice(0, run.logs.length - MAX_LOGS)
    save(engine)
    startTimer(engine)
    emit(engine, 'approval')
    return { run }
  },

  async resetProject(id) {
    const engine = ensure(id)
    const idea = engine ? engine.st.run.idea : ''
    if (engine) {
      stopTimer(engine)
      engine.subs.forEach((fn) => fn({ type: 'run', run: null }))
      instances.delete(id)
      try {
        localStorage.removeItem(STORAGE_PREFIX + id)
      } catch (err) {
        /* ignore */
      }
    }
    const next = createEngine(idea)
    return { projectId: next.st.run.id, run: next.st.run }
  },
}
