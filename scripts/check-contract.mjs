// Proves the two halves still share one contract.
//
// The frontend (frontend/src/services/runSchema.js) and the backend
// (backend/src/orchestrator.js + backend/src/agents.js) each hold their own copy
// of the phase list and the agent roster, because they are separate packages that
// are also runnable on their own. This script imports both copies and fails the
// build if they ever drift apart.
//
//   npm run check
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const { PHASES: fePhases, AGENT_ROSTER: feAgents, APPROVAL_IDS: feApprovals, BOARDROOM_STATUS: feBoardroom } = await import(
  path.join(root, 'frontend/src/services/runSchema.js')
)
const { PHASES: bePhases, STEP_PHASES } = await import(path.join(root, 'backend/src/orchestrator.js'))
const { AGENTS: beAgents } = await import(path.join(root, 'backend/src/agents.js'))

const problems = []
const check = (label, ok, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok || !detail ? '' : `\n      ${detail}`}`)
  if (!ok) problems.push(label)
}

// 1. Phase list: same keys, labels and order.
const phaseKeys = (list) => list.map((p) => p.key).join(',')
const phasePairs = (list) => list.map((p) => `${p.key}:${p.label}`).join(',')
check(`phases: same ${fePhases.length} keys in the same order`, phaseKeys(fePhases) === phaseKeys(bePhases), `frontend ${phaseKeys(fePhases)}\n      backend  ${phaseKeys(bePhases)}`)
check('phases: same labels', phasePairs(fePhases) === phasePairs(bePhases), `frontend ${phasePairs(fePhases)}\n      backend  ${phasePairs(bePhases)}`)
check('phases: 11 phases', fePhases.length === 11 && bePhases.length === 11)

// 2. Every orchestrator step runs in a phase that exists in the shared list.
const known = new Set(fePhases.map((p) => p.key))
const stray = STEP_PHASES.filter((s) => s.phase && !known.has(s.phase))
check(`steps: every step phase is in the list (${STEP_PHASES.length} steps)`, stray.length === 0, stray.map((s) => `${s.id} -> ${s.phase}`).join(', '))

// 3. Agent roster: same ids, display names and roles.
const roster = (list) => list.map((a) => `${a.id}:${a.name}:${a.role}`).join(',')
check(`agents: same ${feAgents.length} ids, names and roles`, roster(feAgents) === roster(beAgents), `frontend ${roster(feAgents)}\n      backend  ${roster(beAgents)}`)

// 4. Approval gate ids are the three the UI expects, and each fires once.
const orchestratorSource = fs.readFileSync(path.join(root, 'backend/src/orchestrator.js'), 'utf8')
const backendApprovalIds = new Set(orchestratorSource.match(/ap_[a-z]+/g) || [])
const expectedApprovalIds = Object.values(feApprovals)
check(
  `approvals: backend raises exactly ${expectedApprovalIds.join(', ')}`,
  backendApprovalIds.size === expectedApprovalIds.length && expectedApprovalIds.every((id) => backendApprovalIds.has(id)),
  `backend ${[...backendApprovalIds].join(', ')}`
)

// 5. Boardroom status values.
const frontendBoardroomValues = Object.values(feBoardroom)
const missingBoardroom = frontendBoardroomValues.filter((value) => !orchestratorSource.includes(`'${value}'`))
check(
  `boardroom: backend uses ${frontendBoardroomValues.join('/')}`,
  missingBoardroom.length === 0,
  `missing ${missingBoardroom.join(', ')}`
)

// 6. Both sides know the same stream event types.
const eventTypes = ['run', 'phase', 'agent', 'task', 'log', 'boardroom', 'approval', 'delivery', 'done']
const apiSource = fs.readFileSync(path.join(root, 'frontend/src/services/nexusApi.js'), 'utf8')
const backendSources = ['backend/src/orchestrator.js', 'backend/src/hub.js', 'backend/server.js']
  .map((rel) => fs.readFileSync(path.join(root, rel), 'utf8'))
  .join('\n')
const missingFrontend = eventTypes.filter((t) => !apiSource.includes(t))
const missingBackend = eventTypes.filter((t) => !backendSources.includes(`'${t}'`))
check(
  `stream: ${eventTypes.length} event types are known on both sides`,
  missingFrontend.length === 0 && missingBackend.length === 0,
  `missing in frontend: ${missingFrontend.join(', ') || 'none'}; missing in backend: ${missingBackend.join(', ') || 'none'}`
)

console.log('')
if (problems.length) {
  console.log(`${problems.length} contract problem(s): ${problems.join('; ')}`)
  process.exit(1)
}
console.log('Contract is consistent: one phase list, one roster, one set of gates.')
