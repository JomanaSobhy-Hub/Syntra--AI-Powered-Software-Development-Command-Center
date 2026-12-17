import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import nexusApi, { publicDemo } from '../services/nexusApi.js'

/**
 * The only bridge between the UI and the engine. Components read the run from here
 * and call these actions; none of them import a service directly.
 */
const RunContext = createContext(null)
const PROJECT_KEY = 'syntra.ui.projectId'

export function RunProvider({ children }) {
  const [run, setRun] = useState(null)
  const [projectId, setProjectId] = useState(() => {
    if (publicDemo) return null
    try {
      return localStorage.getItem(PROJECT_KEY)
    } catch (err) {
      return null
    }
  })
  const [status, setStatus] = useState(projectId ? 'booting' : 'idle')
  const [recent, setRecent] = useState([])
  // One automatic reopen per session: after a refresh the last run comes back by
  // itself, but pressing "New project" must not be undone by that same effect.
  const [autoReopened, setAutoReopened] = useState(false)
  const [error, setError] = useState(null)
  const [engineInfo, setEngineInfo] = useState({ transport: nexusApi.mode, mode: nexusApi.mode, provider: null, model: null, baseUrl: nexusApi.baseUrl, ok: true })

  useEffect(() => {
    let alive = true
    nexusApi
      .health()
      .then((h) => {
        if (alive) setEngineInfo({ transport: nexusApi.mode, mode: h.mode, provider: h.provider, model: h.model || null, baseUrl: nexusApi.baseUrl, ok: h.ok })
      })
      .catch(() => {
        if (alive) setEngineInfo((prev) => ({ ...prev, ok: false }))
      })
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    let alive = true
    nexusApi
      .listProjects()
      .then((payload) => {
        if (alive) setRecent((payload && payload.projects) || [])
      })
      .catch(() => {
        /* a list failure must never block the app */
      })
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    if (autoReopened || projectId || status !== 'idle' || !recent.length) return
    const newest = recent[0]
    if (!newest || !newest.id) return
    setAutoReopened(true)
    try {
      if (!publicDemo) localStorage.setItem(PROJECT_KEY, newest.id)
    } catch (err) {
      /* ignore */
    }
    setProjectId(newest.id)
  }, [autoReopened, projectId, status, recent])

  useEffect(() => {
    if (!projectId) {
      setStatus('idle')
      return undefined
    }
    let alive = true
    setStatus((prev) => (prev === 'live' ? prev : 'booting'))
    nexusApi
      .getProject(projectId)
      .then((payload) => {
        if (!alive) return
        if (!payload || !payload.run) {
          try {
            if (!publicDemo) localStorage.removeItem(PROJECT_KEY)
          } catch (err) {
            /* ignore */
          }
          setProjectId(null)
          setRun(null)
          setStatus('idle')
          return
        }
        setRun(payload.run)
        setStatus('live')
      })
      .catch((err) => {
        if (!alive) return
        setError(err.message)
        setStatus('error')
      })
    return () => {
      alive = false
    }
  }, [projectId])

  useEffect(() => {
    if (!projectId || status !== 'live') return undefined
    const unsubscribe = nexusApi.streamProject(projectId, {
      onEvent: (event) => {
        if (event && event.run) setRun(event.run)
      },
      onError: (err) => setError(err.message),
    })
    return unsubscribe
  }, [projectId, status])

  const startProject = useCallback(async (idea) => {
    setError(null)
    const payload = await nexusApi.createProject(idea)
    try {
      if (!publicDemo) localStorage.setItem(PROJECT_KEY, payload.projectId)
    } catch (err) {
      /* ignore */
    }
    setRun(payload.run)
    setProjectId(payload.projectId)
    setStatus('live')
    return payload
  }, [])

  const decide = useCallback(
    async (approvalId, decision, note) => {
      if (!projectId) return
      const payload = await nexusApi.decideApproval(projectId, approvalId, { decision, note })
      if (payload && payload.run) setRun(payload.run)
    },
    [projectId],
  )

  const restartRun = useCallback(async () => {
    if (!projectId) return
    const payload = await nexusApi.resetProject(projectId)
    try {
      if (payload.projectId) if (!publicDemo) localStorage.setItem(PROJECT_KEY, payload.projectId)
    } catch (err) {
      /* ignore */
    }
    if (payload.run) setRun(payload.run)
    if (payload.projectId) setProjectId(payload.projectId)
    setStatus('live')
  }, [projectId])

  const newProject = useCallback(() => {
    try {
      if (!publicDemo) localStorage.removeItem(PROJECT_KEY)
    } catch (err) {
      /* ignore */
    }
    setAutoReopened(true)
    setRun(null)
    setProjectId(null)
    setStatus('idle')
    setError(null)
  }, [])

  const openRun = useCallback((id) => {
    if (!id) return
    try {
      if (!publicDemo) localStorage.setItem(PROJECT_KEY, id)
    } catch (err) {
      /* ignore */
    }
    setAutoReopened(true)
    setRun(null)
    setStatus('booting')
    setProjectId(id)
  }, [])

  const value = useMemo(() => {
    const approvals = run ? run.approvals : []
    const pending = approvals.filter((a) => a.status === 'pending')
    return {
      run,
      projectId,
      status,
      error,
      engineInfo,
      recent,
      startProject,
      decide,
      restartRun,
      newProject,
      openRun,
      pendingApprovals: pending,
      pendingApproval: pending[0] || null,
    }
  }, [run, projectId, status, error, engineInfo, recent, startProject, decide, restartRun, newProject, openRun])

  return <RunContext.Provider value={value}>{children}</RunContext.Provider>
}

export function useRun() {
  const ctx = useContext(RunContext)
  if (!ctx) throw new Error('useRun must be used inside RunProvider')
  return ctx
}
