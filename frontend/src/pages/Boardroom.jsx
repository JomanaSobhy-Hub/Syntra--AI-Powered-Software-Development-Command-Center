import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { useRun } from '../state/RunContext.jsx'
import { BOARDROOM_STATUS } from '../services/runSchema.js'
import { agentTheme } from '../components/theme.js'
import AgentAvatar from '../components/AgentAvatar.jsx'
import Icon from '../components/Icon.jsx'
import PageHeader from '../components/PageHeader.jsx'
import { Badge, Panel, PanelHead, SectionLabel } from '../components/ui.jsx'

const STANCE = {
  framing: { label: 'Frames the question', color: '#94a3b8' },
  proposal: { label: 'Proposes', color: '#38bdf8' },
  objection: { label: 'Objects', color: '#f87171' },
  concern: { label: 'Raises a concern', color: '#fbbf24' },
  support: { label: 'Supports', color: '#34d399' },
  condition: { label: 'Attaches a condition', color: '#a78bfa' },
  closing: { label: 'Closes the round', color: '#22d3ee' },
  // The live backend's model output is validated against these three, so the
  // boardroom can show them in live mode as well as the mock's own stances.
  question: { label: 'Asks a question', color: '#60a5fa' },
  tradeoff: { label: 'Weighs a tradeoff', color: '#f472b6' },
}

const STATUS_LABEL = {
  idle: { label: 'Not convened', color: '#64748b' },
  debating: { label: 'In session', color: '#38bdf8' },
  consensus: { label: 'Consensus reached', color: '#34d399' },
}

export default function Boardroom() {
  const { run, decide, pendingApproval } = useRun()
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)

  if (!run) {
    return (
      <div className="space-y-4">
        <PageHeader eyebrow="Decisions" title="AI boardroom" description="Where the agents argue the hard calls and record a recommendation." />
        <Panel>
          <div className="px-6 py-14 text-center">
            <p className="text-[13px] font-medium text-slate-300">No run in progress</p>
            <p className="mx-auto mt-1 max-w-sm text-[12px] leading-relaxed text-slate-500">
              The boardroom convenes during the architecture phase, once there is something real to argue about.
            </p>
            <Link to="/" className="btn btn-primary mt-3">
              Open Command Center
            </Link>
          </div>
        </Panel>
      </div>
    )
  }

  const board = run.boardroom
  const statusMeta = STATUS_LABEL[board.status] || STATUS_LABEL.idle
  const positions = board.messages.reduce((acc, m) => {
    acc[m.stance] = (acc[m.stance] || 0) + 1
    return acc
  }, {})
  const hasConsensus = Boolean(board.consensus || board.recommendation)

  const act = async (decision) => {
    if (!pendingApproval) return
    setBusy(true)
    try {
      await decide(pendingApproval.id, decision)
      setConfirming(false)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Decisions"
        title="AI boardroom"
        description="Agents take a position, disagree where it matters, and converge on a recommendation. The decision stays with you."
        right={
          <Badge color={statusMeta.color} dot>
            {statusMeta.label}
          </Badge>
        }
      />

      {!board.topic ? (
        <Panel>
          <div className="px-6 py-14 text-center">
            <p className="text-[13px] font-medium text-slate-300">The room is empty</p>
            <p className="mx-auto mt-1 max-w-md text-[12px] leading-relaxed text-slate-500">
              A session opens when the team reaches a decision it should not make alone, usually architecture first.
            </p>
          </div>
        </Panel>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1.7fr_1fr]">
          <Panel>
            <PanelHead
              title={board.topic}
              subtitle={`${board.messages.length} contributions · ${run.phase.label}`}
              icon="gavel"
              right={
                <span className="font-mono text-[10.5px] text-slate-500">{run.id}</span>
              }
            />
            <div className="space-y-2.5 px-4 py-4">
              <AnimatePresence initial={false}>
                {board.messages.map((m, i) => {
                  const theme = agentTheme(m.agentId)
                  const stance = STANCE[m.stance] || { label: m.stance, color: '#94a3b8' }
                  const agent = run.agents.find((a) => a.id === m.agentId)
                  return (
                    <motion.div
                      key={m.id || i}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.28, ease: 'easeOut' }}
                      className="rounded-lg border bg-ink-900/50 px-3 py-2.5"
                      style={{
                        borderColor: m.stance === 'objection' ? 'rgba(248,113,113,0.28)' : 'rgba(255,255,255,0.06)',
                        borderLeftWidth: 2,
                        borderLeftColor: stance.color,
                      }}
                    >
                      <div className="flex items-center gap-2">
                        <AgentAvatar id={m.agentId} name={agent ? agent.name : m.agentId} size={22} />
                        <span className="text-[11.5px] font-semibold text-slate-200">{agent ? agent.name : m.agentId}</span>
                        <span className="text-[10px] text-slate-600">{agent ? agent.role : ''}</span>
                        <span className="ml-auto font-mono text-[9.5px] uppercase tracking-[0.06em]" style={{ color: stance.color }}>
                          {stance.label}
                        </span>
                      </div>
                      <p className="mt-1.5 text-[12px] leading-relaxed text-slate-300">{m.text}</p>
                    </motion.div>
                  )
                })}
              </AnimatePresence>
              {board.status === 'debating' ? (
                <div className="flex items-center gap-2 px-1 pt-1 text-[11px] text-slate-500">
                  <span className="flex gap-1">
                    {[0, 1, 2].map((i) => (
                      <span
                        key={i}
                        className="h-1 w-1 animate-pulseSoft rounded-full bg-accent"
                        style={{ animationDelay: `${i * 180}ms` }}
                      />
                    ))}
                  </span>
                  Still in session
                </div>
              ) : null}
            </div>
          </Panel>

          <div className="space-y-4">
            <Panel>
              <PanelHead title="Positions in the room" subtitle="Recorded stances, not a vote tally" icon="agents" />
              <div className="space-y-2 px-4 py-3.5">
                {Object.keys(positions).length ? (
                  Object.entries(positions).map(([stance, count]) => {
                    const meta = STANCE[stance] || { label: stance, color: '#94a3b8' }
                    return (
                      <div key={stance} className="flex items-center gap-2">
                        <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: meta.color }} />
                        <span className="text-[11.5px] text-slate-400">{meta.label}</span>
                        <span className="ml-auto font-mono text-[11px] text-slate-300">{count}</span>
                      </div>
                    )
                  })
                ) : (
                  <p className="text-[11.5px] text-slate-500">No positions recorded yet.</p>
                )}
              </div>
            </Panel>

            <Panel>
              <PanelHead title="Outcome" subtitle="What the room recommends" icon="check" />
              <div className="px-4 py-3.5">
                {hasConsensus ? (
                  <>
                    {board.consensus ? (
                      <div className="rounded-lg border border-emerald-400/25 bg-emerald-400/[0.07] px-3 py-2.5">
                        <SectionLabel>Consensus</SectionLabel>
                        <p className="mt-1 text-[12px] leading-relaxed text-slate-200">{board.consensus}</p>
                      </div>
                    ) : null}
                    {board.recommendation ? (
                      <div className="mt-2.5">
                        <SectionLabel>Recommendation to the CEO</SectionLabel>
                        <p className="mt-1 text-[12px] leading-relaxed text-slate-400">{board.recommendation}</p>
                      </div>
                    ) : null}

                    {pendingApproval ? (
                      <div className="mt-3 rounded-lg border border-amber-400/25 bg-amber-400/[0.06] px-3 py-2.5">
                        <div className="flex items-center gap-1.5 text-[11px] font-medium text-amber-300">
                          <Icon name="alert" size={13} /> A decision is waiting on you
                        </div>
                        <p className="mt-1 text-[11.5px] leading-relaxed text-slate-400">{pendingApproval.title}</p>
                        {confirming ? (
                          <div className="mt-2.5">
                            <p className="text-[11.5px] text-slate-300">
                              Override records a rejection and sends the work back for rework. Continue?
                            </p>
                            <div className="mt-2 flex gap-2">
                              <button type="button" className="btn btn-danger px-2.5 py-1.5 text-[11.5px]" disabled={busy} onClick={() => act('reject')}>
                                {busy ? 'Recording' : 'Override anyway'}
                              </button>
                              <button type="button" className="btn btn-ghost px-2.5 py-1.5 text-[11.5px]" onClick={() => setConfirming(false)}>
                                Keep the recommendation
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="mt-2.5 flex flex-wrap gap-2">
                            <button type="button" className="btn btn-primary px-2.5 py-1.5 text-[11.5px]" disabled={busy} onClick={() => act('approve')}>
                              <Icon name="check" size={13} /> {busy ? 'Recording' : 'Accept recommendation'}
                            </button>
                            <button type="button" className="btn px-2.5 py-1.5 text-[11.5px]" onClick={() => setConfirming(true)}>
                              Override
                            </button>
                            <Link to="/approvals" className="btn btn-ghost px-2.5 py-1.5 text-[11.5px]">
                              Read the approval
                            </Link>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="mt-3 flex items-center gap-1.5 text-[11.5px] text-slate-500">
                        <Icon name="check" size={13} className="text-slate-600" />
                        Decision recorded on the approval record.
                      </div>
                    )}
                  </>
                ) : (
                  <p className="text-[11.5px] leading-relaxed text-slate-500">
                    The room is still working. A recommendation appears here once the agents converge.
                  </p>
                )}
              </div>
            </Panel>
          </div>
        </div>
      )}
    </div>
  )
}
