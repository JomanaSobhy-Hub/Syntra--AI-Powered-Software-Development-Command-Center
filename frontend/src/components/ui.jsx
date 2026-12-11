import { motion } from 'framer-motion'
import Icon from './Icon.jsx'

export function Panel({ children, className = '', as: Tag = 'section' }) {
  return <Tag className={`panel ${className}`}>{children}</Tag>
}

export function PanelHead({ title, subtitle, right, icon }) {
  return (
    <div className="panel-head">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          {icon ? <Icon name={icon} size={15} className="text-slate-400" /> : null}
          <h2 className="truncate text-[13px] font-semibold tracking-tight text-slate-100">{title}</h2>
        </div>
        {subtitle ? <p className="mt-0.5 truncate text-[11.5px] text-slate-500">{subtitle}</p> : null}
      </div>
      {right ? <div className="shrink-0">{right}</div> : null}
    </div>
  )
}

export function Badge({ children, color = '#94a3b8', className = '', dot = false }) {
  return (
    <span
      className={`chip ${className}`}
      style={{ color, borderColor: `${color}44`, backgroundColor: `${color}14` }}
    >
      {dot ? <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color }} /> : null}
      {children}
    </span>
  )
}

export function StatusPill({ status, map }) {
  const meta = (map && map[status]) || { label: status, color: '#94a3b8' }
  return (
    <Badge color={meta.color} dot>
      {meta.label}
    </Badge>
  )
}

export function ProgressBar({ value = 0, color = 'rgb(var(--accent))', className = '', height = 6, track = 'rgba(var(--fg) / 0.08)' }) {
  const pct = Math.max(0, Math.min(100, value))
  return (
    <div className={`w-full overflow-hidden rounded-full ${className}`} style={{ height, background: track }}>
      <motion.div
        className="h-full rounded-full"
        style={{ background: `linear-gradient(90deg, ${color}99, ${color})` }}
        initial={false}
        animate={{ width: `${pct}%` }}
        transition={{ duration: 0.5, ease: 'easeOut' }}
      />
    </div>
  )
}

export function Stat({ label, value, hint, accent = 'rgb(var(--fg))' }) {
  return (
    <div className="rounded-lg border border-white/[0.06] bg-white/[0.015] px-3.5 py-3">
      <div className="text-[10.5px] font-medium uppercase tracking-[0.09em] text-slate-500">{label}</div>
      <div className="mt-1 font-mono text-[19px] font-semibold leading-none" style={{ color: accent }}>
        {value}
      </div>
      {hint ? <div className="mt-1.5 text-[11px] text-slate-500">{hint}</div> : null}
    </div>
  )
}

export function Empty({ title, body, action }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
      <div className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-white/[0.02]">
        <Icon name="layers" size={18} className="text-slate-500" />
      </div>
      <p className="text-[13px] font-medium text-slate-300">{title}</p>
      {body ? <p className="max-w-sm text-[12px] leading-relaxed text-slate-500">{body}</p> : null}
      {action}
    </div>
  )
}

export function Meter({ value = 0, max = 100, color = 'rgb(var(--accent))', height = 5 }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0
  return (
    <div className="w-full overflow-hidden rounded-full bg-white/[0.06]" style={{ height }}>
      <motion.div
        className="h-full rounded-full"
        style={{ background: color }}
        initial={false}
        animate={{ width: `${pct}%` }}
        transition={{ duration: 0.4 }}
      />
    </div>
  )
}

export function SectionLabel({ children }) {
  return <div className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-slate-500">{children}</div>
}
