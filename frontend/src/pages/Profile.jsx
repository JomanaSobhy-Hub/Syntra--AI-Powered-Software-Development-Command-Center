import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import PageHeader from '../components/PageHeader.jsx'
import Icon from '../components/Icon.jsx'
import { Badge, Panel, PanelHead, SectionLabel, Stat } from '../components/ui.jsx'
import { useRun } from '../state/RunContext.jsx'
import { apiBaseUrl } from '../services/nexusApi.js'
import { useProfile, THEMES } from '../state/ProfileContext.jsx'

const ROLES = ['CEO', 'Product lead', 'Engineer', 'Designer', 'Reviewer']

function ThemeCard({ option, active, onPick }) {
  return (
    <button
      type="button"
      onClick={() => onPick(option.id)}
      className={`group relative overflow-hidden rounded-xl border p-3 text-left transition-all ${
        active ? 'border-accent/60 shadow-glow' : 'border-white/[0.08] hover:border-white/[0.16]'
      }`}
      style={{ background: option.bg }}
      aria-pressed={active}
    >
      <div className="flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-full" style={{ background: option.accent }} />
        <span className="h-2.5 w-2.5 rounded-full opacity-60" style={{ background: option.fg }} />
        <span className="ml-auto font-mono text-[10px]" style={{ color: option.fg, opacity: 0.7 }}>
          {option.id}
        </span>
      </div>
      <div className="mt-3 h-6 rounded-md" style={{ background: option.accent, opacity: 0.9 }} />
      <div className="mt-1.5 space-y-1">
        <div className="h-1.5 w-3/4 rounded-full" style={{ background: option.fg, opacity: 0.35 }} />
        <div className="h-1.5 w-1/2 rounded-full" style={{ background: option.fg, opacity: 0.2 }} />
      </div>
      <div className="mt-3 flex items-center justify-between">
        <span className="text-[12px] font-semibold" style={{ color: option.fg }}>
          {option.label}
        </span>
        {active ? <Icon name="check" size={14} style={{ color: option.accent }} className="shrink-0" /> : null}
      </div>
      <div className="mt-0.5 text-[10.5px] leading-tight" style={{ color: option.fg, opacity: 0.55 }}>
        {option.hint}
      </div>
    </button>
  )
}

export default function Profile() {
  const { profile, setProfile, theme, setTheme, initials, signOut } = useProfile()
  const { run, engineInfo } = useRun()
  const navigate = useNavigate()
  const [confirming, setConfirming] = useState(false)
  const [accounts, setAccounts] = useState(null)

  useEffect(() => {
    let alive = true
    fetch(`${apiBaseUrl}/api/accounts`)
      .then((r) => (r.ok ? r.json() : { accounts: [] }))
      .then((body) => {
        if (alive) setAccounts(Array.isArray(body.accounts) ? body.accounts : [])
      })
      .catch(() => {
        if (alive) setAccounts([])
      })
    return () => {
      alive = false
    }
  }, [])

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Account"
        title="Your profile"
        description="Who is sitting in the CEO chair, how the command center looks, and the session you are signed in with."
        right={
          <button
            type="button"
            className="btn btn-ghost px-2.5 py-1.5 text-[11.5px]"
            onClick={() => navigate('/')}
          >
            <Icon name="arrow" size={14} />
            Back to the board
          </button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[1.15fr_1fr]">
        <Panel>
          <PanelHead title="Identity" subtitle="Everything here stays on this machine" icon="user" />
          <div className="space-y-4 p-4">
            <div className="flex items-center gap-3.5">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-accent/40 bg-accent/10 font-mono text-[18px] font-bold text-accent">
                {initials}
              </div>
              <div className="min-w-0">
                <div className="truncate text-[14px] font-semibold text-slate-100">{profile.name || 'Unnamed'}</div>
                <div className="mt-0.5 text-[11.5px] text-slate-500">
                  {profile.role} · {profile.team}
                </div>
              </div>
              <Badge color={engineInfo.transport === 'live' ? '#34d399' : '#38bdf8'} className="ml-auto">
                {engineInfo.transport === 'live' ? 'Live backend' : 'Local simulation'}
              </Badge>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-slate-500">Name</span>
                <input
                  className="field"
                  value={profile.name}
                  onChange={(e) => setProfile({ name: e.target.value })}
                  placeholder="Your name"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-slate-500">Email</span>
                <input
                  className="field"
                  value={profile.email}
                  onChange={(e) => setProfile({ email: e.target.value })}
                  placeholder="you@example.com"
                  type="email"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-slate-500">Role</span>
                <select className="field" value={profile.role} onChange={(e) => setProfile({ role: e.target.value })}>
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-slate-500">Team</span>
                <input
                  className="field"
                  value={profile.team}
                  onChange={(e) => setProfile({ team: e.target.value })}
                  placeholder="Product"
                />
              </label>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <Stat label="Runs" value={run ? 1 : 0} hint="in this session" />
              <Stat label="Theme" value={THEMES.find((t) => t.id === theme)?.label || 'Midnight'} />
              <Stat label="Engine" value={engineInfo.mode || 'mock'} hint={engineInfo.model || 'local planner'} />
            </div>
          </div>
        </Panel>

        <div className="space-y-4">
          <Panel>
            <PanelHead title="Appearance" subtitle="Applies everywhere, immediately" icon="spark" />
            <div className="p-4">
              <SectionLabel>Theme</SectionLabel>
              <div className="mt-2 grid grid-cols-2 gap-2.5">
                {THEMES.map((option) => (
                  <ThemeCard key={option.id} option={option} active={option.id === theme} onPick={setTheme} />
                ))}
              </div>
            </div>
          </Panel>

          <Panel>
            <PanelHead
              title="Registered accounts"
              subtitle="Everyone who has signed up on this backend"
              icon="agents"
              right={<Badge color="#94a3b8">{accounts ? accounts.length : 0}</Badge>}
            />
            {accounts === null ? (
              <p className="px-4 py-4 text-[11.5px] text-slate-500">Loading…</p>
            ) : accounts.length ? (
              <ul className="divide-y divide-white/[0.05]">
                {accounts.map((a) => (
                  <li key={a.id || a.email} className="flex items-center gap-2.5 px-4 py-2">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-accent/30 bg-accent/10 font-mono text-[9.5px] font-bold text-accent">
                      {String(a.name || '?')
                        .split(/\s+/)
                        .slice(0, 2)
                        .map((p) => p[0])
                        .join('')
                        .toUpperCase()}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[12px] text-slate-200">{a.name}</span>
                      <span className="block truncate text-[10.5px] text-slate-500">{a.email}</span>
                    </span>
                    <span className="ml-auto shrink-0 font-mono text-[10px] text-slate-600">
                      {a.createdAt ? new Date(a.createdAt).toLocaleDateString() : ''}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-4 py-4 text-[11.5px] text-slate-500">
                No accounts yet. Sign out and create one to see it here.
              </p>
            )}
          </Panel>

          <Panel>
            <PanelHead title="Session" subtitle="Signing out keeps your run on disk" icon="lock" />
            <div className="space-y-3 p-4">
              <p className="text-[12px] leading-relaxed text-slate-500">
                There is no account server in this build. Signing out ends the session on this machine and returns
                you to the signed-out screen; the run, the theme and this profile stay where they are.
              </p>
              {confirming ? (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    className="btn btn-danger px-3 py-1.5 text-[12px]"
                    onClick={() => {
                      setConfirming(false)
                      signOut()
                      navigate('/')
                    }}
                  >
                    <Icon name="logout" size={14} />
                    Yes, sign out
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost px-3 py-1.5 text-[12px]"
                    onClick={() => setConfirming(false)}
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="btn px-3 py-1.5 text-[12px]"
                  onClick={() => setConfirming(true)}
                >
                  <Icon name="logout" size={14} />
                  Sign out
                </button>
              )}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  )
}
