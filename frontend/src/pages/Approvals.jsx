import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useRun } from '../state/RunContext.jsx'
import { RISK, clockTime } from '../components/theme.js'
import Icon from '../components/Icon.jsx'
import PageHeader from '../components/PageHeader.jsx'
import NoRun from '../components/NoRun.jsx'
import { Badge, Panel, PanelHead } from '../components/ui.jsx'

const GATES = [
  { id: 'ap_architecture', label: 'Architecture', hint: 'Freeze the interfaces' },
  { id: 'ap_migration', label: 'Migration and hardening', hint: 'Schema change plus the token fix' },
  { id: 'ap_release', label: 'Production release', hint: 'Ship, or halt the run' },
]

const DECISION_LABEL = {
  pending: { label: 'Waiting for you', color: '#fbbf24' },
  approved: { label: 'Approved', color: '#34d399' },
  rejected: { label: 'Rejected', color: '#f87171' },
}

export default function Approvals() {
  const { run, decide } = useRun()
  const [notes, setNotes] = useState({})
  const [busy, setBusy] = useState(null)

  if (!run) {
    return (
      <div className="space-y-4">
        <PageHeader eyebrow="Control" title="Approvals" description="The moments where the run stops and waits for you." />
        <NoRun what="The approval queue" />
      </div>
    )
  }

  const pending = run.approvals.filter((a) => a.status === 'pending')
  const decided = run.approvals.filter((a) => a.status !== 'pending').slice().reverse()

  const act = async (approval, decision) => {
    setBusy(`${approval.id}:${decision}`)
    try {
      await decide(approval.id, decision, notes[approval.id] || undefined)
      setNotes((prev) => ({ ...prev, [approval.id]: '' }))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Control"
        title="Approvals"
        description="Nothing critical ships without you. Each gate states what is being decided and what happens on either answer."
        right={
          <Badge color={pending.length ? '#fbbf24' : '#34d399'} dot>
            {pending.length ? `${pending.length} waiting` : 'Nothing waiting'}
          </Badge>
        }
      />

      {!run.approvals.length ? (
        <Panel>
          <div className="px-6 py-14 text-center">
            <p className="text-[13px] font-medium text-slate-300">No approvals yet</p>
            <p className="mx-auto mt-1 max-w-sm text-[12px] leading-relaxed text-slate-500">
              The first gate opens when the requirement set is ready, a few phases into the run.
            </p>
          </div>
        </Panel>
      ) : null}

      <div className="grid items-start gap-4 lg:grid-cols-[1.65fr_1fr]">
        <div className="space-y-4">
          {pending.map((a) => {
        const risk = RISK[a.risk] || RISK.medium
        return (
          <Panel key={a.id} className="overflow-hidden border-amber-400/20">
            <div className="h-[2px] w-full bg-gradient-to-r from-amber-400/70 to-transparent" />
            <div className="px-4 py-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[10.5px] text-slate-500">{a.id}</span>
                <span className="text-[14px] font-semibold text-slate-100">{a.title}</span>
                <Badge color={risk.color}>{risk.label}</Badge>
                <span className="ml-auto flex items-center gap-1.5 text-[11px] text-amber-300">
                  <Icon name="clock" size={12} /> Run paused
                </span>
              </div>
              <p className="mt-2 max-w-3xl text-[12.5px] leading-relaxed text-slate-400">{a.detail}</p>

              <div className="mt-3 grid gap-2 md:grid-cols-2">
                <div className="rounded-lg border border-emerald-400/20 bg-emerald-400/[0.05] px-3 py-2">
                  <div className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-emerald-300">If you approve</div>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-slate-400">
                    The run resumes on this path and the decision is recorded on the run.
                  </p>
                </div>
                <div className="rounded-lg border border-red-400/20 bg-red-400/[0.05] px-3 py-2">
                  <div className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-red-300">If you reject</div>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-slate-400">
                    The work goes back for rework or a documented exception, and the run continues on that branch.
                  </p>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <input
                  className="field min-w-[220px] flex-1 py-1.5 text-[11.5px]"
                  placeholder="Optional note for the record"
                  value={notes[a.id] || ''}
                  onChange={(e) => setNotes((prev) => ({ ...prev, [a.id]: e.target.value }))}
                />
                <button
                  type="button"
                  className="btn btn-primary px-3 py-1.5 text-[12px]"
                  disabled={busy === `${a.id}:approve`}
                  onClick={() => act(a, 'approve')}
                >
                  <Icon name="check" size={13} /> Approve
                </button>
                <button
                  type="button"
                  className="btn btn-danger px-3 py-1.5 text-[12px]"
                  disabled={busy === `${a.id}:reject`}
                  onClick={() => act(a, 'reject')}
                >
                  <Icon name="x" size={13} /> Reject
                </button>
              </div>
            </div>
          </Panel>
        )
      })}

      {decided.length ? (
        <Panel>
          <PanelHead title="Decision log" subtitle="Every gate, in the order you answered it" icon="check" />
          <ul className="divide-y divide-white/[0.05]">
            {decided.map((a) => {
              const meta = DECISION_LABEL[a.status] || DECISION_LABEL.pending
              return (
                <li key={a.id} className="flex flex-wrap items-start gap-2 px-4 py-3">
                  <span className="mt-[3px] font-mono text-[10px] text-slate-600">{a.id}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[12.5px] font-medium text-slate-200">{a.title}</span>
                      <Badge color={meta.color} dot>
                        {meta.label}
                      </Badge>
                      {a.decidedAt ? (
                        <span className="font-mono text-[10px] text-slate-600">{clockTime(a.decidedAt)}</span>
                      ) : null}
                    </div>
                    {a.note ? <p className="mt-1 text-[11.5px] text-slate-500">Note: {a.note}</p> : null}
                  </div>
                </li>
              )
            })}
          </ul>
        </Panel>
      ) : null}

        </div>

        <div className="space-y-4">
          <Panel>
            <PanelHead title="Gate sequence" subtitle="Three fixed decisions, one per run" icon="check" />
            <ol className="space-y-0 px-4 py-3">
              {GATES.map((g, i) => {
                const ap = run.approvals.find((a) => a.id === g.id)
                const meta = ap ? DECISION_LABEL[ap.status] : { label: 'Not reached', color: '#64748b' }
                return (
                  <li key={g.id} className="flex gap-3 py-2">
                    <div className="flex flex-col items-center">
                      <span
                        className="mt-1 h-2 w-2 rounded-full"
                        style={{ backgroundColor: meta.color, boxShadow: ap && ap.status === 'pending' ? `0 0 0 3px ${meta.color}22` : 'none' }}
                      />
                      {i < GATES.length - 1 ? <span className="mt-1 w-px flex-1 bg-white/[0.08]" /> : null}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-[12px] font-medium text-slate-200">{g.label}</span>
                        <span className="shrink-0 font-mono text-[9.5px] uppercase tracking-[0.06em]" style={{ color: meta.color }}>
                          {meta.label}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] leading-relaxed text-slate-500">{g.hint}</div>
                      <div className="mt-0.5 font-mono text-[9.5px] text-slate-600">{g.id}</div>
                    </div>
                  </li>
                )
              })}
            </ol>
          </Panel>

          <Panel className="px-4 py-3.5">
            <div className="text-[10px] uppercase tracking-[0.1em] text-slate-500">Why the run stops</div>
            <p className="mt-1 text-[11.5px] leading-relaxed text-slate-400">
              The agents can plan, build and review on their own. Anything that changes the interface contract, the stored
              data or what reaches production is yours to decide.
            </p>
            <div className="mt-2.5 grid grid-cols-2 gap-2 text-[11px]">
              <div>
                <div className="text-slate-500">Phase</div>
                <div className="text-slate-300">{run.phase.label}</div>
              </div>
              <div>
                <div className="text-slate-500">Run status</div>
                <div className="text-slate-300">{run.status}</div>
              </div>
            </div>
          </Panel>
        </div>
      </div>

      <p className="px-1 text-[11px] text-slate-600">
        Decisions are recorded on the run and cannot be edited afterwards. Restart the run from{' '}
        <Link to="/" className="text-accent/80 hover:text-accent">
          the Command Center
        </Link>{' '}
        to walk through a different path.
      </p>
    </div>
  )
}
