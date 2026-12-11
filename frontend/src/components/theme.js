export const AGENT_THEME = {
  pm: { color: '#38bdf8', initials: 'AT' },
  coder: { color: '#a78bfa', initials: 'FG' },
  tester: { color: '#34d399', initials: 'PR' },
  security: { color: '#f87171', initials: 'AG' },
  reviewer: { color: '#fbbf24', initials: 'LN' },
  docs: { color: '#22d3ee', initials: 'SC' },
  deploy: { color: '#fb923c', initials: 'VC' },
  ceo: { color: 'rgb(var(--fg))', initials: 'CEO' },
}

const FALLBACK = { color: '#94a3b8', initials: 'AI' }

export const agentTheme = (id) => AGENT_THEME[id] || FALLBACK

export const agentById = (run, id) => (run && run.agents ? run.agents.find((a) => a.id === id) : null)
export const agentName = (run, id) => {
  const a = agentById(run, id)
  return a ? a.name : id
}

export const AGENT_STATUS = {
  idle: { label: 'Idle', color: '#64748b' },
  working: { label: 'Working', color: '#34d399' },
  waiting: { label: 'Waiting', color: '#fbbf24' },
  done: { label: 'Done', color: '#38bdf8' },
}

export const RUN_STATUS = {
  running: { label: 'Running', color: '#34d399' },
  awaiting_approval: { label: 'Awaiting CEO', color: '#fbbf24' },
  delivered: { label: 'Delivered', color: '#38bdf8' },
  failed: { label: 'Halted', color: '#f87171' },
}

export const LOG_LEVEL = {
  info: { label: 'INFO', color: '#94a3b8', dot: '#64748b' },
  success: { label: 'OK', color: '#34d399', dot: '#34d399' },
  warn: { label: 'WARN', color: '#fbbf24', dot: '#fbbf24' },
  error: { label: 'ERR', color: '#f87171', dot: '#f87171' },
}

export const RISK = {
  low: { label: 'Low risk', color: '#34d399' },
  medium: { label: 'Medium risk', color: '#fbbf24' },
  high: { label: 'High risk', color: '#f87171' },
}

export const TASK_COLUMNS = [
  { key: 'todo', label: 'To do', color: '#64748b' },
  { key: 'in_progress', label: 'In progress', color: '#38bdf8' },
  { key: 'review', label: 'In review', color: '#a78bfa' },
  { key: 'blocked', label: 'Blocked', color: '#f87171' },
  { key: 'done', label: 'Done', color: '#34d399' },
]

export const PRIORITY = {
  high: '#f87171',
  medium: '#fbbf24',
  low: '#64748b',
}

export const ARTIFACT_TYPE = {
  doc: { label: 'DOC', color: '#38bdf8' },
  report: { label: 'RPT', color: '#a78bfa' },
  config: { label: 'CFG', color: '#22d3ee' },
  diff: { label: 'DIFF', color: '#fb923c' },
  code: { label: 'CODE', color: '#34d399' },
}

export function clockTime(iso) {
  if (!iso) return '--:--:--'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '--:--:--'
  return d.toLocaleTimeString('en-GB', { hour12: false })
}

export function duration(seconds) {
  const s = Math.max(0, Math.round(seconds || 0))
  const m = Math.floor(s / 60)
  const r = s % 60
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`
}
