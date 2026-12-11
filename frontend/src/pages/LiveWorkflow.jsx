import { memo, useMemo } from 'react'
import { Link } from 'react-router-dom'
import ReactFlow, { Background, BackgroundVariant, Controls, MarkerType } from 'reactflow'
import 'reactflow/dist/style.css'
import { useRun } from '../state/RunContext.jsx'
import { PHASES } from '../services/runSchema.js'
import { agentTheme, AGENT_STATUS, clockTime, LOG_LEVEL } from '../components/theme.js'
import AgentAvatar from '../components/AgentAvatar.jsx'
import Icon from '../components/Icon.jsx'
import PageHeader from '../components/PageHeader.jsx'
import NoRun from '../components/NoRun.jsx'
import { Badge, Meter, Panel, PanelHead, ProgressBar } from '../components/ui.jsx'

const NODE_W = 196
const NODE_H = 66

const AgentNode = memo(function AgentNode({ data }) {
  const theme = agentTheme(data.id)
  const meta = AGENT_STATUS[data.status] || AGENT_STATUS.idle
  return (
    <div
      className="rounded-xl border px-3 py-2 backdrop-blur"
      style={{
        width: NODE_W,
        minHeight: NODE_H,
        borderColor: data.active ? `${theme.color}88` : 'rgba(255,255,255,0.09)',
        background: data.active ? `linear-gradient(180deg, ${theme.color}1f, rgb(var(--ink-850) / 0.94))` : 'rgb(var(--ink-850) / 0.92)',
        boxShadow: data.active ? `0 0 24px -8px ${theme.color}aa` : 'none',
      }}
    >
      <div className="flex items-center gap-2">
        <span
          className="flex h-6 w-6 items-center justify-center rounded-md font-mono text-[9.5px] font-semibold"
          style={{ color: theme.color, backgroundColor: `${theme.color}1f`, border: `1px solid ${theme.color}44` }}
        >
          {theme.initials}
        </span>
        <div className="min-w-0">
          <div className="truncate text-[11.5px] font-semibold leading-tight text-slate-100">{data.name}</div>
          <div className="truncate text-[9.5px] uppercase tracking-[0.08em] text-slate-500">{data.role}</div>
        </div>
        <span className="ml-auto h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: meta.color }} />
      </div>
      <div className="mt-1.5 truncate font-mono text-[9.5px]" style={{ color: data.active ? theme.color : '#64748b' }}>
        {data.currentTask || meta.label}
      </div>
    </div>
  )
})

const CeoNode = memo(function CeoNode({ data }) {
  return (
    <div
      className="rounded-xl border px-3 py-2"
      style={{
        width: 150,
        borderColor: data.highlight ? 'rgba(251,191,36,0.6)' : 'rgba(255,255,255,0.14)',
        background: data.highlight ? 'rgba(251,191,36,0.10)' : 'rgb(var(--ink-850) / 0.94)',
        boxShadow: data.highlight ? '0 0 26px -8px rgba(251,191,36,0.7)' : 'none',
      }}
    >
      <div className="flex items-center gap-2">
        <span className="flex h-6 w-6 items-center justify-center rounded-md border border-white/20 bg-white/10 font-mono text-[8.5px] font-semibold text-slate-200">
          CEO
        </span>
        <div>
          <div className="text-[11.5px] font-semibold leading-tight text-slate-100">You</div>
          <div className="text-[9.5px] uppercase tracking-[0.08em] text-slate-500">Approvals</div>
        </div>
      </div>
      <div className="mt-1.5 font-mono text-[9.5px] text-slate-400">
        {data.highlight ? 'decision waiting' : 'watching'}
      </div>
    </div>
  )
})

const nodeTypes = { agent: AgentNode, ceo: CeoNode }

export default function LiveWorkflow() {
  const { run, pendingApprovals } = useRun()

  const { nodes, edges } = useMemo(() => {
    if (!run) return { nodes: [], edges: [] }
    const awaiting = run.status === 'awaiting_approval'
    const agentNodes = run.agents.map((a, i) => ({
      id: a.id,
      type: 'agent',
      position: { x: 380, y: i * 84 },
      data: { ...a, active: a.status === 'working' },
      draggable: false,
    }))
    const all = [
      { id: 'ceo', type: 'ceo', position: { x: 0, y: 240 }, data: { highlight: awaiting }, draggable: false },
      {
        id: 'pm-node',
        type: 'agent',
        position: { x: 186, y: 240 },
        data: {
          id: 'pm',
          name: run.agents.find((a) => a.id === 'pm')?.name || 'Atlas',
          role: 'Project Manager',
          status: run.agents.find((a) => a.id === 'pm')?.status || 'idle',
          currentTask: run.agents.find((a) => a.id === 'pm')?.currentTask,
          active: (run.agents.find((a) => a.id === 'pm') || {}).status === 'working',
        },
        draggable: false,
      },
      ...agentNodes.filter((n) => n.id !== 'pm'),
    ]

    const byId = (id) => run.agents.find((a) => a.id === id) || {}
    const link = (source, target) => ({
      id: `${source}-${target}`,
      source,
      target,
      type: 'smoothstep',
      animated: byId(target).status === 'working',
      style: { strokeWidth: 1.2 },
      markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14, color: 'rgba(148,163,184,0.5)' },
    })

    const agentEdges = [
      link('pm-node', 'coder'),
      link('pm-node', 'security'),
      link('pm-node', 'docs'),
      link('pm-node', 'deploy'),
      link('coder', 'tester'),
      link('tester', 'reviewer'),
      link('security', 'reviewer'),
      link('reviewer', 'deploy'),
      link('docs', 'deploy'),
    ]
    return {
      nodes: all,
      edges: [{ id: 'ceo-pm', source: 'ceo', target: 'pm-node', type: 'smoothstep', animated: awaiting, style: { strokeWidth: 1.2 } }, ...agentEdges],
    }
  }, [run])

  if (!run) {
    return (
      <div className="space-y-4">
        <PageHeader eyebrow="Orchestration" title="Live workflow" description="The agent graph, the current phase and the handoffs in flight." />
        <NoRun what="The workflow graph" />
      </div>
    )
  }

  const recent = run.logs.slice(-7).reverse()

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Orchestration"
        title="Live workflow"
        description="Every node is an agent with one owner per task. Edges light up while work is handed over."
        right={
          <>
            <Badge color="#38bdf8">
              Phase {run.phase.index + 1} of {run.phase.total}: {run.phase.label}
            </Badge>
            {pendingApprovals.length ? (
              <Link to="/approvals" className="btn px-2.5 py-1.5 text-[11.5px]">
                <Icon name="alert" size={13} /> Decision waiting
              </Link>
            ) : null}
          </>
        }
      />

      <Panel className="relative overflow-hidden">
        <div className="pointer-events-none absolute left-3 top-3 z-10 rounded-lg border border-white/[0.08] bg-ink-900/85 px-3 py-2 backdrop-blur">
          <div className="text-[9.5px] uppercase tracking-[0.12em] text-slate-500">Current phase</div>
          <div className="mt-0.5 text-[12px] font-medium text-slate-100">{run.phase.label}</div>
          <div className="mt-1.5 w-[132px]">
            <ProgressBar value={run.progress} height={4} />
          </div>
        </div>
        <div className="pointer-events-none absolute right-3 top-3 z-10 rounded-lg border border-white/[0.08] bg-ink-900/85 px-3 py-2 text-right backdrop-blur">
          <div className="text-[9.5px] uppercase tracking-[0.12em] text-slate-500">Working now</div>
          <div className="mt-0.5 font-mono text-[15px] font-semibold text-emerald-300">
            {run.metrics.agentsActive}
            <span className="ml-1 text-[11px] font-normal text-slate-500">of {run.agents.length}</span>
          </div>
        </div>
        <div className="pointer-events-none absolute bottom-3 right-3 z-10 flex items-center gap-3 rounded-lg border border-white/[0.08] bg-ink-900/85 px-3 py-1.5 backdrop-blur">
          {Object.entries(AGENT_STATUS).map(([k, v]) => (
            <span key={k} className="flex items-center gap-1.5 text-[10px] text-slate-400">
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: v.color }} />
              {v.label}
            </span>
          ))}
        </div>
        <div className="h-[520px] w-full md:h-[600px]">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            fitView
            fitViewOptions={{ padding: 0.06, maxZoom: 1.15 }}
            proOptions={{ hideAttribution: true }}
            nodesDraggable={false}
            nodesConnectable={false}
            elementsSelectable={false}
            panOnScroll
            minZoom={0.3}
            maxZoom={1.4}
          >
            <Background variant={BackgroundVariant.Dots} gap={22} size={1} color="rgba(148,163,184,0.16)" />
            <Controls showInteractive={false} />
          </ReactFlow>
        </div>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <Panel>
          <PanelHead title="Phase rail" subtitle="Where the run is, and what is still ahead" icon="flow" />
          <div className="flex gap-1.5 overflow-x-auto px-4 py-3.5">
            {PHASES.map((p, i) => {
              const done = i < run.phase.index
              const current = i === run.phase.index
              return (
                <div
                  key={p.key}
                  className="min-w-[104px] flex-1 rounded-lg border px-2.5 py-2"
                  style={{
                    borderColor: current ? 'rgba(56,189,248,0.45)' : 'rgba(255,255,255,0.06)',
                    background: current ? 'rgba(56,189,248,0.09)' : 'rgba(255,255,255,0.012)',
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[9.5px] text-slate-600">{String(i + 1).padStart(2, '0')}</span>
                    {done ? <Icon name="check" size={11} className="text-emerald-400/80" /> : null}
                    {current ? <span className="h-1.5 w-1.5 animate-pulseSoft rounded-full bg-accent" /> : null}
                  </div>
                  <div
                    className="mt-1 text-[11px] font-medium leading-tight"
                    style={{ color: current ? 'rgb(var(--fg))' : done ? '#94a3b8' : '#64748b' }}
                  >
                    {p.label}
                  </div>
                </div>
              )
            })}
          </div>
          <div className="border-t border-white/[0.06] px-4 py-3">
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span>Run progress</span>
              <span className="font-mono text-slate-400">{run.progress}%</span>
            </div>
            <ProgressBar className="mt-1.5" value={run.progress} />
          </div>
        </Panel>

        <Panel>
          <PanelHead title="Recent handoffs" subtitle="Last lines from the activity stream" icon="activity" right={<Link to="/activity" className="text-[11px] text-accent/80 hover:text-accent">All logs</Link>} />
          <ul className="divide-y divide-white/[0.04]">
            {recent.map((log) => {
              const level = LOG_LEVEL[log.level] || LOG_LEVEL.info
              return (
                <li key={log.id} className="flex items-start gap-2.5 px-4 py-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: level.dot }} />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[10px] text-slate-500">{clockTime(log.ts)}</span>
                      <span className="text-[10.5px] font-medium text-slate-400">{log.agentId}</span>
                    </div>
                    <p className="mt-0.5 break-words text-[11.5px] leading-relaxed text-slate-300">{log.message}</p>
                  </div>
                </li>
              )
            })}
            {!recent.length ? <li className="px-4 py-6 text-center text-[11.5px] text-slate-500">Waiting for the first events.</li> : null}
          </ul>
        </Panel>
      </div>

      <Panel>
        <PanelHead title="Agent load" subtitle="Contribution points earned in this run" icon="agents" />
        <div className="grid gap-3 px-4 py-4 sm:grid-cols-2 lg:grid-cols-4">
          {run.agents.map((a) => {
            const theme = agentTheme(a.id)
            const max = Math.max(1, ...run.agents.map((x) => x.contribution || 0))
            return (
              <div key={a.id} className="rounded-lg border border-white/[0.06] bg-white/[0.012] px-3 py-2.5">
                <div className="flex items-center gap-2">
                  <AgentAvatar id={a.id} name={a.name} size={24} active={a.status === 'working'} />
                  <div className="min-w-0">
                    <div className="truncate text-[11.5px] font-medium text-slate-200">{a.name}</div>
                    <div className="truncate text-[10px] text-slate-500">{a.role}</div>
                  </div>
                  <span className="ml-auto font-mono text-[10.5px]" style={{ color: theme.color }}>
                    {a.contribution}
                  </span>
                </div>
                <Meter className="mt-2" value={a.contribution || 0} max={max} color={theme.color} />
              </div>
            )
          })}
        </div>
      </Panel>
    </div>
  )
}
