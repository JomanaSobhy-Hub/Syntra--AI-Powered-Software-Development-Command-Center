/**
 * The one place the UI talks to the engine.
 *
 * Two implementations sit behind this module and nothing else may reach them:
 *
 *   mock  (default) the local simulator in ./mockEngine.js. No network, no keys.
 *   live            an HTTP + SSE client for the SYNTRA backend.
 *
 * Pick one with an environment variable at build or dev time:
 *
 *   VITE_NEXUS_API=mock      (default)
 *   VITE_NEXUS_API=live
 *   VITE_NEXUS_BASE_URL=http://localhost:4000   base URL for live mode (defaults to http://localhost:4000)
 *
 * Contract implemented by both:
 *   GET  /api/health                                  -> { ok, mode, provider }
 *   POST /api/projects                { idea }         -> { projectId, run }
 *   GET  /api/projects/:id                            -> { run }
 *   GET  /api/projects/:id/stream      SSE            -> data: {"type":"<event>","run":{...}}
 *   POST /api/projects/:id/approvals/:approvalId { decision, note? } -> { run }
 *   POST /api/projects/:id/reset                      -> { run }
 *   GET  /api/projects/:id/download    zip            -> the delivery pack (every artifact + README.md)
 *
 * Event types on the stream: run, phase, agent, task, log, boardroom, approval, delivery, done.
 */
import { mockApi } from './mockEngine.js'
import { normalizeRun } from './runSchema.js'

export const publicDemo = import.meta.env.VITE_NEXUS_PUBLIC_DEMO === '1'
const RAW_MODE = String(import.meta.env.VITE_NEXUS_API || 'mock').toLowerCase()
export const apiMode = RAW_MODE === 'live' ? 'live' : 'mock'
// An explicitly empty VITE_NEXUS_BASE_URL means "same origin": the backend serves
// this build itself, so every call goes to /api/... on the page's own host. Only an
// undefined value falls back to the local dev backend on port 4000.
const RAW_BASE = import.meta.env.VITE_NEXUS_BASE_URL
export const apiBaseUrl = String(
  RAW_BASE === undefined || RAW_BASE === null
    ? (RAW_MODE === 'live' ? 'http://localhost:4000' : '')
    : RAW_BASE,
).replace(/\/$/, '')

const url = (path) => `${apiBaseUrl}${path}`

async function request(path, options = {}) {
  const res = await fetch(url(path), {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  })
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(`${options.method || 'GET'} ${path} failed with ${res.status}${text ? ': ' + text.slice(0, 200) : ''}`)
  }
  return res.json()
}

const withRun = (payload) => ({ ...payload, run: normalizeRun(payload && payload.run) })

const slug = (value) =>
  String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'syntra'

// The server names the file; fall back to the project name if the header is hidden.
function filenameFrom(header) {
  if (!header) return ''
  const extended = /filename\*=UTF-8''([^;]+)/i.exec(header)
  if (extended) {
    try {
      return decodeURIComponent(extended[1].trim())
    } catch (err) {
      /* fall through to the plain form */
    }
  }
  const plain = /filename="?([^";]+)"?/i.exec(header)
  return plain ? plain[1].trim() : ''
}

const liveApi = {
  async health() {
    const body = await request('/api/health')
    return {
      ok: Boolean(body && body.ok),
      mode: (body && body.mode) || 'live',
      provider: (body && body.provider) || 'unknown',
      model: (body && body.model) || null,
    }
  },

  async createProject(idea) {
    const body = await request('/api/projects', { method: 'POST', body: JSON.stringify({ idea }) })
    return withRun(body)
  },

  async getProject(id) {
    return withRun(await request(`/api/projects/${encodeURIComponent(id)}`))
  },

  async listProjects() {
    const body = await request('/api/projects')
    return { projects: (body && body.projects) || [] }
  },

  streamProject(id, handlers = {}) {
    if (typeof EventSource === 'undefined') {
      if (handlers.onError) handlers.onError(new Error('This browser has no EventSource support.'))
      return () => {}
    }
    // The server sends a full snapshot on connect, again on 'done', and a ': ping'
    // heartbeat every 15s. EventSource ignores comment lines, so the heartbeat needs
    // no handling here, and it reconnects on its own after a drop.
    const source = new EventSource(url(`/api/projects/${encodeURIComponent(id)}/stream`))
    source.onopen = () => {
      if (handlers.onStatus) handlers.onStatus('open')
    }
    source.onmessage = (event) => {
      let payload
      try {
        payload = JSON.parse(event.data)
      } catch (err) {
        if (handlers.onError) handlers.onError(new Error('Malformed stream message.'))
        return
      }
      const run = normalizeRun(payload && payload.run)
      if (handlers.onEvent) handlers.onEvent({ type: payload.type || 'run', run })
      if (payload.type === 'done' && handlers.onDone) handlers.onDone(run)
    }
    source.onerror = () => {
      // readyState 0 means the browser is retrying on its own; only a closed stream is fatal.
      if (source.readyState === EventSource.CLOSED) {
        if (handlers.onError) handlers.onError(new Error('The run stream closed. Reload to reconnect.'))
      } else if (handlers.onStatus) {
        handlers.onStatus('reconnecting')
      }
    }
    return () => source.close()
  },

  async decideApproval(id, approvalId, payload = {}) {
    const body = await request(`/api/projects/${encodeURIComponent(id)}/approvals/${encodeURIComponent(approvalId)}`, {
      method: 'POST',
      body: JSON.stringify({ decision: payload.decision, note: payload.note }),
    })
    return withRun(body)
  },

  async resetProject(id) {
    return withRun(await request(`/api/projects/${encodeURIComponent(id)}/reset`, { method: 'POST' }))
  },
}

const impl = apiMode === 'live' ? liveApi : mockApi

export const nexusApi = {
  mode: apiMode,
  baseUrl: apiBaseUrl,
  health: () => impl.health(),
  createProject: (idea) => impl.createProject(idea),
  getProject: (id) => impl.getProject(id),
  listProjects: () => impl.listProjects(),
  streamProject: (id, handlers) => impl.streamProject(id, handlers),
  decideApproval: (id, approvalId, payload) => impl.decideApproval(id, approvalId, payload),
  resetProject: (id) => impl.resetProject(id),

  // The delivery pack: one zip with every artifact of the run plus a README.md.
  // Only the backend can build it, so the local simulator says so plainly.
  async downloadPack(id, run) {
    if (apiMode !== 'live') {
      throw new Error('The zip is built by the backend. Start the app with npm run dev:live, or open the deployed link.')
    }
    const res = await fetch(url(`/api/projects/${encodeURIComponent(id)}/download`))
    if (!res.ok) throw new Error(`The pack could not be built (HTTP ${res.status}).`)
    const blob = await res.blob()
    return {
      blob,
      filename: filenameFrom(res.headers.get('Content-Disposition')) || `syntra-${slug(run && run.projectName)}.zip`,
    }
  },
}

export default nexusApi
