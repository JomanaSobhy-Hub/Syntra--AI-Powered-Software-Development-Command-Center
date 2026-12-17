import { useEffect, useState } from 'react'
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout.jsx'
import Icon from './components/Icon.jsx'
import CommandCenter from './pages/CommandCenter.jsx'
import LiveWorkflow from './pages/LiveWorkflow.jsx'
import TaskBoard from './pages/TaskBoard.jsx'
import Activity from './pages/Activity.jsx'
import Agents from './pages/Agents.jsx'
import Boardroom from './pages/Boardroom.jsx'
import Approvals from './pages/Approvals.jsx'
import Reports from './pages/Reports.jsx'
import Delivery from './pages/Delivery.jsx'
import Profile from './pages/Profile.jsx'
import { ProfileProvider, useProfile } from './state/ProfileContext.jsx'
import { apiBaseUrl, publicDemo } from './services/nexusApi.js'

const AGENT_STRIP = [
  { name: 'Atlas', role: 'PM', color: '#38bdf8' },
  { name: 'Forge', role: 'Coder', color: '#a78bfa' },
  { name: 'Probe', role: 'Tester', color: '#34d399' },
  { name: 'Aegis', role: 'Security', color: '#f87171' },
  { name: 'Lint', role: 'Review', color: '#fbbf24' },
  { name: 'Scribe', role: 'Docs', color: '#22d3ee' },
  { name: 'Vector', role: 'Deploy', color: '#fb923c' },
]

function SignIn() {
  const { completeSignIn, profile, theme, setTheme } = useProfile()
  const [mode, setMode] = useState('signup')
  const [name, setName] = useState('')
  const [email, setEmail] = useState(profile.email || '')
  const [password, setPassword] = useState('')
  const needsName = mode === 'signup' || !profile.name
  const ready = email.trim().length > 3 && password.length >= 4 && (!needsName || name.trim().length > 0)

  const submit = (e) => {
    e.preventDefault()
    if (!ready) return
    const cleanName = name.trim() || profile.name || 'Guest'
    const cleanEmail = email.trim()
    completeSignIn({ name: cleanName, email: cleanEmail })
    // Best effort: record the account on the backend so the profile page can list
    // everyone who has signed up. The sign-in itself never waits for this.
    fetch(`${apiBaseUrl}/api/accounts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: cleanName, email: cleanEmail }),
    }).catch(() => {})
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-10">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <span className="aurora aurora-a" />
        <span className="aurora aurora-b" />
        <span className="aurora aurora-c" />
        <div className="grid-bg absolute inset-0 opacity-40" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_35%,rgb(var(--ink-950)/0.62)_88%)]" />
      </div>

      <div className="rise-in relative grid w-full max-w-[940px] overflow-hidden rounded-3xl border border-white/[0.12] bg-ink-900/60 shadow-[0_0_0_1px_rgb(var(--accent)/0.10),0_40px_140px_-40px_rgb(var(--accent)/0.35),0_40px_120px_-50px_rgba(0,0,0,0.9)] backdrop-blur-2xl lg:grid-cols-[1.05fr_0.95fr]">
        <div className="relative hidden flex-col justify-between gap-8 border-r border-white/[0.07] p-8 lg:flex">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-accent/40 bg-accent/10 font-mono text-[13px] font-bold text-accent shadow-glow">
                S
              </div>
              <div>
                <div className="text-[13px] font-semibold tracking-tight text-slate-100">
                  <span className="text-accent">SYN</span>TRA
                </div>
                <div className="text-[10px] uppercase tracking-[0.16em] text-slate-500">Command Center</div>
              </div>
            </div>

            <h1 className="mt-8 text-[30px] font-semibold leading-[1.15] tracking-tight text-slate-50">
              Hand a project idea to a team of agents.
            </h1>
            <p className="mt-3 max-w-[330px] text-[13px] leading-relaxed text-slate-400">
              One brief in, one delivered release out. Seven specialists plan, argue, build and review, and stop for
              your approval three times before anything critical.
            </p>

            <div className="mt-6 flex flex-wrap gap-2">
              {['7 agents', '3 approval gates', 'live stream'].map((chip) => (
                <span key={chip} className="chip border-white/10 bg-white/[0.03] text-slate-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                  {chip}
                </span>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center gap-2">
              {AGENT_STRIP.map((a, i) => (
                <span
                  key={a.name}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border font-mono text-[10px] font-bold"
                  style={{
                    color: a.color,
                    borderColor: `${a.color}44`,
                    backgroundColor: `${a.color}14`,
                    animation: `pulseSoft ${2.4 + i * 0.22}s ease-in-out infinite`,
                    animationDelay: `${i * 0.18}s`,
                  }}
                  title={`${a.name} · ${a.role}`}
                >
                  {a.name.slice(0, 2).toUpperCase()}
                </span>
              ))}
            </div>
            <div className="mt-2.5 text-[11px] text-slate-500">Seven agents, one owner per task.</div>
          </div>
        </div>

        <div className="p-7 sm:p-8">
          <div className="flex items-center gap-2.5 lg:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-accent/40 bg-accent/10 font-mono text-[12px] font-bold text-accent">
              S
            </div>
            <div className="text-[12.5px] font-semibold tracking-tight text-slate-100">
              <span className="text-accent">SYN</span>TRA
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-1 rounded-xl border border-white/[0.07] bg-white/[0.02] p-1 lg:mt-0">
            {[
              ['signin', 'Sign in'],
              ['signup', 'Create account'],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setMode(id)}
                className={`relative rounded-lg px-3 py-2 text-[12.5px] font-medium transition-all ${
                  mode === id
                    ? 'bg-accent/15 text-accent shadow-[inset_0_0_0_1px_rgb(var(--accent)/0.35)]'
                    : 'text-slate-400 hover:bg-white/[0.03] hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <p className="mt-3 text-[11.5px] leading-relaxed text-slate-500">
            {mode === 'signup'
              ? 'One time only. The account stays on this machine and the app remembers you next time.'
              : 'Pick up where you left off. Everything stays on this machine.'}
          </p>

          <form onSubmit={submit}>
            {needsName ? (
              <label className="mt-4 block">
                <span className="mb-1 block text-[11px] font-medium text-slate-500">Name</span>
                <input
                  className="field"
                  value={name}
                  autoFocus
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                />
              </label>
            ) : null}

            <label className={needsName ? 'mt-3 block' : 'mt-4 block'}>
              <span className="mb-1 block text-[11px] font-medium text-slate-500">Email</span>
              <input
                className="field"
                type="email"
                value={email}
                autoFocus={!needsName}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </label>

            <label className="mt-3 block">
              <span className="mb-1 block text-[11px] font-medium text-slate-500">Password</span>
              <input
                className="field"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 4 characters"
              />
            </label>

            <button
              type="submit"
              className="btn btn-primary relative mt-5 w-full overflow-hidden py-2.5 text-[13px] disabled:cursor-not-allowed disabled:opacity-40"
              disabled={!ready}
            >
              {ready ? <span className="sheen pointer-events-none absolute inset-0" /> : null}
              <span className="relative flex items-center gap-2">
                <Icon name="arrow" size={14} />
                {mode === 'signup' ? 'Create account and enter' : 'Sign in'}
              </span>
            </button>
          </form>

          <div className="mt-5 flex items-center justify-between">
            <span className="text-[10.5px] uppercase tracking-[0.14em] text-slate-600">Theme</span>
            <div className="flex items-center gap-1.5">
              {['midnight', 'violet', 'ember', 'forest', 'daylight'].map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTheme(id)}
                  aria-label={id}
                  className={`h-5 w-5 rounded-full border transition-transform hover:scale-110 ${
                    theme === id ? 'border-white/70' : 'border-white/15'
                  }`}
                  style={{
                    background:
                      id === 'midnight' ? '#38bdf8' : id === 'violet' ? '#a78bfa' : id === 'ember' ? '#fb923c' : id === 'forest' ? '#34d399' : '#0284c7',
                  }}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function SignedOut() {
  const { signIn, initials, profile, theme, setTheme } = useProfile()
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-[380px] rounded-2xl border border-white/[0.08] bg-ink-850/80 p-6 text-center shadow-panel backdrop-blur">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-accent/30 bg-accent/10 font-mono text-[15px] font-bold text-accent">
          S
        </div>
        <h1 className="mt-4 text-[17px] font-semibold tracking-tight text-slate-100">You are signed out</h1>
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-slate-500">
          The command center is closed on this machine. Your run, theme and profile are still here.
        </p>
        <div className="mt-4 flex items-center justify-center gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-accent/30 bg-accent/10 font-mono text-[12px] font-bold text-accent">
            {initials}
          </div>
          <div className="text-left">
            <div className="text-[12.5px] font-medium text-slate-200">{profile.name || 'Guest'}</div>
            <div className="text-[11px] text-slate-500">{profile.role} · {profile.team}</div>
          </div>
        </div>
        <button type="button" className="btn btn-primary mt-4 w-full py-2 text-[13px]" onClick={signIn}>
          <Icon name="play" size={14} />
          Sign back in
        </button>
        <div className="mt-3 flex items-center justify-center gap-1.5">
          {['midnight', 'violet', 'ember', 'forest', 'daylight'].map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => setTheme(id)}
              aria-label={id}
              className={`h-5 w-5 rounded-full border ${theme === id ? 'border-white/60' : 'border-white/10'}`}
              style={{
                background:
                  id === 'midnight' ? '#38bdf8' : id === 'violet' ? '#a78bfa' : id === 'ember' ? '#fb923c' : id === 'forest' ? '#34d399' : '#0284c7',
              }}
            />
          ))}
        </div>
      </div>
    </div>
  )
}

function GuestGate() {
  const { signIn } = useProfile()
  const [status, setStatus] = useState('loading')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const ctl = new AbortController()
    fetch(`${apiBaseUrl}/api/health`, { signal: ctl.signal, cache: 'no-store' })
      .then((res) => res.ok ? res.json() : null)
      .then((body) => setStatus(body?.demo === true && body?.mode === 'mock' ? 'ready' : 'unavailable'))
      .catch(() => { if (!ctl.signal.aborted) setStatus('unavailable') })
    return () => ctl.abort()
  }, [attempt])

  return (
    <main className="flex min-h-screen items-center justify-center px-5 py-12">
      <section className="w-full max-w-lg rounded-3xl border border-white/10 bg-ink-900 p-7 sm:p-10">
        <p className="font-mono text-sm font-semibold uppercase tracking-widest text-accent">Syntra · Command Center</p>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight text-slate-50">Try the workflow</h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-300">Start a sample project, follow the live progress, and approve three decisions. The AI outputs are simulated for this demo.</p>
        <p className="mt-3 text-sm leading-relaxed text-slate-400">No account needed. Use a sample idea, not private information. Your run is temporary.</p>
        {status === 'ready' ? (
          <button type="button" className="btn btn-primary mt-6 w-full px-4 py-2.5 text-sm" onClick={signIn}>Enter guest demo</button>
        ) : status === 'loading' ? (
          <p role="status" className="mt-6 text-sm text-slate-300">Checking that the demo is ready…</p>
        ) : (
          <>
            <p role="status" className="mt-6 text-sm text-slate-300">The demo is not ready yet.</p>
            <button type="button" className="btn btn-ghost mt-3 px-4 py-2.5" onClick={() => { setStatus('loading'); setAttempt(attempt + 1) }}>Try again</button>
          </>
        )}
      </section>
    </main>
  )
}

function Shell() {
  const { signedIn, hasProfile } = useProfile()
  if (publicDemo && !signedIn) return <GuestGate />
  if (!publicDemo && !hasProfile) return <SignIn />
  if (!signedIn) return <SignedOut />
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<CommandCenter />} />
        <Route path="workflow" element={<LiveWorkflow />} />
        <Route path="tasks" element={<TaskBoard />} />
        <Route path="activity" element={<Activity />} />
        <Route path="agents" element={<Agents />} />
        <Route path="boardroom" element={<Boardroom />} />
        <Route path="approvals" element={<Approvals />} />
        <Route path="reports" element={<Reports />} />
        <Route path="delivery" element={<Delivery />} />
        <Route path="profile" element={publicDemo ? <Navigate to="/" replace /> : <Profile />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

export default function App() {
  return (
    <ProfileProvider>
      <HashRouter>
        <Shell />
      </HashRouter>
    </ProfileProvider>
  )
}
