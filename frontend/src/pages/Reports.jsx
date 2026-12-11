import { useRun } from '../state/RunContext.jsx'
import { PHASES } from '../services/runSchema.js'
import { ARTIFACT_TYPE, LOG_LEVEL, agentTheme, duration } from '../components/theme.js'
import AgentAvatar from '../components/AgentAvatar.jsx'
import PageHeader from '../components/PageHeader.jsx'
import NoRun from '../components/NoRun.jsx'
import { Badge, Meter, Panel, PanelHead, ProgressBar, SectionLabel, Stat } from '../components/ui.jsx'

export default function Reports() {
  const { run } = useRun()

  if (!run) {
    return (
      <div className="space-y-4">
        <PageHeader eyebrow="Insight" title="Reports and analytics" description="Progress, workload and output for the current run." />
        <NoRun what="The report" />
      </div>
    )
  }

  const byPhase = PHASES.map((p) => {
    const items = run.tasks.filter((t) => t.phase === p.key)
    return { ...p, total: items.length, done: items.filter((t) => t.status === 'done').length }
  }).filter((p) => p.total > 0)

  const maxPhase = Math.max(1, ...byPhase.map((p) => p.total))
  const totalPoints = Math.max(1, run.agents.reduce((sum, a) => sum + (a.contribution || 0), 0))
  const levels = Object.keys(LOG_LEVEL).reduce((acc, k) => {
    acc[k] = run.logs.filter((l) => l.level === k).length
    return acc
  }, {})

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Insight"
        title="Reports and analytics"
        description="Where the time went, who carried the work and what came out of the run."
        right={<Badge color="#a78bfa">{run.artifacts.length} artifacts</Badge>}
      />

      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-5">
        <Stat label="Progress" value={`${run.progress}%`} hint={run.phase.label} accent="#38bdf8" />
        <Stat label="Tasks" value={`${run.metrics.tasksDone}/${run.metrics.tasksTotal}`} hint="done of total" />
        <Stat label="Elapsed" value={duration(run.metrics.elapsedSec)} hint="run time" />
        <Stat label="Agents active" value={run.metrics.agentsActive} accent="#34d399" />
        <Stat label="Artifacts" value={run.artifacts.length} accent="#a78bfa" />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <Panel>
          <PanelHead title="Work by phase" subtitle="Tasks created in each stage of the run" icon="chart" />
          <div className="space-y-2.5 px-4 py-4">
            {byPhase.map((p) => (
              <div key={p.key}>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-400">{p.label}</span>
                  <span className="font-mono text-slate-500">
                    {p.done}/{p.total}
                  </span>
                </div>
                <Meter className="mt-1" value={p.total} max={maxPhase} color={p.done === p.total ? '#34d399' : '#38bdf8'} />
              </div>
            ))}
            {!byPhase.length ? <p className="text-[11.5px] text-slate-500">No tasks yet.</p> : null}
          </div>
        </Panel>

        <Panel>
          <PanelHead title="Log signal" subtitle="Every event, split by severity" icon="activity" />
          <div className="grid grid-cols-2 gap-2 px-4 py-4">
            {Object.entries(LOG_LEVEL).map(([key, meta]) => (
              <div key={key} className="rounded-lg border border-white/[0.06] bg-white/[0.012] px-3 py-2">
                <div className="flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: meta.dot }} />
                  <span className="text-[10.5px] uppercase tracking-[0.08em] text-slate-500">{key}</span>
                </div>
                <div className="mt-1 font-mono text-[17px] font-semibold" style={{ color: meta.color }}>
                  {levels[key] || 0}
                </div>
              </div>
            ))}
          </div>
          <div className="border-t border-white/[0.06] px-4 py-3">
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span>Run progress</span>
              <span className="font-mono text-slate-400">{run.progress}%</span>
            </div>
            <ProgressBar className="mt-1.5" value={run.progress} />
          </div>
        </Panel>
      </div>

      <Panel>
        <PanelHead title="Workload by agent" subtitle="Tasks owned, tasks closed and contribution share" icon="agents" />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-[12px]">
            <thead>
              <tr className="border-b border-white/[0.06] text-left text-[10.5px] uppercase tracking-[0.08em] text-slate-500">
                <th className="px-4 py-2 font-medium">Agent</th>
                <th className="px-3 py-2 font-medium">Role</th>
                <th className="px-3 py-2 font-medium">Tasks</th>
                <th className="px-3 py-2 font-medium">Done</th>
                <th className="px-3 py-2 font-medium">Points</th>
                <th className="px-3 py-2 font-medium">Share</th>
              </tr>
            </thead>
            <tbody>
              {run.agents.map((a) => {
                const theme = agentTheme(a.id)
                const tasks = run.tasks.filter((t) => t.agentId === a.id)
                const done = tasks.filter((t) => t.status === 'done').length
                const share = Math.round(((a.contribution || 0) / totalPoints) * 100)
                return (
                  <tr key={a.id} className="border-b border-white/[0.04] last:border-0">
                    <td className="px-4 py-2">
                      <div className="flex items-center gap-2">
                        <AgentAvatar id={a.id} name={a.name} size={22} active={a.status === 'working'} />
                        <span className="font-medium text-slate-200">{a.name}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2 text-slate-500">{a.role}</td>
                    <td className="px-3 py-2 font-mono text-slate-400">{tasks.length}</td>
                    <td className="px-3 py-2 font-mono text-slate-400">{done}</td>
                    <td className="px-3 py-2 font-mono" style={{ color: theme.color }}>
                      {a.contribution}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        <div className="w-20">
                          <Meter value={share} max={100} color={theme.color} height={4} />
                        </div>
                        <span className="font-mono text-[10.5px] text-slate-500">{share}%</span>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel>
        <PanelHead title="Artifacts" subtitle="What the run produced, newest last" icon="package" right={<Badge color="#94a3b8">{run.artifacts.length}</Badge>} />
        <div className="grid gap-2 px-4 py-4 sm:grid-cols-2 lg:grid-cols-3">
          {run.artifacts.map((a) => {
            const meta = ARTIFACT_TYPE[a.type] || ARTIFACT_TYPE.doc
            return (
              <div key={a.id || a.name} className="flex items-center gap-2.5 rounded-lg border border-white/[0.06] bg-white/[0.012] px-3 py-2">
                <span
                  className="flex h-6 w-9 shrink-0 items-center justify-center rounded font-mono text-[9px] font-semibold"
                  style={{ color: meta.color, backgroundColor: `${meta.color}18`, border: `1px solid ${meta.color}33` }}
                >
                  {meta.label}
                </span>
                <div className="min-w-0">
                  <div className="truncate font-mono text-[11.5px] text-slate-300">{a.name}</div>
                  <div className="text-[10px] uppercase tracking-[0.06em] text-slate-600">{a.status}</div>
                </div>
              </div>
            )
          })}
          {!run.artifacts.length ? <p className="text-[11.5px] text-slate-500">Nothing produced yet.</p> : null}
        </div>
      </Panel>

      <div className="grid gap-2.5 md:grid-cols-2">
        <Panel className="px-4 py-3.5">
          <SectionLabel>Brief</SectionLabel>
          <p className="mt-1.5 text-[12px] leading-relaxed text-slate-400">{run.idea || 'No brief recorded.'}</p>
        </Panel>
        <Panel className="px-4 py-3.5">
          <SectionLabel>Run facts</SectionLabel>
          <dl className="mt-1.5 grid grid-cols-2 gap-y-1 text-[11.5px]">
            <dt className="text-slate-500">Run id</dt>
            <dd className="font-mono text-slate-300">{run.id}</dd>
            <dt className="text-slate-500">Status</dt>
            <dd className="text-slate-300">{run.status}</dd>
            <dt className="text-slate-500">Phase</dt>
            <dd className="text-slate-300">
              {run.phase.label} ({run.phase.index + 1}/{run.phase.total})
            </dd>
            <dt className="text-slate-500">Approvals</dt>
            <dd className="text-slate-300">
              {run.approvals.filter((a) => a.status === 'approved').length} approved,{' '}
              {run.approvals.filter((a) => a.status === 'rejected').length} rejected
            </dd>
          </dl>
        </Panel>
      </div>
    </div>
  )
}
