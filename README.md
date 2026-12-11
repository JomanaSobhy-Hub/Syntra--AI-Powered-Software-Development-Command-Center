# 🚀 SYNTRA AI
### Autonomous Software Development Command Center

**From one idea to a complete software delivery workflow — powered by a team of seven AI agents.**

SYNTRA AI is an autonomous, multi-agent software development command center that transforms a natural-language project brief into a structured software delivery workflow.

Instead of working with a single AI assistant, SYNTRA orchestrates seven specialized agents that collaborate across requirements analysis, architecture discussions, task planning, implementation, testing, security review, code review, documentation, and deployment preparation.

The entire workflow is streamed live to an interactive dashboard, with three critical approval gates reserved for the CEO to maintain control over key decisions.

---

## ✨ Key Features

- 🤖 **Seven Specialized AI Agents** — Each agent has a dedicated role and responsibility.
- 🧠 **Multi-Agent Orchestration** — Agents collaborate through a structured development workflow.
- 🏛️ **Architecture Boardroom** — Agents discuss and evaluate architectural decisions.
- 📋 **Automated Task Planning** — Converts project requirements into an organized implementation plan.
- ⚡ **Live Workflow Streaming** — Tracks project progress through real-time updates.
- 🔐 **CEO Approval Gates** — Three human decision points for architecture, migration, and release.
- 🧪 **Testing & Security Review** — Dedicated stages for quality and security checks.
- 📦 **Delivery Preparation** — Organizes project artifacts and deployment readiness.
- 🔌 **Flexible LLM Integration** — Supports OpenAI-compatible APIs, including Gemini, OpenAI, OpenRouter, Groq, and Ollama.
- 🎭 **Mock Mode** — Run and explore the complete workflow without an API key.

---

## 🧠 Meet the AI Agent Team

| Agent | Name | Responsibility |
|---|---|---|
| Project Manager | Atlas | Requirements analysis and project planning |
| Coder | Forge | Software implementation |
| Tester | Probe | Testing and quality validation |
| Security | Aegis | Security review |
| Code Reviewer | Lint | Code quality and review |
| Documentation | Scribe | Technical documentation |
| Deployment | Vector | Deployment preparation |

Each agent operates with a specialized role and system prompt, contributing to a coordinated development process.

---

## 🔄 Development Workflow

SYNTRA follows a structured, multi-stage software development lifecycle.

| # | Development Stage |
|---|---|
| 01 | Intake |
| 02 | Requirements Analysis |
| 03 | Architecture & Boardroom |
| 04 | Task Planning |
| 05 | Implementation |
| 06 | Testing |
| 07 | Security Review |
| 08 | Code Review |
| 09 | Documentation |
| 10 | Deployment Preparation |
| 11 | Delivery |

### 👑 Human-in-the-Loop: CEO Approval Gates

SYNTRA combines autonomous execution with human decision-making.

The workflow pauses at three important checkpoints:

1. **Architecture Approval** — Approve or reject the proposed architecture.
2. **Migration Approval** — Review and decide on implementation migration.
3. **Release Approval** — Make the final release decision.

The CEO remains in control of these critical decisions while the agents handle the rest of the workflow.

---

## 🏗️ System Architecture

SYNTRA consists of two integrated components connected through a shared run contract.

```text
                 SYNTRA AI
                     |
          Natural Language Project Brief
                     |
              Project Workflow
                     |
        +------------+------------+
        |                         |
    FRONTEND                  BACKEND
   React + Vite             Node + Express
        |                         |
 Interactive UI             AI Orchestrator
        |                         |
 Run State & Events         Seven AI Agents
        |                         |
        +----------+--------------+
                   |
            HTTP + SSE API
                   |
           Live Workflow Updates
                   |
           CEO Approval Gates
                   |
             Final Delivery
```

### Frontend

- React 18
- JavaScript
- Vite
- React Router
- Framer Motion
- React Flow

The frontend renders the project run and communicates with the selected engine through a single API integration module:

`frontend/src/services/nexusApi.js`

### Backend

- Node.js
- Express.js
- JavaScript
- Server-Sent Events (SSE)
- Multi-Agent Orchestration
- OpenAI-Compatible Model APIs

The backend manages agent execution, approval gates, workflow state, live event streaming, and run persistence.

---

## 📁 Project Structure

```text
syntra/
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── services/
│   │   └── state/
│   └── package.json
│
├── backend/
│   ├── src/
│   │   ├── agents.js
│   │   ├── orchestrator.js
│   │   ├── provider.js
│   │   ├── prompts.js
│   │   └── store.js
│   ├── server.js
│   └── package.json
│
├── scripts/
│   ├── dev.mjs
│   └── check-contract.mjs
│
├── verify/
│
├── .env.example
├── .gitignore
├── Dockerfile
├── package.json
├── CHANGES.md
└── README.md
```

---

## ⚙️ Getting Started

Follow these steps to run SYNTRA locally.

### Prerequisites

- Node.js 18.17 or newer
- npm
- Git

No external database or API key is required for the mock workflow.

### 1. Clone the Repository

```bash
git clone https://github.com/JomanaSobhy-Hub/Syntra--AI-Powered-Software-Development-Command-Center.git
```

### 2. Navigate to the Project

```bash
cd Syntra--AI-Powered-Software-Development-Command-Center
```

### 3. Install Dependencies

```bash
npm run install:all
```

### 4. Start SYNTRA

**Option A — Frontend Mock Mode**

```bash
npm run dev
```

Runs the frontend with its local simulated engine.

**Option B — Full Backend Integration (Recommended)**

```bash
npm run dev:live
```

Starts both the Express backend and React frontend, with the UI connected to the backend through HTTP and Server-Sent Events.

### 5. Open the Application

Visit:

```text
http://localhost:5173
```

Enter your project idea and click **Start Project**.

---

## 🔑 Connecting a Real AI Model

SYNTRA supports any compatible OpenAI Chat Completions API endpoint.

To enable real model execution:

1. Copy the environment example:

```bash
cp backend/.env.example backend/.env
```

2. Open `backend/.env` and configure your provider:

```env
PORT=4000

NEXUS_API_KEY=your_api_key_here
NEXUS_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai
NEXUS_MODEL=gemini-3.8-flash
```

3. Restart the application:

```bash
npm run dev:live
```

### Supported Providers

| Provider | API Base URL |
|---|---|
| Google Gemini | `https://generativelanguage.googleapis.com/v1beta/openai` |
| OpenAI | `https://api.openai.com/v1` |
| OpenRouter | `https://openrouter.ai/api/v1` |
| Groq | `https://api.groq.com/openai/v1` |
| Ollama | `http://127.0.0.1:11434/v1` |

**Important:** Never commit your `.env` file or expose API keys in the repository.

Without a configured API key, the backend uses its local deterministic planner to execute the workflow.

---

## 🧰 Available Commands

| Command | Description |
|---|---|
| `npm run install:all` | Install frontend and backend dependencies |
| `npm run dev` | Start frontend in mock mode |
| `npm run dev:live` | Start frontend and backend together |
| `npm run dev:backend` | Start backend only |
| `npm run dev:frontend` | Start frontend only |
| `npm run build` | Build the frontend for production |
| `npm start` | Start backend in production mode |
| `npm run check` | Validate frontend/backend contract consistency |
| `npm run test:backend` | Run backend mock end-to-end tests |

---

## 🔌 API Overview

The backend exposes the following endpoints:

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | Check backend health and provider mode |
| POST | `/api/projects` | Create a project run |
| GET | `/api/projects/:id` | Retrieve project state |
| GET | `/api/projects/:id/stream` | Subscribe to live workflow updates |
| POST | `/api/projects/:id/approvals/:approvalId` | Submit CEO approval decision |
| POST | `/api/projects/:id/reset` | Reset a project run |

The streaming API uses Server-Sent Events (SSE). Every event carries a full run snapshot, allowing the frontend to stay synchronized with the backend.

---

## 🧪 Testing & Verification

SYNTRA includes automated checks to validate the integration between its frontend and backend.

The project has been verified with:

- `npm run check` — Validates shared phases, agent roster, workflow steps, and approval gates.
- `node verify/api-e2e.mjs` — Tests backend execution, SSE streaming, approvals, delivery, and reset behavior.
- `node verify/live-browser.mjs` — Exercises the complete live workflow through a browser.

The integration verification described in this project includes approximately 100 stream snapshots, 23 contract assertions, and 10 sampled UI consistency checks.

---

## ⚠️ Current Limitations

- Mock mode uses locally generated deterministic content rather than an actual LLM.
- The frontend mock engine and backend mock engine may produce different wording and artifact sets.
- Real model execution requires a valid API key and compatible provider configuration.
- Delivery readiness is calculated from the artifacts and decisions generated during each run.

---

## 🤝 Team Collaboration

SYNTRA is designed to support collaborative development.

To contribute:

1. Fork or clone the repository.
2. Create a feature branch.
3. Make your changes.
4. Run the available checks.
5. Submit a Pull Request.

```bash
git checkout -b feature/your-feature-name

git add .
git commit -m "Add: your feature description"

git push origin feature/your-feature-name
```

Never commit environment secrets, personal credentials, or local runtime data.

---

## 🎯 Project Vision

SYNTRA explores a new approach to software development: moving from isolated AI assistance toward coordinated, multi-agent engineering workflows.

By combining specialized AI agents, structured execution, real-time observability, and human approval checkpoints, SYNTRA aims to make complex software development workflows more organized, transparent, and collaborative.

**One idea. Seven agents. One coordinated development workflow.**

---

## 👩‍💻 Project

**SYNTRA AI — Autonomous Software Development Command Center**

Developed as a collaborative software engineering project.

**Built with:** React • Vite • Node.js • Express • JavaScript • AI Agents • SSE

**Repository:** [Syntra AI on GitHub](https://github.com/JomanaSobhy-Hub/Syntra--AI-Powered-Software-Development-Command-Center)
