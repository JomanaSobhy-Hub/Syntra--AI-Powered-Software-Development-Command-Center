# SYNTRA — Autonomous Software Command Center

One paragraph of natural language goes in. A team of seven AI agents takes it from there: the
Project Manager turns the brief into requirements and a task plan, the specialists argue the
architecture decision in a recorded boardroom, the work moves through implementation, testing,
security review, code review, documentation and deployment preparation, and the run stops three
times for a decision only the CEO can make. Every step streams live to the UI.

Two halves, one contract:

| | |
| --- | --- |
| `frontend/` | Vite + React 18 + JavaScript. Renders one `run` object. Talks to the engine through a single module, `src/services/nexusApi.js`, which is either the local simulator or an HTTP + SSE client for the backend. |
| `backend/` | Node + Express + JavaScript. A multi-agent orchestrator whose agents call a real model through any OpenAI-compatible API, streams full run snapshots over Server-Sent Events, and persists runs to disk. |

---

## 1. Quick start

Node 18.17 or newer. Nothing else is required.

```bash
npm run install:all      # installs backend/ and frontend/
npm run dev              # UI on http://localhost:5173, engine simulated in the browser
```

`npm run dev` starts the frontend only; the UI runs its own local engine, so the whole product
demos with no backend, no keys and no network.

```bash
npm run dev:live         # backend on :4000 + UI on :5173, UI streams from the backend
```

`npm run dev:live` starts both and points the UI at the backend. With no model key the backend
still runs a complete project: it generates the content itself and streams it over the real
HTTP + SSE path, so the integration is exercised end to end offline.

### التشغيل بالعربي

```bash
npm run install:all
npm run dev:live
```

بعد كده افتحي `http://localhost:5173`، اكتبي فكرة المشروع واضغطي **Start project**. المشروع بيشتغل
كامل من غير أي مفتاح: الـ backend بيولّد المحتوى بنفسه وبيبعت كل خطوة للواجهة لايف. لما تجيبي مفتاح
موديل، حطيه في سطر واحد في ملف `.env` زي ما هو مكتوب تحت، وبعدها نفس الأمر هيشغّل الـ agents على
الموديل الحقيقي من غير أي تغيير تاني في الكود.

### Commands

| Command | What it does |
| --- | --- |
| `npm run install:all` | Install both halves. |
| `npm run dev` | Frontend only, local engine (mock). |
| `npm run dev:live` | Backend + frontend, UI in live mode. |
| `npm run dev:backend` | Backend alone on `:4000` (`node --watch`). |
| `npm run dev:frontend` | Frontend alone on `:5173`. |
| `npm run build` | Production build of the frontend into `frontend/dist/`. |
| `npm start` | Backend in production mode (`node server.js`). |
| `npm run check` | Fails if the two halves' phase list or agent roster ever drift apart. |
| `npm run test:backend` | The backend's own mock end-to-end test. |

### Putting in a real model key

One line, no code changes:

```bash
cp .env.example .env
# then edit .env:
# NEXUS_API_KEY=sk-...
```

The backend talks to any OpenAI-compatible chat-completions endpoint. Change `NEXUS_BASE_URL` and
`NEXUS_MODEL` for Gemini, OpenRouter, Groq or a local Ollama — the table of values is in
`.env.example` and in `backend/README.md`. `/api/health` reports which mode is running.

---

## 2. What runs where

```
syntra/
├─ frontend/                 React UI. Own README: frontend/README.md
│  └─ src/services/nexusApi.js    the only module that touches an engine (mock or live)
├─ backend/                  Express API + orchestrator. Own README: backend/README.md
│  └─ src/orchestrator.js         the 15-step state machine, the three gates, the phase list
├─ scripts/dev.mjs           starts both halves, reads the root .env
├─ scripts/check-contract.mjs  proves the two halves still share one contract
├─ verify/                   the checks this merge was verified with
└─ .env.example              one file for both halves
```

`VITE_NEXUS_API` decides which engine the UI uses: `mock` (default) or `live`. `npm run dev:live`
sets it for you. Only `VITE_*` keys from the root `.env` reach the browser; the backend gets the rest.

---

## 3. The shared contract

### Phases, in order (one list, both halves)

| # | key | label |
| --- | --- | --- |
| 1 | `intake` | Intake |
| 2 | `requirements` | Requirements |
| 3 | `architecture` | Architecture |
| 4 | `planning` | Task Planning |
| 5 | `implementation` | Implementation |
| 6 | `testing` | Testing |
| 7 | `security` | Security Review |
| 8 | `review` | Code Review |
| 9 | `documentation` | Documentation |
| 10 | `deployment` | Deployment Prep |
| 11 | `delivery` | Delivery |

The boardroom is the Architecture phase: that is where the agents argue the architectural
decision, and where the first CEO gate fires. The task breakdown happens after the CEO has
decided, because the plan is built against the approved architecture.

### The team (one roster, both halves)

| id | name | role |
| --- | --- | --- |
| `pm` | Atlas | Project Manager |
| `coder` | Forge | Coder |
| `tester` | Probe | Tester |
| `security` | Aegis | Security |
| `reviewer` | Lint | Code Reviewer |
| `docs` | Scribe | Documentation |
| `deploy` | Vector | Deployment |

The backend sends each agent's role as its system prompt, so the display name and the voice match.

### Approval gates

Fixed ids, one firing each per run: `ap_architecture` (Architecture), `ap_migration`
(Implementation), `ap_release` (Deployment Prep). A gate pauses the run
(`status: 'awaiting_approval'`); the decision resumes it and changes the path.

### API

```
GET  /api/health                                   -> { ok, mode: 'live'|'mock', provider, model }
POST /api/projects              { idea }            -> { projectId, run }
GET  /api/projects/:id                              -> { run }
GET  /api/projects/:id/stream   (SSE)               -> data: {"type":"<event>","run":{...}}
POST /api/projects/:id/approvals/:approvalId  { decision: 'approve'|'reject', note? } -> { run }
POST /api/projects/:id/reset                        -> { run }
```

Every stream message carries the full run snapshot, so the client only replaces its state. Event
types: `run`, `phase`, `agent`, `task`, `log`, `boardroom`, `approval`, `delivery`, `done`, plus a
`: ping` comment every 15s so proxies keep the connection open. The run object itself is documented
at the top of `frontend/src/services/runSchema.js`.

---

## 4. How this was verified

Both halves were built separately against the same contract and had never run together. Two real
mismatches were found and fixed in the merge: the phase lists were ordered differently (the backend
had a `boardroom` phase where the frontend expected `architecture`, and it planned before the
architecture decision), and three agent display names differed (`Byte`/`Prism`/`Quill` against
`Forge`/`Lint`/`Scribe`).

What runs today, on the merged repo:

- `npm run check` — the phase list, the agent roster, every orchestrator step's phase, the three
  gate ids and the boardroom statuses all agree across both halves.
- `node verify/api-e2e.mjs` — starts the backend with no key, posts a brief, consumes the SSE
  stream like a browser, answers all three gates, and asserts 23 properties of the contract
  (phase key/index/label/total on every one of ~100 snapshots, agent names, gate order, delivered
  end state, artifacts, boardroom consensus, reset). All pass.
- `node verify/live-browser.mjs` (via `verify/run-live.sh`) — backend with no key on `:4000`,
  frontend with `VITE_NEXUS_API=live` on `:5173`, headless Chrome driving a full run: type a brief,
  Start project, all three gates approved from the Approvals page, page reloaded mid-run, delivered
  at 100%. The header badge, the phase overlay and the highlighted phase-rail card agreed with each
  other and with the backend at every phase sampled (10 checks), and there were no console errors
  and no uncaught page errors.

The screenshots in the handover come from that live run.

Known limits, stated plainly:

- With no key the backend's content is generated locally by a deterministic planner. It is
  project-specific and coherent, but it is not a model's writing. Set `NEXUS_API_KEY` for that.
- The frontend's own local engine (`VITE_NEXUS_API=mock`) tells its own version of the run: same
  contract, same phases, same gates, different wording and a slightly different artifact set.
- The UI's delivery readiness checklist is derived from artifacts and decisions in the run, so a
  run with fewer artifacts shows a lower score. Both engines now score 8/8 on a clean run.
