// End-to-end check of the merged project over the real HTTP + SSE API.
//
// Starts the backend itself (mock mode: no API key), posts a brief, consumes the
// SSE stream the same way the browser does, answers all three CEO gates, and
// asserts the contract the frontend renders: the unified phase list, the unified
// agent names, the fixed gate ids, and a delivered run at the end.
//
//   node verify/api-e2e.mjs
import { spawn } from 'node:child_process'

const PORT = process.env.PORT || 4100
const BASE = `http://127.0.0.1:${PORT}`
const PHASES = [
  { key: 'intake', label: 'Intake' },
  { key: 'requirements', label: 'Requirements' },
  { key: 'architecture', label: 'Architecture' },
  { key: 'planning', label: 'Task Planning' },
  { key: 'implementation', label: 'Implementation' },
  { key: 'testing', label: 'Testing' },
  { key: 'security', label: 'Security Review' },
  { key: 'review', label: 'Code Review' },
  { key: 'documentation', label: 'Documentation' },
  { key: 'deployment', label: 'Deployment Prep' },
  { key: 'delivery', label: 'Delivery' },
]
const INDEX = Object.fromEntries(PHASES.map((p, i) => [p.key, i]))
const NAMES = { pm: 'Atlas', coder: 'Forge', tester: 'Probe', security: 'Aegis', reviewer: 'Lint', docs: 'Scribe', deploy: 'Vector' }
const IDEA =
  'A university library system where students search the catalogue, reserve a book, borrow it with a due date and pay overdue fines, and librarians manage stock and reports.'

const failures = []
const ok = (label, condition, detail = '') => {
  if (!condition) failures.push(`${label}${detail ? ` - ${detail}` : ''}`)
  console.log(`${condition ? 'PASS' : 'FAIL'}  ${label}${condition || !detail ? '' : `  (${detail})`}`)
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const server = spawn(process.execPath, ['server.js'], {
  cwd: new URL('../backend/', import.meta.url).pathname,
  env: { ...process.env, PORT: String(PORT), NEXUS_MOCK_DELAY_MS: '40', NEXUS_DATA_DIR: '/tmp/syntra-api-e2e-data' },
  stdio: ['ignore', 'pipe', 'pipe'],
})
let serverLog = ''
server.stdout.on('data', (d) => (serverLog += d))
server.stderr.on('data', (d) => (serverLog += d))

const cleanup = () => {
  try {
    server.kill('SIGKILL')
  } catch {
    /* ignore */
  }
}

try {
  let health = null
  for (let i = 0; i < 60 && !health; i++) {
    try {
      const res = await fetch(`${BASE}/api/health`)
      if (res.ok) health = await res.json()
    } catch {
      await sleep(200)
    }
  }
  if (!health) throw new Error(`backend did not start:\n${serverLog}`)
  ok('GET /api/health answers', health.ok === true)
  ok('health reports mock mode with no key', health.mode === 'mock' && health.provider === 'offline', JSON.stringify(health))
  ok('health exposes a model identifier', typeof health.model === 'string' && health.model.length > 0)

  const created = await (await fetch(`${BASE}/api/projects`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idea: IDEA }) })).json()
  ok('POST /api/projects returns { projectId, run }', Boolean(created.projectId && created.run && created.run.id === created.projectId))
  const id = created.projectId

  // CORS preflight, because the frontend's GETs send a JSON content-type.
  const preflight = await fetch(`${BASE}/api/projects/${id}`, { method: 'OPTIONS', headers: { Origin: 'http://localhost:5173', 'Access-Control-Request-Method': 'GET' } })
  ok('CORS preflight is allowed for the Vite origin', preflight.status < 400 && preflight.headers.get('access-control-allow-origin') === 'http://localhost:5173', `status ${preflight.status}`)

  const decided = []
  const answered = new Set()
  let lastIndex = -1
  let phaseOrderOk = true
  let labelsOk = true
  let namesOk = true
  let events = 0
  const eventTypes = new Set()

  const res = await fetch(`${BASE}/api/projects/${id}/stream`)
  ok('GET /api/projects/:id/stream is text/event-stream', (res.headers.get('content-type') || '').includes('text/event-stream'))
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let done = false

  const inspect = (run, type) => {
    events += 1
    eventTypes.add(type)
    if (!run || !run.phase) return
    if (INDEX[run.phase.key] === undefined) {
      phaseOrderOk = false
      console.log(`      unknown phase key ${run.phase.key}`)
      return
    }
    if (run.phase.index !== INDEX[run.phase.key]) {
      phaseOrderOk = false
      console.log(`      phase index mismatch: ${run.phase.key} index ${run.phase.index}, expected ${INDEX[run.phase.key]}`)
    }
    if (run.phase.label !== PHASES[INDEX[run.phase.key]].label) {
      labelsOk = false
      console.log(`      label mismatch: ${run.phase.key} "${run.phase.label}"`)
    }
    if (run.phase.total !== PHASES.length) {
      phaseOrderOk = false
      console.log(`      phase total ${run.phase.total}`)
    }
    if (run.phase.index < lastIndex) {
      phaseOrderOk = false
      console.log(`      phase went backwards: ${lastIndex} -> ${run.phase.index}`)
    }
    lastIndex = Math.max(lastIndex, run.phase.index)
    for (const agent of run.agents || []) {
      if (NAMES[agent.id] !== agent.name) {
        namesOk = false
        console.log(`      agent name ${agent.id}=${agent.name}, expected ${NAMES[agent.id]}`)
      }
    }
  }

  while (!done) {
    const { value, done: streamDone } = await reader.read()
    if (streamDone) break
    buffer += decoder.decode(value, { stream: true })
    let cut
    while ((cut = buffer.indexOf('\n\n')) !== -1) {
      const chunk = buffer.slice(0, cut)
      buffer = buffer.slice(cut + 2)
      const dataLine = chunk.split('\n').find((l) => l.startsWith('data: '))
      if (!dataLine) continue // ': ping' heartbeat or 'retry:' line
      const payload = JSON.parse(dataLine.slice(6))
      const run = payload.run
      inspect(run, payload.type)
      if (run.status === 'awaiting_approval') {
        // Snapshots that were already in flight when we answered can arrive later,
        // so only answer a gate once.
        const pending = run.approvals.filter((a) => a.status === 'pending' && !answered.has(a.id))
        for (const approval of pending) {
          answered.add(approval.id)
          const response = await fetch(`${BASE}/api/projects/${id}/approvals/${approval.id}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ decision: 'approve', note: 'verified end to end' }),
          })
          const body = await response.json()
          if (!response.ok) {
            failures.push(`approval ${approval.id} was refused: ${response.status} ${JSON.stringify(body)}`)
            continue
          }
          decided.push({ id: approval.id, phase: run.phase.key, status: body.run.approvals.find((a) => a.id === approval.id)?.status })
        }
      }
      if (payload.type === 'done') done = true
    }
  }
  reader.cancel().catch(() => {})

  ok('stream delivered many full snapshots', events > 40, `${events} events`)
  ok('phase keys, indexes and labels always agree with the unified list', phaseOrderOk && labelsOk)
  ok('phases only move forward', phaseOrderOk)
  ok('agent display names are the unified set', namesOk)
  ok('all nine event types were seen', ['run', 'phase', 'agent', 'task', 'log', 'boardroom', 'approval', 'delivery', 'done'].every((t) => eventTypes.has(t)), [...eventTypes].join(','))

  const gates = decided.map((d) => d.id).join(',')
  ok('the three gates fired in order and were approved', gates === 'ap_architecture,ap_migration,ap_release', gates)
  ok('architecture gate fires in the Architecture phase', decided[0]?.phase === 'architecture', decided[0]?.phase)
  ok('every decision was recorded on the run', decided.every((d) => d.status === 'approved'))

  const final = (await (await fetch(`${BASE}/api/projects/${id}`)).json()).run
  ok('run ends delivered', final.status === 'delivered', final.status)
  ok('final phase is delivery', final.phase.key === 'delivery' && final.phase.index === 10 && final.phase.label === 'Delivery')
  ok('progress is 100', final.progress === 100, String(final.progress))
  ok('tasks were planned and closed', final.tasks.length >= 8 && final.metrics.tasksDone === final.tasks.length, `${final.metrics.tasksDone}/${final.tasks.length}`)
  ok('artifacts were produced', final.artifacts.length >= 5, `${final.artifacts.length} artifacts`)
  ok('boardroom reached a consensus with a recommendation', final.boardroom.status === 'consensus' && final.boardroom.messages.length >= 5 && Boolean(final.boardroom.recommendation), `${final.boardroom.messages.length} positions`)
  ok('every agent is done at delivery', final.agents.every((a) => a.status === 'done'))
  ok('project name was derived from the brief', final.projectName.length > 2, final.projectName)

  const reset = await (await fetch(`${BASE}/api/projects/${id}/reset`, { method: 'POST' })).json()
  ok('POST reset restarts the same project id', reset.run.id === id && reset.run.status !== 'delivered', reset.run.status)
} catch (err) {
  failures.push(`threw: ${err.message}`)
  console.log(`FAIL  ${err.message}`)
  if (serverLog) console.log(serverLog.slice(-2000))
} finally {
  cleanup()
}

console.log('')
console.log(failures.length ? `${failures.length} failure(s):\n- ${failures.join('\n- ')}` : 'API end-to-end: all checks passed.')
process.exit(failures.length ? 1 : 0)
