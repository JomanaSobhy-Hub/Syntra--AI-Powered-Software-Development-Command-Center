# SYNTRA - Autonomous Software Command Center (backend)

> Part of the merged **SYNTRA** repo: this half lives in `backend/`. The root `README.md` starts both halves together (`npm run dev:live`); everything below also works from inside this folder on its own.

A CEO types a software project idea. A Project Manager agent turns it into
requirements and a task plan. Specialist agents (Coder, Tester, Security, Code
Reviewer, Documentation, Deployment) do the work, argue the key decision in an
AI Boardroom, and stop at CEO approval gates. Every step streams live to the
frontend over Server-Sent Events. The run ends with a delivery summary and the
list of artifacts it produced.

Node 18+ and Express. The model layer is OpenAI-compatible, so OpenAI, Gemini,
OpenRouter, Groq and a local Ollama all work by changing three env vars.

---

## Quick start (no API key needed)

```bash
npm install
npm start
```

That is it. With no `NEXUS_API_KEY` the server starts in **mock mode**: the same
run shape, the same streaming, the same approval gates, with content generated
locally from the CEO's idea. The whole app demos end to end offline.

```bash
curl -s http://localhost:4000/api/health
# {"ok":true,"mode":"mock","provider":"offline","model":"offline-planner", ...}
```

## Live mode (real model calls)

```bash
cp .env.example .env      # then edit .env
npm start
```

| Variable | Default | What it does |
| --- | --- | --- |
| `PORT` | `4000` | HTTP port. |
| `NEXUS_API_KEY` | empty | Empty means mock mode. Any key switches the server to live mode. |
| `NEXUS_BASE_URL` | `https://api.openai.com/v1` | Any OpenAI-compatible base URL. |
| `NEXUS_MODEL` | `gpt-4o-mini` | Model name sent with every call. |
| `NEXUS_MOCK_DELAY_MS` | `700` | Delay between simulated steps in mock mode. |
| `NEXUS_LOG_LIMIT` | `250` | Max log lines kept per run (ring buffer). |
| `NEXUS_REQUEST_TIMEOUT_MS` | `60000` | Per-call timeout. |
| `NEXUS_MAX_TOKENS` | `1200` | Max tokens per reply. |
| `NEXUS_DATA_DIR` | `./data` | Where run snapshots are written. |
| `NEXUS_CORS_ORIGIN` | `http://localhost:5173` | Extra allowed origin. The Vite dev server is always allowed. |

Provider recipes (set both `NEXUS_BASE_URL` and `NEXUS_MODEL`):

| Provider | `NEXUS_BASE_URL` | `NEXUS_MODEL` |
| --- | --- | --- |
| OpenAI | `https://api.openai.com/v1` | `gpt-4o-mini` |
| Google Gemini (OpenAI-compatible) | `https://generativelanguage.googleapis.com/v1beta/openai` | `gemini-2.0-flash` |
| OpenRouter | `https://openrouter.ai/api/v1` | `openai/gpt-4o-mini` |
| Groq | `https://api.groq.com/openai/v1` | `llama-3.3-70b-versatile` |
| Ollama (local, no key) | `http://127.0.0.1:11434/v1` | `llama3.1` |
| Claude via Anthropic's OpenAI-compatible endpoint | `https://api.anthropic.com/v1` | `claude-sonnet-4-5` |

The last row is Anthropic's own OpenAI SDK compatibility layer. It is listed
because the key she may already have could be a Claude key; it is not tested in
this repo, so try it and watch `/api/health` plus the first log lines.

For Ollama put any placeholder in `NEXUS_API_KEY` (for example `ollama`), because
the server only switches to live mode when a key is present.

`/api/health` reports which mode is active, so the frontend can show it.

---

## API

All responses are JSON. The stream is SSE. Every stream message carries the
**full run snapshot**, so the client only replaces its state.

### `GET /api/health`

```bash
curl -s http://localhost:4000/api/health
# {"ok":true,"mode":"live","provider":"openai","model":"gpt-4o-mini","runs":0,"streamClients":0}
```

### `POST /api/projects`

```bash
curl -s -X POST http://localhost:4000/api/projects \
  -H 'content-type: application/json' \
  -d '{"idea":"a library management system for a university, with borrowing and overdue fines"}'
# {"projectId":"proj_4fdc99ba35b3","run":{ ... }}
```

The orchestrator starts immediately and the response is the first snapshot.

### `GET /api/projects/:id`

```bash
curl -s http://localhost:4000/api/projects/proj_4fdc99ba35b3 | jq '.run.status, .run.progress, .run.metrics'
```

### `GET /api/projects/:id/stream`

```bash
curl -N http://localhost:4000/api/projects/proj_4fdc99ba35b3/stream
# data: {"type":"run","run":{ ... }}
# data: {"type":"log","run":{ ... }}
# : ping                      <- heartbeat every 15s
```

Event types: `run`, `phase`, `agent`, `task`, `log`, `boardroom`, `approval`,
`delivery`, `done`. The connection stays open with a `: ping` heartbeat every 15
seconds so proxies do not drop it. A client that connects late gets the current
snapshot immediately, plus a `done` event if the run already finished.

### `POST /api/projects/:id/approvals/:approvalId`

```bash
curl -s -X POST http://localhost:4000/api/projects/proj_4fdc99ba35b3/approvals/ap_architecture \
  -H 'content-type: application/json' \
  -d '{"decision":"approve","note":"go ahead"}'
# {"run":{ ... "status":"running" ... }}
```

`decision` is `approve` or `reject`, `note` is optional. `409` if the approval is
already decided, `404` if the project or approval does not exist.

### `POST /api/projects/:id/reset`

```bash
curl -s -X POST http://localhost:4000/api/projects/proj_4fdc99ba35b3/reset
```

Same project id, fresh run from the same idea, stream stays attached.

---

## The run object

```js
{
  id, idea, projectName, createdAt,
  status: 'running' | 'awaiting_approval' | 'delivered' | 'failed',
  phase: { key, label, index, total },
  progress: 0-100,
  agents: [{ id, name, role, status: 'idle'|'working'|'waiting'|'done', currentTask, contribution }],
  tasks:  [{ id, title, agentId, status: 'todo'|'in_progress'|'review'|'done'|'blocked', priority, phase }],
  logs:   [{ id, ts, agentId, level: 'info'|'warn'|'error'|'success', message }],
  boardroom: { topic, status, messages: [{ id, agentId, stance, text }], consensus, recommendation },
  approvals: [{ id, title, detail, risk, status: 'pending'|'approved'|'rejected', decidedAt, note }],
  artifacts: [{ id, name, type, status }],
  metrics: { tasksDone, tasksTotal, elapsedSec, agentsActive }
}
```

`contribution` is each agent's share of the run, 0-100, recomputed from the work
it finished and the log lines it wrote.

---

## How the orchestration works

The run is a cursor over an ordered list of steps (`src/orchestrator.js`):

```
intake -> requirements -> planning -> boardroom -> [gate: architecture]
       -> implementation (core) -> [gate: database migration] -> implementation (rest)
       -> testing -> security -> review -> documentation -> deployment
       -> [gate: release] -> delivery
```

* A **step** does work and returns. A **gate** raises an approval object, sets
  `status: 'awaiting_approval'` and returns, which pauses the loop. The decision
  moves the cursor past the gate and the loop continues.
* Because the cursor lives in the store, a run paused at a gate survives a
  server restart and resumes on the decision.
* **Each agent gets its own role system prompt** (`src/agents.js`) and is asked
  for one JSON object. `src/provider.js` validates it, and on a bad reply makes
  one repair retry (the model is told what was wrong), then falls back to the
  offline generator for that single step. A run never dies on a bad reply.
* The PM's requirements drive the task list, the task list drives the work, and
  the boardroom is a genuine exchange: the PM states a proposal, each specialist
  answers from its own role after reading the positions before it, and the PM
  records the consensus and the recommendation the CEO is asked to approve.
* **Rejections change the path.** Rejecting the architecture defers a task
  (`status: 'blocked'`) and the run continues on reduced scope. Rejecting the
  migration switches to an additive, reversible schema artifact. Rejecting the
  release delivers a staging build with the deploy artifact marked `blocked`.
* Testing adds a defect task assigned back to the Coder mid-run, so the task
  board moves for a real reason.
* Runs live in memory and are written to `data/runs.json` (debounced, atomic
  rename). Logs are a bounded ring buffer (`NEXUS_LOG_LIMIT`).

Phases: intake, requirements, planning, boardroom, implementation, testing,
security, review, documentation, deployment, delivery.

## Project layout

```
server.js                 express app, routes, SSE endpoint, CORS
src/config.js             env parsing, mode and provider detection
src/agents.js             the agent roster and their role system prompts
src/orchestrator.js       the step machine, gates, run state, all the phases
src/provider.js           OpenAI-compatible client, JSON extraction and repair retry
src/prompts.js            every prompt the agents receive
src/normalize.js          validation and repair of model output
src/mock.js               the offline planner (seeded, project-specific content)
src/store.js              in-memory runs plus atomic disk persistence
src/hub.js                SSE fan-out with heartbeats
test/e2e-mock.sh          end-to-end proof of the mock path with curl
test/check-stream.mjs     SSE contract validator
test/live-provider.mjs    live path against a stubbed OpenAI-compatible endpoint
```

## Tests

```bash
npm run test:mock     # 28 checks: mock run, gates, rejection, restart, resume, reset
npm test              # 26 checks: live path against a stub endpoint, plus provider-down fallback
```

`npm test` stands up a local OpenAI-compatible stub, so it proves the request
shape, the JSON parsing and the repair retry without any API key. It is not a
real model run, and it does not pretend to be one. A real run needs her key.

## Troubleshooting

* **`mode: mock` but I set a key.** `.env` is not read automatically. Export the
  variables (`export $(grep -v '^#' .env | xargs)`) or pass them inline:
  `NEXUS_API_KEY=sk-... npm start`.
* **Provider 401 / 403.** Wrong key for that base URL. Gemini and OpenRouter
  keys only work against their own base URL.
* **`provider responded 400 ... response_format`.** The server retries once
  without `response_format`. If it still fails, that model does not support JSON
  mode; the offline planner takes over for that step.
* **Frontend cannot connect.** Check `http://localhost:4000/api/health` and that
  the frontend points at port 4000. CORS allows `localhost:5173` and
  `127.0.0.1:5173` out of the box; add more with `NEXUS_CORS_ORIGIN`.
* **Port already in use.** `PORT=4001 npm start`.

---

## خلاصة بالعربي

1. فكّي الضغط وبعدين:
   ```bash
   cd syntra-backend
   npm install
   npm start
   ```
2. كده السيرفر شغال على `http://localhost:4000` من غير أي مفتاح. الوضع اسمه
   mock، وده معناه إن كل حاجة شغالة: المشروع بيتقسم لمهام، الـ agents بتشتغل،
   الـ Boardroom بيحصل، والموافقات بتوقف الشغل لحد ما توافقي، والرسائل بتوصل
   للـ frontend لايف. المحتوى بيتولد محليًا من فكرة المشروع.
3. لو معاكي مفتاح موديل: اعملي ملف `.env` من `.env.example` وحطي
   `NEXUS_API_KEY` و`NEXUS_BASE_URL` و`NEXUS_MODEL`، وبعدين شغّلي `npm start`
   تاني. افتحي `http://localhost:4000/api/health` ولو مكتوب `"mode":"live"`
   يبقى الموديل شغال فعلاً.
4. الـ frontend على بورت 5173 مسموح له بالـ CORS من غير أي إعداد.
5. للتأكد إن كل حاجة سليمة: `bash test/e2e-mock.sh` (بيشتغل بـ curl وبيفتح
   مشروع كامل ويوافق على كل بوابة ويوصل للتسليم).
6. لو الـ frontend مش لاقي السيرفر، اتأكدي إنه بيبعت على بورت 4000، وإن
   السيرفر لسه شغال في التيرمنال.
