import { useEffect, useMemo, useRef, useState } from 'react'
import { useRun } from '../state/RunContext.jsx'
import { clockTime, LOG_LEVEL } from '../components/theme.js'
import Icon from '../components/Icon.jsx'
import PageHeader from '../components/PageHeader.jsx'
import NoRun from '../components/NoRun.jsx'
import { Badge, Panel } from '../components/ui.jsx'

const LEVELS = ['all', 'info', 'success', 'warn', 'error']

export default function Activity() {
  const { run } = useRun()
  const [level, setLevel] = useState('all')
  const [agent, setAgent] = useState('all')
  const [query, setQuery] = useState('')
  const [follow, setFollow] = useState(true)
  const listRef = useRef(null)

  const logs = useMemo(() => {
    if (!run) return []
    const q = query.trim().toLowerCase()
    return run.logs.filter((l) => {
      if (level !== 'all' && l.level !== level) return false
      if (agent !== 'all' && l.agentId !== agent) return false
      if (q && !l.message.toLowerCase().includes(q)) return false
      return true
    })
  }, [run, level, agent, query])

  useEffect(() => {
    if (!follow || !listRef.current) return
    listRef.current.scrollTop = listRef.current.scrollHeight
  }, [logs.length, follow])

  if (!run) {
    return (
      <div className="space-y-4">
        <PageHeader eyebrow="Telemetry" title="Activity" description="Every event the agents emit, in order, filterable." />
        <NoRun what="The activity stream" />
      </div>
    )
  }

  const counts = LEVELS.slice(1).reduce((acc, l) => {
    acc[l] = run.logs.filter((x) => x.level === l).length
    return acc
  }, {})

  const download = () => {
    const body = logs.map((l) => `${l.ts}\t${(l.level || 'info').toUpperCase()}\t${l.agentId}\t${l.message}`).join('\n')
    const blob = new Blob([body], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `syntra-${run.id}-activity.txt`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Telemetry"
        title="Activity"
        description="A single ordered stream of everything the team did, with the agent and severity on each line."
        right={
          <>
            <Badge color="#94a3b8">{run.logs.length} events</Badge>
            <button type="button" className="btn px-2.5 py-1.5 text-[11.5px]" onClick={download}>
              <Icon name="download" size={13} /> Export
            </button>
          </>
        }
      />

      <Panel>
        <div className="flex flex-wrap items-center gap-2 border-b border-white/[0.06] px-4 py-3">
          <div className="flex items-center gap-1 rounded-lg border border-white/[0.07] bg-ink-900/60 p-0.5">
            {LEVELS.map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setLevel(l)}
                className={`rounded-md px-2 py-1 text-[11px] font-medium capitalize transition-colors ${
                  level === l ? 'bg-white/10 text-slate-100' : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                {l}
                {l !== 'all' && counts[l] ? <span className="ml-1 font-mono text-[9.5px] text-slate-500">{counts[l]}</span> : null}
              </button>
            ))}
          </div>

          <select className="field w-auto py-1.5 text-[11.5px]" value={agent} onChange={(e) => setAgent(e.target.value)}>
            <option value="all">All agents</option>
            {run.agents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} · {a.role}
              </option>
            ))}
          </select>

          <div className="relative min-w-[160px] flex-1">
            <input
              className="field py-1.5 pl-8 text-[11.5px]"
              placeholder="Search the stream"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <Icon name="filter" size={13} className="pointer-events-none absolute left-2.5 top-2 text-slate-500" />
          </div>

          <button
            type="button"
            className={`btn px-2.5 py-1.5 text-[11.5px] ${follow ? 'border-accent/40 text-accent' : ''}`}
            onClick={() => setFollow((v) => !v)}
            title="Follow the newest events"
          >
            <span className={`h-1.5 w-1.5 rounded-full ${follow ? 'bg-accent' : 'bg-slate-600'}`} />
            Follow
          </button>
        </div>

        <div ref={listRef} className="max-h-[calc(100vh-300px)] min-h-[320px] overflow-y-auto px-1 py-1 font-mono">
          {logs.map((l) => {
            const meta = LOG_LEVEL[l.level] || LOG_LEVEL.info
            return (
              <div key={l.id} className="flex items-start gap-2.5 rounded px-3 py-[5px] hover:bg-white/[0.02]">
                <span className="w-[62px] shrink-0 text-[10.5px] text-slate-600">{clockTime(l.ts)}</span>
                <span className="w-[38px] shrink-0 text-[10px] font-semibold" style={{ color: meta.color }} title={l.level}>
                  {meta.label}
                </span>
                <span className="w-[70px] shrink-0 truncate text-[10.5px] text-slate-500">{l.agentId}</span>
                <span className="min-w-0 flex-1 break-words text-[11.5px] leading-relaxed text-slate-300">{l.message}</span>
              </div>
            )
          })}
          {!logs.length ? (
            <div className="px-4 py-10 text-center font-sans text-[12px] text-slate-500">No events match these filters.</div>
          ) : null}
        </div>
      </Panel>
    </div>
  )
}
