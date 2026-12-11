import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useRun } from '../state/RunContext.jsx'
import nexusApi from '../services/nexusApi.js'
import { ARTIFACT_TYPE, RUN_STATUS, clockTime, duration } from '../components/theme.js'
import Icon from '../components/Icon.jsx'
import PageHeader from '../components/PageHeader.jsx'
import NoRun from '../components/NoRun.jsx'
import { Badge, Panel, PanelHead, ProgressBar, SectionLabel, Stat } from '../components/ui.jsx'

export default function Delivery() {
  const { run, pendingApproval } = useRun()
  const [selectedId, setSelectedId] = useState(null)
  const [copied, setCopied] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [downloadError, setDownloadError] = useState('')

  if (!run) {
    return (
      <div className="space-y-4">
        <PageHeader eyebrow="Handover" title="Delivery" description="The final pack: what shipped, what was checked and what is still open." />
        <NoRun what="The delivery pack" />
      </div>
    )
  }

  const delivered = run.status === 'delivered'
  const failed = run.status === 'failed'
  const hasArtifact = (re) => run.artifacts.some((a) => re.test(a.name))
  const approved = (re) => run.approvals.some((a) => re.test(a.title) && a.status === 'approved')

  // Each item looks for real evidence in the run, whichever engine produced it:
  // the local simulator and the backend name their files differently.
  const checklist = [
    { label: 'Requirement spec attached', ok: hasArtifact(/requirements?|\bspec\b/i) || run.tasks.some((t) => /specif|requirement/i.test(t.title)) },
    { label: 'Architecture decided', ok: approved(/architect/i) },
    { label: 'Test report attached', ok: hasArtifact(/test|report/i) },
    { label: 'Security review closed', ok: hasArtifact(/security|risk-acceptance/i) || approved(/security/i) },
    { label: 'Code review closed', ok: hasArtifact(/code[-_ ]?review/i) },
    { label: 'Documentation written', ok: hasArtifact(/readme|api-reference|api\.md|docs\//i) },
    { label: 'Deployment plan ready', ok: hasArtifact(/deploy-plan|docker-compose|dockerfile|deploy\//i) },
    { label: 'Release approved by the CEO', ok: approved(/release/i) },
  ]
  const readyCount = checklist.filter((c) => c.ok).length

  const selected = run.artifacts.find((a) => (a.id || a.name) === selectedId) || run.artifacts[0] || null
  const lastError = [...run.logs].reverse().find((l) => l.level === 'error')
  const statusMeta = RUN_STATUS[run.status] || RUN_STATUS.running

  // One click: the backend zips every artifact of this run plus a README.md and
  // the browser saves it, so the handover is a real file on her own machine.
  const downloadAll = async () => {
    setDownloading(true)
    setDownloadError('')
    try {
      const { blob, filename } = await nexusApi.downloadPack(run.id, run)
      const href = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = href
      link.download = filename
      document.body.appendChild(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(href), 4000)
    } catch (err) {
      const message = err && err.message ? err.message : ''
      setDownloadError(
        /failed to fetch|load failed|networkerror/i.test(message)
          ? 'The backend did not answer, so the zip could not be built. Start the app with npm run dev:live and try again.'
          : message || 'The pack could not be downloaded.'
      )
    } finally {
      setDownloading(false)
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Handover"
        title="Delivery"
        description="The run closes with a pack, a readiness check and the decisions that shaped it."
        right={
          <Badge color={statusMeta.color} dot>
            {statusMeta.label}
          </Badge>
        }
      />

      <div
        className="relative overflow-hidden rounded-2xl border px-5 py-5"
        style={{
          borderColor: delivered ? 'rgba(52,211,153,0.28)' : failed ? 'rgba(248,113,113,0.28)' : 'rgba(var(--fg) / 0.10)',
          background: delivered
            ? 'linear-gradient(120deg, rgba(52,211,153,0.10), rgb(var(--ink-850) / 0.55))'
            : failed
              ? 'linear-gradient(120deg, rgba(248,113,113,0.10), rgb(var(--ink-850) / 0.55))'
              : 'rgb(var(--ink-850) / 0.55)',
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-slate-400">
              {delivered ? 'Delivered' : failed ? 'Halted' : 'Not ready'}
            </div>
            <h2 className="mt-1 text-[22px] font-semibold tracking-tight text-slate-50">{run.projectName}</h2>
            <p className="mt-1 max-w-2xl text-[12.5px] leading-relaxed text-slate-400">
              {delivered
                ? `Release handed over after ${duration(run.metrics.elapsedSec)} of run time, ${run.metrics.tasksDone} tasks closed and ${run.artifacts.length} artifacts produced.`
                : failed
                  ? lastError
                    ? lastError.message
                    : 'The run stopped before delivery.'
                  : pendingApproval
                    ? `Waiting on you: ${pendingApproval.title}. The run cannot close until that decision is recorded.`
                    : `The run is still in ${run.phase.label}. The delivery pack fills in at the end.`}
            </p>
            {downloadError ? <p className="mt-2 text-[11.5px] text-rose-300">{downloadError}</p> : null}
          </div>
          <div className="flex items-center gap-2">
            {run.artifacts.length ? (
              <button
                type="button"
                className="btn btn-primary px-3 py-2 text-[12px]"
                onClick={downloadAll}
                disabled={downloading}
                title="Save every file in this run as one zip, with a README.md"
              >
                <Icon name="download" size={14} />
                {downloading ? 'Zipping…' : 'Download all'}
              </button>
            ) : null}
            {pendingApproval ? (
              <Link to="/approvals" className="btn btn-primary px-3 py-2 text-[12px]">
                <Icon name="alert" size={14} /> Decide now
              </Link>
            ) : null}
            {!delivered && !pendingApproval ? (
              <Link to="/workflow" className="btn px-3 py-2 text-[12px]">
                Open workflow <Icon name="arrow" size={13} />
              </Link>
            ) : null}
          </div>
        </div>
        <div className="mt-4 flex items-center gap-3">
          <ProgressBar value={run.progress} color={delivered ? '#34d399' : '#38bdf8'} />
          <span className="w-10 text-right font-mono text-[12px] text-slate-400">{run.progress}%</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
        <Stat label="Tasks closed" value={`${run.metrics.tasksDone}/${run.metrics.tasksTotal}`} accent="#34d399" />
        <Stat label="Run time" value={duration(run.metrics.elapsedSec)} />
        <Stat label="Artifacts" value={run.artifacts.length} accent="#a78bfa" />
        <Stat label="Approvals" value={run.approvals.length} hint={`${run.approvals.filter((a) => a.status === 'approved').length} approved`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_1.15fr]">
        <Panel>
          <PanelHead
            title="Readiness checklist"
            subtitle={`${readyCount} of ${checklist.length} items satisfied`}
            icon="check"
            right={<Badge color={readyCount === checklist.length ? '#34d399' : '#fbbf24'}>{Math.round((readyCount / checklist.length) * 100)}%</Badge>}
          />
          <ul className="divide-y divide-white/[0.05]">
            {checklist.map((c) => (
              <li key={c.label} className="flex items-center gap-2.5 px-4 py-2">
                <span
                  className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border"
                  style={{
                    borderColor: c.ok ? 'rgba(52,211,153,0.5)' : 'rgba(255,255,255,0.14)',
                    backgroundColor: c.ok ? 'rgba(52,211,153,0.14)' : 'transparent',
                  }}
                >
                  {c.ok ? <Icon name="check" size={9} className="text-emerald-300" strokeWidth={3} /> : null}
                </span>
                <span className={`text-[12px] ${c.ok ? 'text-slate-300' : 'text-slate-500'}`}>{c.label}</span>
              </li>
            ))}
          </ul>
        </Panel>

        <div className="space-y-4">
          <Panel>
            <PanelHead title="Decision trail" subtitle="Who decided what, and when" icon="gavel" />
            <ul className="divide-y divide-white/[0.05]">
              {run.approvals.map((a) => (
                <li key={a.id} className="px-4 py-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[10px] text-slate-600">{a.id}</span>
                    <span className="text-[12px] font-medium text-slate-200">{a.title}</span>
                    <Badge color={a.status === 'approved' ? '#34d399' : a.status === 'rejected' ? '#f87171' : '#fbbf24'} dot>
                      {a.status}
                    </Badge>
                    {a.decidedAt ? <span className="ml-auto font-mono text-[10px] text-slate-600">{clockTime(a.decidedAt)}</span> : null}
                  </div>
                  {a.note ? <p className="mt-1 text-[11px] text-slate-500">Note: {a.note}</p> : null}
                </li>
              ))}
              {!run.approvals.length ? <li className="px-4 py-4 text-[11.5px] text-slate-500">No decisions recorded.</li> : null}
            </ul>
          </Panel>
        </div>
      </div>

      <Panel>
        <PanelHead
          title="Delivery pack"
          subtitle="Open any file the team handed over"
          icon="package"
          right={<Badge color="#94a3b8">{run.artifacts.length} files</Badge>}
        />
        {run.artifacts.length ? (
          <div className="grid gap-0 lg:grid-cols-[300px_1fr]">
            <ul className="max-h-[430px] divide-y divide-white/[0.05] overflow-y-auto border-white/[0.06] lg:border-r">
              {run.artifacts.map((a) => {
                const meta = ARTIFACT_TYPE[a.type] || ARTIFACT_TYPE.doc
                const key = a.id || a.name
                const active = selected && (selected.id || selected.name) === key
                return (
                  <li key={key}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(key)
                        setCopied(false)
                      }}
                      className={`flex w-full items-center gap-2 px-3 py-2 text-left transition-colors ${
                        active ? 'bg-accent/[0.09]' : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      <span
                        className="flex h-5 w-8 shrink-0 items-center justify-center rounded font-mono text-[8.5px] font-semibold"
                        style={{ color: meta.color, backgroundColor: `${meta.color}18`, border: `1px solid ${meta.color}33` }}
                      >
                        {meta.label}
                      </span>
                      <span className={`truncate font-mono text-[11px] ${active ? 'text-slate-100' : 'text-slate-300'}`}>
                        {a.name}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>

            <div className="min-w-0 p-3">
              {selected ? (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate font-mono text-[12px] text-slate-100">{selected.name}</span>
                    <Badge color={(ARTIFACT_TYPE[selected.type] || ARTIFACT_TYPE.doc).color}>{selected.type}</Badge>
                    <button
                      type="button"
                      className="btn btn-ghost ml-auto px-2 py-1 text-[11px]"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(selected.content || '')
                          setCopied(true)
                          setTimeout(() => setCopied(false), 1600)
                        } catch (err) {
                          setCopied(false)
                        }
                      }}
                    >
                      <Icon name="copy" size={12} />
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <pre className="mt-2 max-h-[360px] overflow-auto whitespace-pre-wrap break-words rounded-lg border border-white/[0.06] bg-ink-900/70 p-3 font-mono text-[11px] leading-relaxed text-slate-300">
{selected.content || 'No body was recorded for this file. Run the project again to regenerate it.'}
                  </pre>
                </>
              ) : null}
            </div>
          </div>
        ) : (
          <p className="px-4 py-4 text-[11.5px] text-slate-500">No artifacts yet. The pack fills in as the team finishes.</p>
        )}
      </Panel>

      {run.boardroom && run.boardroom.recommendation ? (
        <Panel className="px-4 py-4">
          <SectionLabel>Last boardroom recommendation</SectionLabel>
          <p className="mt-1 text-[12.5px] leading-relaxed text-slate-400">{run.boardroom.recommendation}</p>
        </Panel>
      ) : null}
    </div>
  )
}
