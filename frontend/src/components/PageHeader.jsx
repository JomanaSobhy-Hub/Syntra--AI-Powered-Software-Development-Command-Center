export default function PageHeader({ eyebrow, title, description, right }) {
  return (
    <div className="flex flex-col gap-3 border-b border-white/[0.06] pb-4 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        {eyebrow ? (
          <div className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-accent/80">{eyebrow}</div>
        ) : null}
        <h1 className="mt-1 text-[19px] font-semibold tracking-tight text-slate-100">{title}</h1>
        {description ? <p className="mt-1 max-w-2xl text-[12.5px] leading-relaxed text-slate-500">{description}</p> : null}
      </div>
      {right ? <div className="flex shrink-0 flex-wrap items-center gap-2">{right}</div> : null}
    </div>
  )
}
