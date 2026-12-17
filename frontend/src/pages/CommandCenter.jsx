import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useRun } from '../state/RunContext.jsx'
import { publicDemo } from '../services/nexusApi.js'
import { AGENT_ROSTER } from '../services/runSchema.js'
import { agentTheme, RUN_STATUS, duration } from '../components/theme.js'
import AgentAvatar from '../components/AgentAvatar.jsx'
import Icon from '../components/Icon.jsx'
import { Badge, Panel, PanelHead, ProgressBar, SectionLabel, Stat } from '../components/ui.jsx'

const EXAMPLES = [
  {
    label: 'Clinic bookings',
    text: 'A clinic appointment platform where patients search doctors by specialty, book a slot, pay a deposit and get reminders, while the front desk manages the daily schedule.',
  },
  {
    label: 'Campus marketplace',
    text: 'A campus marketplace where students list textbooks for sale, message each other in real time, and pay through the app with a simple escrow release on pickup.',
  },
  {
    label: 'Support triage',
    text: 'An internal support tool that pulls in tickets, clusters them by topic, drafts a reply for an agent to approve, and reports on response time by team.',
  },
]

const STEPS = [
  { n: '01', title: 'Brief', body: 'One paragraph of natural language. No spec, no tickets, no diagrams.' },
  { n: '02', title: 'Requirements', body: 'The PM agent extracts capabilities, constraints and acceptance criteria, then stops for sign-off.' },
  { n: '03', title: 'Boardroom', body: 'Agents argue the hard calls and record a recommendation you can accept or override.' },
  { n: '04', title: 'Build and review', body: 'Tasks move between agents with live handoffs, tests and a security pass.' },
  { n: '05', title: 'Release', body: 'A delivery pack, a readiness checklist and a final go or no-go that only you can give.' },
]

export default function CommandCenter() {
  const { run, status, startProject, restartRun, newProject, engineInfo, error } = useRun()
  const [idea, setIdea] = useState('')
  const [busy, setBusy] = useState(false)
  const [localError, setLocalError] = useState(null)
  const navigate = useNavigate()
  const ready = idea.trim().length >= 12
  const statusMeta = run ? RUN_STATUS[run.status] || RUN_STATUS.running : null

  const submit = async (event) => {
    event.preventDefault()
    if (!ready || busy) return
    setBusy(true)
    setLocalError(null)
    try {
      await startProject(idea.trim())
      navigate('/workflow')
    } catch (err) {
      setLocalError(err.message || 'The run could not start.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className="grid-bg relative overflow-hidden rounded-2xl border border-white/[0.07] bg-ink-900/40 px-5 py-6 md:px-7 md:py-7">
        <div className="pointer-events-none absolute inset-x-0 -top-24 h-48 bg-gradient-to-b from-accent/[0.10] to-transparent" />
        <div className="relative max-w-3xl">
          <div className="flex items-center gap-2">
            <Badge color="#38bdf8" dot>
              Autonomous Software Command Center
            </Badge>
            <span
              title={`engine: ${engineInfo.transport}${engineInfo.provider ? ` · backend: ${engineInfo.provider}` : ''}${engineInfo.model ? ` · model: ${engineInfo.model}` : ''}`}
            >
              <Badge color={engineInfo.transport === 'live' ? '#34d399' : '#94a3b8'}>
                {engineInfo.transport === 'live' ? 'Live backend' : 'Local simulation'}
              </Badge>
            </span>
            {engineInfo.transport === 'live' && engineInfo.ok ? (
              <Badge color={engineInfo.mode === 'live' ? '#38bdf8' : '#fbbf24'}>
                {engineInfo.mode === 'live' ? engineInfo.model || 'model' : 'offline planner'}
              </Badge>
            ) : null}
          </div>
          {publicDemo && <p className="mt-3 text-sm font-medium text-amber-200">Public demo · Simulated AI outputs. Use a sample idea, not private information.</p>}
          <h1 className="mt-3 text-[26px] font-semibold leading-[1.15] tracking-tight text-slate-50 md:text-[32px]">
            Hand a project idea to a team of agents.
          </h1>
          <p className="mt-2.5 text-[13.5px] leading-relaxed text-slate-400">
            One brief in, one delivered release out. Seven specialist agents turn the idea into requirements, debate the
            hard calls in a boardroom, build and review the work, and stop for your approval before anything critical.
          </p>
        </div>
      </div>

      {run ? (
        <Panel>
          <PanelHead
            title="Active run"
            subtitle={`${run.projectName} · ${run.id} · ${run.phase.label}`}
            icon="bolt"
            right={
              <div className="flex items-center gap-2">
                <span
                  className="chip"
                  style={{ color: statusMeta.color, borderColor: `${statusMeta.color}44`, backgroundColor: `${statusMeta.color}14` }}
                >
                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: statusMeta.color }} />
                  {statusMeta.label}
                </span>
                <Link to="/workflow" className="btn px-2.5 py-1.5 text-[11.5px]">
                  Open workflow <Icon name="arrow" size={13} />
                </Link>
              </div>
            }
          />
          <div className="space-y-4 px-4 py-4">
            <div className="flex items-center gap-3">
              <ProgressBar value={run.progress} />
              <span className="w-10 text-right font-mono text-[12px] text-slate-400">{run.progress}%</span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
              <Stat label="Tasks done" value={`${run.metrics.tasksDone}/${run.metrics.tasksTotal}`} />
              <Stat label="Elapsed" value={duration(run.metrics.elapsedSec)} hint="run time" />
              <Stat label="Agents active" value={run.metrics.agentsActive} accent="#34d399" />
              <Stat label="Artifacts" value={run.artifacts.length} accent="#a78bfa" />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link to="/tasks" className="btn px-2.5 py-1.5 text-[11.5px]">
                Task board
              </Link>
              <Link to="/approvals" className="btn px-2.5 py-1.5 text-[11.5px]">
                Approvals
                {run.approvals.filter((a) => a.status === 'pending').length ? (
                  <span className="rounded-full bg-amber-400/20 px-1.5 py-[1px] font-mono text-[10px] text-amber-300">
                    {run.approvals.filter((a) => a.status === 'pending').length}
                  </span>
                ) : null}
              </Link>
              <button
                type="button"
                className="btn btn-ghost px-2.5 py-1.5 text-[11.5px]"
                onClick={async () => {
                  await restartRun()
                  navigate('/workflow')
                }}
              >
                <Icon name="reset" size={13} /> Restart run
              </button>
              <button type="button" className="btn btn-ghost px-2.5 py-1.5 text-[11.5px]" onClick={newProject}>
                <Icon name="plus" size={13} /> New project
              </button>
            </div>
          </div>
        </Panel>
      ) : null}

      <div className="grid items-start gap-5 lg:grid-cols-[1.55fr_1fr]">
        <Panel>
          <PanelHead title="Project brief" subtitle="What should the team build?" icon="command" />
          <form onSubmit={submit} className="space-y-3 px-4 py-4">
            <label htmlFor="brief" className="sr-only">
              Project idea
            </label>
            <textarea
              id="brief"
              className="field min-h-[150px] resize-y leading-relaxed"
              placeholder="Describe the product in a paragraph: who uses it, what they do in it, and what has to be true for it to be useful."
              value={idea}
              onChange={(e) => setIdea(e.target.value)}
              maxLength={1200}
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-slate-500">Try:</span>
                {EXAMPLES.map((ex) => (
                  <button
                    key={ex.label}
                    type="button"
                    className="rounded-full border border-white/10 bg-white/[0.02] px-2.5 py-[3px] text-[11px] text-slate-400 transition-colors hover:border-accent/40 hover:text-slate-100"
                    onClick={() => setIdea(ex.text)}
                  >
                    {ex.label}
                  </button>
                ))}
              </div>
              <span className="font-mono text-[10.5px] text-slate-600">{idea.length}/1200</span>
            </div>
            {localError || error ? (
              <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[12px] text-red-300">
                {localError || error}
              </div>
            ) : null}
            {engineInfo.transport === 'live' && !engineInfo.ok ? (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[12px] text-amber-200">
                The backend is not answering at {engineInfo.baseUrl}. Start it with{' '}
                <span className="font-mono">npm run dev:backend</span> (or <span className="font-mono">npm run dev:live</span> for
                both halves), then reload this page.
              </div>
            ) : null}
            <div className="flex items-center justify-between gap-3 pt-1">
              <p className="text-[11.5px] leading-relaxed text-slate-500">
                {engineInfo.transport !== 'live'
                  ? 'The local engine simulates the whole run in the browser. No keys, no network.'
                  : engineInfo.mode === 'live'
                    ? 'The backend runs the agents on the model and streams every state change back to this view.'
                    : 'The backend runs the agents and streams every state change back to this view. No model key is set, so the backend is writing the content itself.'}
              </p>
              <button type="submit" className="btn btn-primary shrink-0 px-4 py-2" disabled={!ready || busy}>
                {busy ? 'Starting' : 'Start project'}
                <Icon name="play" size={14} />
              </button>
            </div>
          </form>
          <div className="grid gap-2 border-t border-white/[0.06] px-4 py-3 sm:grid-cols-3">
            {[
              { k: 'Who uses it', v: 'the person, and the job they show up to do' },
              { k: 'What they do', v: 'the two or three actions that matter most' },
              { k: 'What must hold', v: 'money, access, timing, anything that cannot break' },
            ].map((h) => (
              <div key={h.k} className="rounded-lg border border-white/[0.05] bg-white/[0.012] px-2.5 py-2">
                <div className="text-[10px] uppercase tracking-[0.1em] text-slate-500">{h.k}</div>
                <div className="mt-0.5 text-[11px] leading-relaxed text-slate-400">{h.v}</div>
              </div>
            ))}
          </div>
        </Panel>

        <div className="space-y-5">
          <Panel>
            <PanelHead title="The team" subtitle="Seven agents, one owner per task" icon="agents" />
            <ul className="divide-y divide-white/[0.04]">
              {AGENT_ROSTER.map((a) => {
                const live = run ? run.agents.find((x) => x.id === a.id) : null
                return (
                  <li key={a.id} className="flex items-center gap-3 px-4 py-2">
                    <AgentAvatar id={a.id} name={a.name} size={28} active={live && live.status === 'working'} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[12.5px] font-medium text-slate-200">{a.name}</div>
                      <div className="truncate text-[11px] text-slate-500">{a.role}</div>
                    </div>
                    {live ? (
                      <span
                        className="shrink-0 font-mono text-[10.5px]"
                        style={{ color: live.status === 'working' ? '#34d399' : '#475569' }}
                      >
                        {live.status}
                      </span>
                    ) : null}
                  </li>
                )
              })}
            </ul>
          </Panel>

          <Panel>
            <PanelHead title="How a run works" subtitle="Five stages, three decisions that need you" icon="layers" />
            <ol className="space-y-2.5 px-4 py-4">
              {STEPS.map((s) => (
                <li key={s.n} className="flex gap-3">
                  <span className="mt-[2px] font-mono text-[10.5px] text-accent/70">{s.n}</span>
                  <div>
                    <div className="text-[12.5px] font-medium text-slate-200">{s.title}</div>
                    <div className="mt-0.5 text-[11.5px] leading-relaxed text-slate-500">{s.body}</div>
                  </div>
                </li>
              ))}
            </ol>
          </Panel>
        </div>
      </div>

      <div className="grid gap-2.5 md:grid-cols-3">
        {[
          { icon: 'flow', title: 'Live orchestration', body: 'A state machine drives phases, tasks and handoffs, and pauses whenever a decision belongs to you.' },
          { icon: 'gavel', title: 'Recorded debate', body: 'Every boardroom argument is kept with the recommendation, so the reasoning survives the meeting.' },
          { icon: 'package', title: 'Delivery pack', body: 'Artifacts, a readiness checklist and release notes, ready to hand to the rest of the team.' },
        ].map((c) => (
          <div key={c.title} className="rounded-xl border border-white/[0.06] bg-white/[0.015] px-4 py-3.5">
            <Icon name={c.icon} size={16} className="text-accent/80" />
            <div className="mt-2 text-[12.5px] font-medium text-slate-200">{c.title}</div>
            <div className="mt-1 text-[11.5px] leading-relaxed text-slate-500">{c.body}</div>
          </div>
        ))}
      </div>

      {status === 'booting' ? <p className="text-[11.5px] text-slate-500">Restoring the last run.</p> : null}
    </div>
  )
}
