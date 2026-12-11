import { useMemo, useState } from 'react'
import { useRun } from '../state/RunContext.jsx'
import { AGENT_ROSTER } from '../services/runSchema.js'
import { agentTheme, PRIORITY, TASK_COLUMNS } from '../components/theme.js'
import PageHeader from '../components/PageHeader.jsx'
import NoRun from '../components/NoRun.jsx'
import { Badge, Panel } from '../components/ui.jsx'

// Names come from the roster so the board, the graph and the live backend agree.
const FILTERS = [{ key: 'all', label: 'All agents' }, ...AGENT_ROSTER.map((a) => ({ key: a.id, label: a.name }))]

export default function TaskBoard() {
  const { run } = useRun()
  const [agent, setAgent] = useState('all')

  const tasks = useMemo(() => {
    if (!run) return []
    return agent === 'all' ? run.tasks : run.tasks.filter((t) => t.agentId === agent)
  }, [run, agent])

  if (!run) {
    return (
      <div className="space-y-4">
        <PageHeader eyebrow="Work" title="Task board" description="Every task, its owner, its priority and where it sits right now." />
        <NoRun what="The task board" />
      </div>
    )
  }

  const done = run.tasks.filter((t) => t.status === 'done').length

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Work"
        title="Task board"
        description="The PM agent creates the graph once, then each task moves through its own lifecycle with a single owner."
        right={
          <>
            <Badge color="#34d399">
              {done} of {run.tasks.length} done
            </Badge>
            <select className="field w-auto py-1.5 text-[11.5px]" value={agent} onChange={(e) => setAgent(e.target.value)}>
              {FILTERS.map((f) => (
                <option key={f.key} value={f.key}>
                  {f.label}
                </option>
              ))}
            </select>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {TASK_COLUMNS.map((col) => {
          const items = tasks.filter((t) => t.status === col.key)
          return (
            <div key={col.key} className="flex min-h-[220px] flex-col rounded-xl border border-white/[0.06] bg-ink-850/50">
              <div className="flex items-center justify-between border-b border-white/[0.06] px-3 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: col.color }} />
                  <span className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-slate-300">{col.label}</span>
                </div>
                <span className="font-mono text-[10.5px] text-slate-500">{items.length}</span>
              </div>
              <div className="flex-1 space-y-2 overflow-y-auto px-2 py-2 xl:max-h-[calc(100vh-330px)]">
                {items.map((t) => {
                  const theme = agentTheme(t.agentId)
                  return (
                    <div
                      key={t.id}
                      className="rounded-lg border border-white/[0.07] bg-ink-900/70 px-2.5 py-2 transition-colors hover:border-white/15"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[10px] text-slate-500">{t.id}</span>
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          title={`${t.priority || 'medium'} priority`}
                          style={{ backgroundColor: PRIORITY[t.priority] || PRIORITY.medium }}
                        />
                      </div>
                      <p className="mt-1 text-[12px] font-medium leading-snug text-slate-200">{t.title}</p>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5">
                          <span
                            className="flex h-4 w-4 items-center justify-center rounded font-mono text-[7.5px] font-semibold"
                            style={{ color: theme.color, backgroundColor: `${theme.color}1f`, border: `1px solid ${theme.color}3d` }}
                          >
                            {theme.initials}
                          </span>
                          <span className="text-[10.5px] text-slate-400">{t.agentId}</span>
                        </span>
                        <span className="text-[10px] uppercase tracking-[0.06em] text-slate-600">{t.phase}</span>
                      </div>
                    </div>
                  )
                })}
                {!items.length ? (
                  <div className="px-2 py-6 text-center text-[11px] text-slate-600">Nothing here</div>
                ) : null}
              </div>
            </div>
          )
        })}
      </div>

      <Panel className="px-4 py-3">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-slate-500">
          <span className="font-medium text-slate-400">Priority</span>
          {Object.entries(PRIORITY).map(([k, color]) => (
            <span key={k} className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color }} />
              {k}
            </span>
          ))}
          <span className="ml-auto">Blocked tasks are waiting on a CEO decision or a dependency.</span>
        </div>
      </Panel>
    </div>
  )
}
