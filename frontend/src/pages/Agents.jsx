import { useRun } from '../state/RunContext.jsx'
import { AGENT_ROSTER } from '../services/runSchema.js'
import { AGENT_STATUS, agentTheme } from '../components/theme.js'
import AgentAvatar from '../components/AgentAvatar.jsx'
import PageHeader from '../components/PageHeader.jsx'
import NoRun from '../components/NoRun.jsx'
import { Badge, Meter, Panel } from '../components/ui.jsx'

export default function Agents() {
  const { run } = useRun()

  if (!run) {
    return (
      <div className="space-y-4">
        <PageHeader eyebrow="Team" title="Agents" description="Each agent, its role, its current task and what it contributed." />
        <NoRun what="The agent dashboard" />
      </div>
    )
  }

  const maxContribution = Math.max(1, ...run.agents.map((a) => a.contribution || 0))

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Team"
        title="Agents"
        description="Seven specialists with one owner per task. Contribution counts the points an agent earned for completed work."
        right={<Badge color="#34d399">{run.metrics.agentsActive} working now</Badge>}
      />

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {run.agents.map((a) => {
          const theme = agentTheme(a.id)
          const meta = AGENT_STATUS[a.status] || AGENT_STATUS.idle
          const tasks = run.tasks.filter((t) => t.agentId === a.id)
          const done = tasks.filter((t) => t.status === 'done').length
          const roster = AGENT_ROSTER.find((r) => r.id === a.id)
          return (
            <Panel key={a.id} className="overflow-hidden">
              <div className="h-[2px] w-full" style={{ background: `linear-gradient(90deg, ${theme.color}, transparent)` }} />
              <div className="px-4 py-3.5">
                <div className="flex items-start gap-3">
                  <AgentAvatar id={a.id} name={a.name} size={38} active={a.status === 'working'} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-[13.5px] font-semibold text-slate-100">{a.name}</span>
                      <span
                        className="chip"
                        style={{ color: meta.color, borderColor: `${meta.color}44`, backgroundColor: `${meta.color}14` }}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${a.status === 'working' ? 'animate-pulseSoft' : ''}`}
                          style={{ backgroundColor: meta.color }}
                        />
                        {meta.label}
                      </span>
                    </div>
                    <div className="text-[11.5px] text-slate-500">{a.role}</div>
                  </div>
                </div>

                <div className="mt-3 rounded-lg border border-white/[0.06] bg-white/[0.012] px-2.5 py-2">
                  <div className="text-[10px] uppercase tracking-[0.1em] text-slate-500">Current task</div>
                  <div className="mt-0.5 truncate text-[11.5px] text-slate-300">{a.currentTask || 'Nothing assigned'}</div>
                </div>

                <div className="mt-3">
                  <div className="flex items-center justify-between text-[10.5px] text-slate-500">
                    <span>Contribution</span>
                    <span className="font-mono" style={{ color: theme.color }}>
                      {a.contribution} pts
                    </span>
                  </div>
                  <Meter className="mt-1" value={a.contribution || 0} max={maxContribution} color={theme.color} />
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-white/[0.06] pt-2.5 text-[11px] text-slate-500">
                  <span>
                    <span className="font-mono text-slate-300">{done}</span> of {tasks.length} tasks done
                  </span>
                  <span className="text-slate-600">{roster ? 'in run' : 'external'}</span>
                </div>
              </div>
            </Panel>
          )
        })}
      </div>

      <Panel>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 text-[11px] text-slate-500">
          <span className="font-medium text-slate-400">Status</span>
          {Object.entries(AGENT_STATUS).map(([k, v]) => (
            <span key={k} className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: v.color }} />
              {v.label}
            </span>
          ))}
          <span className="ml-auto">Waiting means the agent is blocked on a decision that belongs to you.</span>
        </div>
      </Panel>
    </div>
  )
}
