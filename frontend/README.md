# SYNTRA — Autonomous Software Command Center

> Part of the merged **SYNTRA** repo: this half lives in `frontend/`. The root `README.md` starts both halves together (`npm run dev` or `npm run dev:live`); everything below also works from inside this folder on its own.

A frontend for a team of AI agents that takes one paragraph of natural language and runs a software
project end to end: requirements, architecture, a recorded boardroom debate, task planning,
implementation, testing, security review, code review, documentation, deployment preparation and a
delivery pack. Three moments stop the run and wait for the human: architecture, migration and
hardening, and the production release.

Built with **Vite + React 18 + JavaScript** (no TypeScript), **Tailwind CSS**, **React Router**,
**React Flow** for the agent graph and **Framer Motion** for transitions. Everything renders from a
single `run` object, so the same components work against the local simulator or a live backend.

---

## 1. Run it

```bash
npm install
npm run dev        # http://127.0.0.1:5173
npm run build      # production bundle in dist/
npm run preview    # serve the built bundle on http://127.0.0.1:4173
```

Node 18 or newer. No API keys, no database, no network calls in the default mode.

### التشغيل بالعربي

```bash
npm install
npm run dev
```

بعد كده افتحي الرابط اللي هيظهر في الترمنال، واكتبي فكرة المشروع في الخانة واضغطي **Start project**.
مفيش أي مفاتيح API ولا إنترنت مطلوب في الوضع الافتراضي، كل حاجة بتشتغل جوه المتصفح.

---

## 2. Demo walkthrough (about three minutes)

1. **Command Center.** Paste a brief or click one of the three examples, then **Start project**.
   The run opens on the intake phase and starts streaming events.
2. **Live Workflow.** The agent graph lights up as work is handed over. The phase rail shows where the
   run is; the overlays show the current phase and how many agents are working.
3. **Task Board.** Tasks appear with an owner, a priority and a phase, and move between columns as the
   agents work. Use the agent filter to show one agent's queue.
4. **Boardroom.** The architecture session plays out with each agent taking a position: a proposal, an
   objection, a condition, support. It ends in a consensus and a recommendation.
5. **Approvals.** The architecture gate is waiting. Approve it, or reject it and watch the run re-plan
   around separated services. A note can be attached to the decision.
6. **Continue.** Implementation, testing, security and review run on their own. The migration gate and
   then the release gate stop the run again. Rejecting the release halts the run without a delivery,
   which is a legitimate end state and is shown as such.
7. **Reports and Delivery.** Analytics for the run, then the delivery pack: artifacts, a readiness
   checklist derived from what actually happened, and the decision trail.

The run state survives a page refresh. **Restart** re-runs the same brief from intake; **New project**
clears it and returns to the Command Center.

---

## 3. Project structure

```
src/
  main.jsx                 entry point
  App.jsx                  routes (HashRouter)
  index.css                Tailwind layers and the design tokens
  services/
    nexusApi.js            THE only bridge to the engine (mock or live)
    mockEngine.js          local simulator: analysis, plan, ticker, snapshots
    runSchema.js           the run contract: phases, roster, create/normalise helpers
    random.js              seeded helpers, so the same brief gives the same run
  state/
    RunContext.jsx         holds the run, subscribes to the stream, exposes the actions
  components/              layout, panels, icons, agent avatars, theme tokens
  pages/
    CommandCenter.jsx      brief, start, active run summary
    LiveWorkflow.jsx       React Flow graph, phase rail, handoffs, agent load
    TaskBoard.jsx          five columns with owner, priority and phase
    Activity.jsx           filterable event stream with export
    Agents.jsx             agent cards: status, current task, contribution
    Boardroom.jsx          debate, positions, consensus, accept or override
    Approvals.jsx          pending gates, decision log, gate sequence
    Reports.jsx            workload, phases, severity mix, artifacts
    Delivery.jsx           delivery pack, readiness checklist, decision trail
```

Rule of the codebase: **no component and no store imports an engine module.** Everything goes through
`src/services/nexusApi.js`.

---

## 4. Two engine modes

Set the mode with an environment variable in `.env` or on the command line:

| Variable | Default | Meaning |
| --- | --- | --- |
| `VITE_NEXUS_API` | `mock` | `mock` runs the local simulator, `live` talks to the backend |
| `VITE_NEXUS_BASE_URL` | `http://localhost:4000` when live | Base URL of the backend |

```bash
# local simulation, no backend needed
npm run dev

# live backend
VITE_NEXUS_API=live VITE_NEXUS_BASE_URL=http://localhost:4000 npm run dev
```

`mock` emits exactly the same run object and the same event types as the live stream, so switching modes
changes nothing in the UI. The mock also writes its state to `localStorage`, which is what makes a
refresh survive and a demo recoverable.

### HTTP and SSE contract

| Method | Path | Body | Returns |
| --- | --- | --- | --- |
| GET | `/api/health` | | `{ ok, mode, provider, model }` |
| POST | `/api/projects` | `{ idea }` | `{ projectId, run }` |
| GET | `/api/projects/:id` | | `{ run }` |
| GET | `/api/projects/:id/stream` | | SSE, `data: {"type":"<event>","run":{...}}` |
| POST | `/api/projects/:id/approvals/:approvalId` | `{ decision, note? }` | `{ run }` |
| POST | `/api/projects/:id/reset` | | `{ run }` |

Stream event types: `run`, `phase`, `agent`, `task`, `log`, `boardroom`, `approval`, `delivery`, `done`.
Every message carries the full run, and the client simply replaces its state with it. The server sends a
snapshot on connect, another on `done`, and a `: ping` comment every 15 seconds; `EventSource` ignores
comments and reconnects on its own, so the client only reports an error when the stream is actually
closed.

### The run object

```js
{
  id, idea, projectName, createdAt,
  status: 'running' | 'awaiting_approval' | 'delivered' | 'failed',
  phase: { key, label, index, total },        // index is 0 based
  progress: 0,                                 // 0..100
  agents:    [{ id, name, role, status: 'idle'|'working'|'waiting'|'done', currentTask, contribution }],
  tasks:     [{ id, title, agentId, status: 'todo'|'in_progress'|'review'|'done'|'blocked', priority, phase }],
  logs:      [{ id, ts, agentId, level: 'info'|'warn'|'error'|'success', message }],
  boardroom: { topic, status: 'idle'|'debating'|'consensus',
               messages: [{ id, agentId, stance, text }], consensus, recommendation },
  approvals: [{ id, title, detail, risk, status: 'pending'|'approved'|'rejected', decidedAt, note }],
  artifacts: [{ id, name, type, status: 'ready'|'blocked' }],
  metrics:   { tasksDone, tasksTotal, elapsedSec, agentsActive }
}
```

Approval ids are fixed and fire once per run, in this order: `ap_architecture`, `ap_migration`,
`ap_release`. `runSchema.js` is the source of truth for all of the above and includes a
`normalizeRun()` used on anything that arrives over the wire.

---

## 5. What is real and what is simulated

Real: the orchestration state machine, the task graph, the phase progression, the approval gates and
their branches, the streaming activity log, the persisted run, the analytics and the readiness
checklist. Every number on screen is derived from the run object.

Simulated in mock mode: the agents themselves. The analysis of the brief is keyword based, the plan is a
deterministic timeline seeded from the brief, and no code is written or executed. In live mode the same
UI renders whatever the backend's agents actually do.
