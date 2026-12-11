import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import Icon from './Icon.jsx'
import { useRun } from '../state/RunContext.jsx'
import { RUN_STATUS } from './theme.js'
import { Badge, ProgressBar } from './ui.jsx'
import { useProfile } from '../state/ProfileContext.jsx'

const NAV = [
  { to: '/', label: 'Command Center', icon: 'command', end: true },
  { to: '/workflow', label: 'Live Workflow', icon: 'flow' },
  { to: '/tasks', label: 'Task Board', icon: 'board' },
  { to: '/activity', label: 'Activity', icon: 'activity' },
  { to: '/agents', label: 'Agents', icon: 'agents' },
  { to: '/boardroom', label: 'Boardroom', icon: 'gavel' },
  { to: '/approvals', label: 'Approvals', icon: 'check' },
  { to: '/reports', label: 'Reports', icon: 'chart' },
  { to: '/delivery', label: 'Delivery', icon: 'package' },
  { to: '/profile', label: 'Profile', icon: 'user' },
]

export default function Layout() {
  const { run, pendingApprovals, engineInfo, restartRun, newProject } = useRun()
  const { initials, profile } = useProfile()
  const navigate = useNavigate()
  const status = run ? RUN_STATUS[run.status] || RUN_STATUS.running : null

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 flex h-screen w-[68px] shrink-0 flex-col border-r border-white/[0.06] bg-ink-900/60 backdrop-blur md:w-[226px]">
        <div className="flex items-center gap-2.5 px-4 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-accent/30 bg-accent/10 font-mono text-[13px] font-bold text-accent">
            S
          </div>
          <div className="hidden md:block">
            <div className="text-[13px] font-semibold leading-tight tracking-tight text-slate-100">
              <span className="text-accent">SYN</span>TRA
            </div>
            <div className="text-[10px] uppercase tracking-[0.12em] text-slate-500">Command Center</div>
          </div>
        </div>

        <nav className="mt-1 flex flex-1 flex-col gap-0.5 overflow-y-auto px-2 pb-4">
          {NAV.map((item) => {
            const badge = item.to === '/approvals' && pendingApprovals.length ? pendingApprovals.length : null
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `nav-item ${isActive ? 'nav-item-active' : ''} ${isActive ? 'relative' : ''}`
                }
                title={item.label}
              >
                {({ isActive }) => (
                  <>
                    {isActive ? (
                      <span className="absolute left-0 top-1.5 h-[calc(100%-12px)] w-[2px] rounded-full bg-accent" />
                    ) : null}
                    <Icon name={item.icon} size={16} className={isActive ? 'text-accent' : ''} />
                    <span className="hidden md:inline">{item.label}</span>
                    {badge ? (
                      <span className="ml-auto hidden rounded-full bg-amber-400/15 px-1.5 py-[1px] font-mono text-[10px] text-amber-300 md:inline">
                        {badge}
                      </span>
                    ) : null}
                  </>
                )}
              </NavLink>
            )
          })}
        </nav>

        <div className="hidden border-t border-white/[0.06] px-3 py-3 md:block">
          <div className="flex items-center justify-between text-[10.5px] text-slate-500">
            <span>Engine</span>
            <Badge color={engineInfo.transport === 'live' ? '#34d399' : '#38bdf8'}>
              {engineInfo.transport === 'live' ? 'Live backend' : 'Local simulation'}
            </Badge>
          </div>
          <div className="mt-1.5 font-mono text-[10.5px] text-slate-600">{run ? run.id : 'no active run'}</div>
        </div>

        <NavLink
          to="/profile"
          className={({ isActive }) =>
            `mx-2 mb-2 flex items-center gap-2.5 rounded-lg border border-white/[0.06] px-2 py-2 transition-colors hover:border-accent/40 hover:bg-accent/[0.06] ${
              isActive ? 'border-accent/40 bg-accent/[0.08]' : ''
            }`
          }
          title="Your profile"
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-accent/30 bg-accent/10 font-mono text-[11px] font-bold text-accent">
            {initials}
          </span>
          <span className="hidden min-w-0 md:block">
            <span className="block truncate text-[12px] font-medium text-slate-200">{profile.name || 'Profile'}</span>
            <span className="block truncate text-[10px] text-slate-500">{profile.role}</span>
          </span>
        </NavLink>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 border-b border-white/[0.06] bg-ink-950/80 backdrop-blur">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 md:px-6">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="truncate text-[13.5px] font-semibold tracking-tight text-slate-100">
                  {run ? run.projectName : 'No project loaded'}
                </span>
                {status ? (
                  <span
                    className="chip"
                    style={{ color: status.color, borderColor: `${status.color}44`, backgroundColor: `${status.color}14` }}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${run.status === 'running' ? 'animate-pulseSoft' : ''}`}
                      style={{ backgroundColor: status.color }}
                    />
                    {status.label}
                  </span>
                ) : null}
              </div>
              <div className="mt-0.5 truncate text-[11px] text-slate-500">
                {run ? `${run.phase.label} · phase ${run.phase.index + 1} of ${run.phase.total}` : 'Describe an idea to open a run'}
              </div>
            </div>

            {run ? (
              <div className="flex w-[190px] items-center gap-2.5">
                <ProgressBar value={run.progress} height={5} color="#38bdf8" />
                <span className="w-9 shrink-0 text-right font-mono text-[11.5px] text-slate-400">{run.progress}%</span>
              </div>
            ) : null}

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                className="btn btn-ghost px-2.5 py-1.5 text-[11.5px]"
                onClick={async () => {
                  if (!run) return
                  await restartRun()
                  navigate('/workflow')
                }}
                disabled={!run}
                title="Restart the current run from the intake phase"
              >
                <Icon name="reset" size={14} />
                <span className="hidden sm:inline">Restart</span>
              </button>
              <button
                type="button"
                className="btn px-2.5 py-1.5 text-[11.5px]"
                onClick={() => {
                  newProject()
                  navigate('/')
                }}
                title="Start a new project"
              >
                <Icon name="plus" size={14} />
                <span className="hidden sm:inline">New project</span>
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-5 md:px-6 md:py-6">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
