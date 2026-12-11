/**
 * The SYNTRA run contract.
 *
 * This file is the single source of truth for the shape of a run. The mock engine
 * emits it, the live backend emits exactly the same object, and every component
 * renders it. Nothing in the UI may assume a field that is not listed here.
 *
 * PHASES and AGENT_ROSTER below are mirrored by the backend (PHASES in
 * backend/src/orchestrator.js, AGENTS in backend/src/agents.js): same keys, same
 * labels, same order, same ids, same display names. `npm run check` at the repo
 * root fails if either list drifts.
 *
 * {
 *   id, idea, projectName, createdAt,
 *   status: 'running' | 'awaiting_approval' | 'delivered' | 'failed',
 *   phase: { key, label, index, total },
 *   progress: 0..100,
 *   agents:    [{ id, name, role, status: 'idle'|'working'|'waiting'|'done', currentTask, contribution }],
 *   tasks:     [{ id, title, agentId, status: 'todo'|'in_progress'|'review'|'done'|'blocked', priority, phase }],
 *   logs:      [{ id, ts, agentId, level: 'info'|'warn'|'error'|'success', message }],
 *   boardroom: { topic, status: 'idle'|'debating'|'consensus', messages: [{ id, agentId, stance, text }], consensus, recommendation },
 *   approvals: [{ id, title, detail, risk, status: 'pending'|'approved'|'rejected', decidedAt, note }],
 *               ids are fixed: ap_architecture, ap_migration, ap_release, one firing each per run
 *   artifacts: [{ id, name, type, status: 'ready'|'blocked' }],
 *   metrics:   { tasksDone, tasksTotal, elapsedSec, agentsActive }
 * }
 */

export const PHASES = [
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

const PHASE_INDEX = PHASES.reduce((acc, p, i) => {
  acc[p.key] = i
  return acc
}, {})

export function phaseObject(key) {
  const index = PHASE_INDEX[key] == null ? 0 : PHASE_INDEX[key]
  return { key: PHASES[index].key, label: PHASES[index].label, index, total: PHASES.length }
}

export const AGENT_ROSTER = [
  { id: 'pm', name: 'Atlas', role: 'Project Manager' },
  { id: 'coder', name: 'Forge', role: 'Coder' },
  { id: 'tester', name: 'Probe', role: 'Tester' },
  { id: 'security', name: 'Aegis', role: 'Security' },
  { id: 'reviewer', name: 'Lint', role: 'Code Reviewer' },
  { id: 'docs', name: 'Scribe', role: 'Documentation' },
  { id: 'deploy', name: 'Vector', role: 'Deployment' },
]

export const BOARDROOM_STATUS = {
  IDLE: 'idle',
  DEBATING: 'debating',
  CONSENSUS: 'consensus',
}

// Fixed approval ids. Each one fires once per run, in this order.
export const APPROVAL_IDS = {
  ARCHITECTURE: 'ap_architecture',
  MIGRATION: 'ap_migration',
  RELEASE: 'ap_release',
}

export const ARTIFACT_STATUS = ['ready', 'blocked']

export const TASK_STATUSES = ['todo', 'in_progress', 'review', 'done', 'blocked']
export const TASK_STATUS_LABEL = {
  todo: 'To do',
  in_progress: 'In progress',
  review: 'In review',
  done: 'Done',
  blocked: 'Blocked',
}

export function emptyBoardroom() {
  return { topic: null, status: BOARDROOM_STATUS.IDLE, messages: [], consensus: null, recommendation: null }
}

export function createEmptyRun({ id, idea, projectName }) {
  return {
    id,
    idea: idea || '',
    projectName: projectName || 'Untitled Project',
    createdAt: new Date().toISOString(),
    status: 'running',
    phase: phaseObject('intake'),
    progress: 0,
    agents: AGENT_ROSTER.map((a) => ({
      id: a.id,
      name: a.name,
      role: a.role,
      status: 'idle',
      currentTask: null,
      contribution: 0,
    })),
    tasks: [],
    logs: [],
    boardroom: emptyBoardroom(),
    approvals: [],
    artifacts: [],
    metrics: { tasksDone: 0, tasksTotal: 0, elapsedSec: 0, agentsActive: 0 },
  }
}

const asArray = (v) => (Array.isArray(v) ? v : [])

/**
 * Defensive normaliser for payloads that arrive over the wire. It never invents
 * business data: it only fills structural gaps so a render cannot crash on a
 * partially written event.
 */
export function normalizeRun(run) {
  if (!run || typeof run !== 'object') return null
  const base = createEmptyRun({ id: run.id || 'run', idea: run.idea, projectName: run.projectName })
  const phase = run.phase && run.phase.key ? run.phase : base.phase
  return {
    ...base,
    ...run,
    phase: {
      key: phase.key,
      label: phase.label || phaseObject(phase.key).label,
      index: typeof phase.index === 'number' ? phase.index : phaseObject(phase.key).index,
      total: phase.total || PHASES.length,
    },
    progress: typeof run.progress === 'number' ? Math.max(0, Math.min(100, Math.round(run.progress))) : 0,
    agents: asArray(run.agents).length ? run.agents : base.agents,
    tasks: asArray(run.tasks),
    logs: asArray(run.logs),
    boardroom: { ...base.boardroom, ...(run.boardroom || {}), messages: asArray(run.boardroom && run.boardroom.messages) },
    approvals: asArray(run.approvals),
    artifacts: asArray(run.artifacts),
    metrics: { ...base.metrics, ...(run.metrics || {}) },
  }
}
