// The SYNTRA orchestrator.
//
// A run is a cursor over an ordered list of steps. Plain steps do work and
// return; gate steps raise a CEO approval and stop. A decision moves the cursor
// past the gate and the loop continues. Because the cursor lives in the store,
// a run paused at an approval survives a server restart.
import { AGENTS, AGENT_MAP, SPECIALISTS, agentName } from './agents.js';
import { clampInt, sleep, trim, uid } from './util.js';
import * as mock from './mock.js';
import * as prompts from './prompts.js';
import * as normalize from './normalize.js';

// Artifact bodies are files, so line breaks have to survive. trim() is written
// for log lines and collapses whitespace, which would flatten a file into one line.
function clampBlock(text, max) {
  const s = String(text ?? '').replace(/\r\n/g, '\n').trim();
  return s.length > max ? s.slice(0, max) : s;
}

export const PHASES = [
  // One list of 11 phases, in the order a real run moves through them. This array
  // is mirrored by PHASES in frontend/src/services/runSchema.js: same keys, same
  // labels, same order. `npm run check` at the repo root fails if they drift.
  { key: 'intake', label: 'Intake' },
  { key: 'requirements', label: 'Requirements' },
  { key: 'architecture', label: 'Architecture' },
  { key: 'planning', label: 'Task Planning' },
  { key: 'implementation', label: 'Implementation' },
  { key: 'testing', label: 'Testing' },
  { key: 'security', label: 'Security Review' },
  { key: 'review', label: 'Code Review' },
  { key: 'documentation', label: 'Documentation' },
  { key: 'deployment', label: 'Deployment Prep' },
  { key: 'delivery', label: 'Delivery' }
];

const PHASE_AT = Object.fromEntries(PHASES.map((p, i) => [p.key, i]));
const BOARD_PARTICIPANTS = ['coder', 'tester', 'security', 'reviewer', 'deploy'];
const PRIORITY_RANK = { high: 0, medium: 1, low: 2 };

export function newRun(idea) {
  const now = new Date().toISOString();
  return {
    id: uid('proj'),
    idea,
    projectName: '',
    createdAt: now,
    status: 'running',
    phase: { key: PHASES[0].key, label: PHASES[0].label, index: 0, total: PHASES.length },
    progress: 0,
    agents: AGENTS.map((a) => ({
      id: a.id,
      name: a.name,
      role: a.role,
      status: 'idle',
      currentTask: '',
      contribution: 0
    })),
    tasks: [],
    logs: [],
    boardroom: { topic: '', status: 'idle', messages: [], consensus: '', recommendation: '' },
    approvals: [],
    artifacts: [],
    metrics: { tasksDone: 0, tasksTotal: 0, elapsedSec: 0, agentsActive: 0 }
  };
}

export class Orchestrator {
  constructor({ store, hub, llm, config }) {
    this.store = store;
    this.hub = hub;
    this.llm = llm;
    this.config = config;
  }

  // ---------------------------------------------------------------- lifecycle

  start(idea) {
    const run = newRun(idea);
    const rec = { run, cursor: 0, updatedAt: Date.now(), internal: {}, looping: false };
    this.store.put(rec);
    if (this.llm.live) {
      this._log(rec, 'pm', 'info', `Live mode: ${this.config.model} via ${this.config.provider}.`);
    } else {
      this._log(rec, 'pm', 'info', 'No NEXUS_API_KEY set: running in mock mode, content generated locally.');
    }
    this.hub.broadcast(run.id, 'run', run);
    this.advance(run.id).catch((err) => this._fail(rec, err));
    return run;
  }

  reset(runId) {
    const rec = this.store.get(runId);
    if (!rec) return { ok: false, code: 404, error: 'project not found' };
    const idea = rec.run.idea;
    rec.abandoned = true;
    const fresh = newRun(idea);
    fresh.id = rec.run.id;
    const next = { run: fresh, cursor: 0, updatedAt: Date.now(), internal: {}, looping: false };
    this.store.put(next);
    this._log(next, 'pm', 'info', 'Run reset by the CEO. Starting from the idea again.');
    this.advance(fresh.id).catch((err) => this._fail(next, err));
    return { ok: true, run: fresh };
  }

  decide(runId, approvalId, decision, note = '') {
    const rec = this.store.get(runId);
    if (!rec) return { ok: false, code: 404, error: 'project not found' };
    const run = rec.run;
    const approval = run.approvals.find((a) => a.id === approvalId);
    if (!approval) return { ok: false, code: 404, error: 'approval not found' };
    if (approval.status !== 'pending') {
      return { ok: false, code: 409, error: `approval is already ${approval.status}` };
    }
    approval.status = decision === 'reject' ? 'rejected' : 'approved';
    approval.decidedAt = new Date().toISOString();
    approval.note = trim(note, 300);
    run.status = 'running';
    this._log(
      rec,
      'pm',
      approval.status === 'approved' ? 'success' : 'warn',
      `CEO ${approval.status}: "${approval.title}"${approval.note ? ` - note: ${approval.note}` : ''}`
    );
    this._emit(rec, 'approval');
    this.advance(runId).catch((err) => this._fail(rec, err));
    return { ok: true, run };
  }

  recover() {
    const loaded = this.store.load();
    let interrupted = 0;
    for (const rec of this.store.all()) {
      if (rec.run.status === 'running') {
        rec.run.status = 'failed';
        this._log(rec, 'pm', 'error', 'The server restarted while this run was in flight. Reset the project to run it again.');
        interrupted += 1;
      }
    }
    if (interrupted) this.store.flush();
    return { loaded, interrupted };
  }

  async advance(runId) {
    const rec = this.store.get(runId);
    if (!rec || rec.looping) return;
    rec.looping = true;
    try {
      while (rec.cursor < STEPS.length) {
        if (rec.abandoned) return;
        const step = STEPS[rec.cursor];
        if (step.phase && rec.run.phase.key !== step.phase) this._setPhase(rec, step.phase);

        if (step.kind === 'gate') {
          rec.run.status = 'awaiting_approval';
          const approval = this._gate(rec, step.approval(rec));
          if (approval.status === 'pending') {
            this._log(rec, 'pm', 'warn', `Waiting for CEO decision: ${approval.title}`);
            this._emit(rec, 'approval');
            return;
          }
          rec.run.status = 'running';
        } else {
          await step.run(this, rec);
        }
        rec.cursor += 1;
        this.store.put(rec);
      }
      this._finish(rec);
    } catch (err) {
      this._fail(rec, err);
    } finally {
      rec.looping = false;
    }
  }

  // ------------------------------------------------------------------ helpers

  _emit(rec, type = 'run') {
    if (rec.abandoned) return;
    const run = rec.run;
    run.metrics.tasksDone = run.tasks.filter((t) => t.status === 'done').length;
    run.metrics.tasksTotal = run.tasks.length;
    run.metrics.agentsActive = run.agents.filter((a) => a.status === 'working').length;
    run.metrics.elapsedSec = Math.max(0, Math.round((Date.now() - Date.parse(run.createdAt)) / 1000));
    this._contributions(run);

    const index = PHASE_AT[run.phase.key] ?? 0;
    const span = 100 / PHASES.length;
    const ratio = run.tasks.length ? run.metrics.tasksDone / run.tasks.length : 0;
    let progress = index * span + span * (0.25 + 0.6 * ratio);
    if (run.status === 'delivered') progress = 100;
    run.progress = clampInt(Math.max(run.progress, Math.round(progress)), 0, 100, 0);

    this.hub.broadcast(run.id, type, run);
    this.store.put(rec);
  }

  _contributions(run) {
    const scores = run.agents.map((a) => {
      const done = run.tasks.filter((t) => t.agentId === a.id && t.status === 'done').length;
      const logs = run.logs.filter((l) => l.agentId === a.id).length;
      return { id: a.id, score: done * 3 + logs };
    });
    const total = scores.reduce((sum, s) => sum + s.score, 0) || 1;
    for (const s of scores) {
      const agent = run.agents.find((a) => a.id === s.id);
      if (agent) agent.contribution = Math.round((s.score / total) * 100);
    }
  }

  _log(rec, agentId, level, message) {
    const run = rec.run;
    run.logs.push({
      id: uid('log'),
      ts: new Date().toISOString(),
      agentId,
      level,
      message: trim(message, 600)
    });
    if (run.logs.length > this.config.logLimit) {
      run.logs.splice(0, run.logs.length - this.config.logLimit);
    }
    this._emit(rec, 'log');
  }

  _agent(rec, id, patch) {
    const agent = rec.run.agents.find((a) => a.id === id);
    if (!agent) return;
    Object.assign(agent, patch);
    this._emit(rec, 'agent');
  }

  _setPhase(rec, key) {
    const index = PHASE_AT[key];
    if (index === undefined) return;
    rec.run.phase = { key, label: PHASES[index].label, index, total: PHASES.length };
    this._emit(rec, 'phase');
  }

  _addTask(rec, task) {
    const created = {
      id: uid('task'),
      title: trim(task.title, 160),
      agentId: task.agentId,
      status: 'todo',
      priority: task.priority || 'medium',
      phase: task.phase || 'implementation'
    };
    rec.run.tasks.push(created);
    this._emit(rec, 'task');
    return created;
  }

  _setTask(rec, id, patch) {
    const task = rec.run.tasks.find((t) => t.id === id);
    if (!task) return null;
    Object.assign(task, patch);
    this._emit(rec, 'task');
    return task;
  }

  _addArtifact(rec, artifact) {
    const run = rec.run;
    if (run.artifacts.some((a) => a.name === artifact.name)) return null;
    const created = {
      id: uid('art'),
      name: trim(artifact.name, 120),
      type: artifact.type || 'code',
      status: artifact.status || 'ready',
      content: clampBlock(artifact.content, 4000)
    };
    run.artifacts.push(created);
    this._emit(rec, 'delivery');
    return created;
  }

  _setArtifact(rec, id, patch) {
    const artifact = rec.run.artifacts.find((a) => a.id === id);
    if (!artifact) return;
    Object.assign(artifact, patch);
    this._emit(rec, 'delivery');
  }

  _gate(rec, definition) {
    const run = rec.run;
    let approval = run.approvals.find((a) => a.id === definition.id);
    if (!approval) {
      approval = {
        id: definition.id,
        title: definition.title,
        detail: definition.detail,
        risk: definition.risk || 'medium',
        status: 'pending',
        decidedAt: null,
        note: ''
      };
      run.approvals.push(approval);
      this._emit(rec, 'approval');
    }
    return approval;
  }

  _approvalStatus(rec, id) {
    return rec.run.approvals.find((a) => a.id === id)?.status || 'none';
  }

  async _pause(rec, ms) {
    const delay = ms ?? this.config.mockDelayMs;
    if (this.llm.live) {
      if (delay > 0) await sleep(Math.min(delay, 150));
    } else if (delay > 0) {
      await sleep(delay);
    }
  }

  _noteSource(rec, agentId, res) {
    if (res.source === 'live') {
      rec.internal.liveCalls = (rec.internal.liveCalls || 0) + 1;
      return;
    }
    if (res.source === 'mock-fallback' && !rec.internal.warnedFallback) {
      rec.internal.warnedFallback = true;
      this._log(rec, agentId, 'warn', `Model call failed (${trim(res.error, 140)}). Falling back to the offline planner so the run keeps going.`);
    }
  }

  async _work(rec, agentId, task) {
    const run = rec.run;
    const res = await this.llm.json({
      system: AGENT_MAP[agentId].system,
      user: prompts.workPrompt(run.projectName, rec.internal.summary || '', task, rec.internal.requirements || []),
      fallback: () => mock.work(agentId, task.title, run.projectName, `${run.id}|${task.id}`)
    });
    this._noteSource(rec, agentId, res);
    return normalize.normalizeWork(res.value, agentId, task);
  }

  _finish(rec) {
    const run = rec.run;
    run.status = 'delivered';
    run.phase = { key: 'delivery', label: PHASES[PHASE_AT.delivery].label, index: PHASE_AT.delivery, total: PHASES.length };
    for (const agent of run.agents) {
      agent.status = 'done';
      agent.currentTask = agent.id === 'pm' ? 'Run complete' : 'Work delivered';
    }
    this._log(rec, 'pm', 'success', `Run complete: ${run.projectName} delivered with ${run.artifacts.length} artifacts across ${run.tasks.length} tasks.`);
    this._emit(rec, 'delivery');
    this._emit(rec, 'done');
  }

  _fail(rec, err) {
    const run = rec.run;
    run.status = 'failed';
    this._log(rec, 'pm', 'error', `Run failed: ${trim(err?.message || String(err), 400)}`);
    this._emit(rec, 'run');
    this._emit(rec, 'done');
  }
}

// ---------------------------------------------------------------------- steps

const STEPS = [
  {
    id: 'intake',
    phase: 'intake',
    async run(o, rec) {
      const run = rec.run;
      o._agent(rec, 'pm', { status: 'working', currentTask: 'Reading the project idea' });
      o._log(rec, 'pm', 'info', `Brief received: "${trim(run.idea, 200)}"`);
      await o._pause(rec);
      const res = await o.llm.json({
        system: AGENT_MAP.pm.system,
        user: prompts.intakePrompt(run.idea),
        fallback: () => mock.analysis(run.idea, run.id)
      });
      o._noteSource(rec, 'pm', res);
      const analysis = normalize.normalizeAnalysis(res.value, run.idea, run.id);
      run.projectName = analysis.projectName;
      rec.internal.summary = analysis.summary;
      o._log(rec, 'pm', 'success', `Scope named "${analysis.projectName}". ${analysis.summary}`);
      o._agent(rec, 'pm', { currentTask: 'Writing requirements' });
      await o._pause(rec);
    }
  },
  {
    id: 'requirements',
    phase: 'requirements',
    async run(o, rec) {
      const run = rec.run;
      o._log(rec, 'pm', 'info', 'Turning the idea into testable requirements.');
      const res = await o.llm.json({
        system: AGENT_MAP.pm.system,
        user: prompts.requirementsPrompt(run.projectName, rec.internal.summary || '', run.idea),
        fallback: () => mock.requirements(run.idea, run.projectName, run.id)
      });
      o._noteSource(rec, 'pm', res);
      const parsed = normalize.normalizeRequirements(res.value, run.idea, run.projectName, run.id);
      rec.internal.requirements = parsed.requirements;
      rec.internal.risks = parsed.risks;
      for (const req of parsed.requirements) {
        o._log(rec, 'pm', 'info', `${req.id} [${req.priority}] ${req.title}`);
        await o._pause(rec, Math.round(o.config.mockDelayMs * 0.35));
      }
      o._log(rec, 'pm', 'success', `${parsed.requirements.length} requirements accepted with acceptance criteria.`);
      o._addArtifact(rec, {
        name: 'docs/REQUIREMENTS.md',
        type: 'doc',
        content: [
          `# Requirements - ${run.projectName}`,
          '',
          `Brief: ${run.idea}`,
          '',
          '## In scope',
          ...parsed.requirements.map((r) => `- **${r.id} [${r.priority}] ${r.title}**${r.detail ? ` - ${r.detail}` : ''}`),
          '',
          '## Risks',
          ...(parsed.risks.length ? parsed.risks.map((r) => `- ${r}`) : ['- none recorded']),
          '',
          '## Acceptance',
          'Every item above needs a test before the release gate.'
        ].join('\n')
      });
      if (parsed.risks.length) o._log(rec, 'pm', 'warn', `Top risk: ${parsed.risks[0]}`);
      await o._pause(rec);
    }
  },
  {
    id: 'boardroom',
    phase: 'architecture',
    async run(o, rec) {
      const run = rec.run;
      const requirements = rec.internal.requirements || [];
      const opening = await o.llm.json({
        system: AGENT_MAP.pm.system,
        user: prompts.proposalPrompt(run.projectName, rec.internal.summary || '', requirements),
        fallback: () => mock.proposal(run.projectName)
      });
      o._noteSource(rec, 'pm', opening);
      const proposal = normalize.normalizeProposal(opening.value, run.projectName);
      o._agent(rec, 'pm', { status: 'working', currentTask: 'Chairing the boardroom' });
      run.boardroom = {
        topic: proposal.topic,
        status: 'debating',
        messages: [],
        consensus: '',
        recommendation: ''
      };
      o._log(rec, 'pm', 'info', `Boardroom opened: ${proposal.topic}`);
      o._emit(rec, 'boardroom');

      for (const id of BOARD_PARTICIPANTS) {
        o._agent(rec, id, { status: 'working', currentTask: `Boardroom: ${proposal.topic}` });
        await o._pause(rec);
        const res = await o.llm.json({
          system: AGENT_MAP[id].system,
          user: prompts.positionPrompt(AGENT_MAP[id].role, run.projectName, proposal.topic, proposal.proposal, run.boardroom.messages),
          fallback: () => mock.position(id, proposal.topic, proposal.proposal, run.projectName, run.id)
        });
        o._noteSource(rec, id, res);
        const position = normalize.normalizePosition(res.value, id, proposal.topic, proposal.proposal, run.projectName, run.id);
        run.boardroom.messages.push({
          id: uid('msg'),
          agentId: id,
          stance: position.stance,
          text: position.text
        });
        o._log(rec, id, position.stance === 'support' ? 'info' : 'warn', `${agentName(id)} (${position.stance}): ${position.text}`);
        o._emit(rec, 'boardroom');
      }

      const closing = await o.llm.json({
        system: AGENT_MAP.pm.system,
        user: prompts.consensusPrompt(run.projectName, proposal.topic, run.boardroom.messages),
        fallback: () => mock.consensus(run.projectName)
      });
      o._noteSource(rec, 'pm', closing);
      const consensus = normalize.normalizeConsensus(closing.value, run.projectName);
      run.boardroom.consensus = consensus.consensus;
      run.boardroom.recommendation = consensus.recommendation;
      run.boardroom.status = 'consensus';
      o._log(rec, 'pm', 'success', `Consensus: ${consensus.consensus}`);
      for (const id of BOARD_PARTICIPANTS) {
        o._agent(rec, id, { status: 'waiting', currentTask: 'Waiting for the CEO' });
      }
      o._emit(rec, 'boardroom');
      await o._pause(rec);
    }
  },
  {
    id: 'gate-architecture',
    kind: 'gate',
    phase: 'architecture',
    approval: (rec) => ({
      id: 'ap_architecture',
      title: 'Approve the architecture and first-release scope',
      detail: rec.run.boardroom.recommendation || 'Approve the board consensus so implementation can start.',
      risk: 'medium'
    })
  },
  {
    id: 'planning',
    phase: 'planning',
    async run(o, rec) {
      const run = rec.run;
      const requirements = rec.internal.requirements || mock.requirements(run.idea, run.projectName, run.id).requirements;
      o._agent(rec, 'pm', { status: 'working', currentTask: 'Breaking requirements into tasks' });
      o._log(rec, 'pm', 'info', 'Breaking the requirements into tasks and assigning them.');
      const res = await o.llm.json({
        system: AGENT_MAP.pm.system,
        user: prompts.planningPrompt(run.projectName, requirements, SPECIALISTS),
        fallback: () => ({ tasks: mock.tasks(run.projectName, requirements) })
      });
      o._noteSource(rec, 'pm', res);
      const tasks = normalize.normalizeTasks(res.value, run.projectName, requirements);
      for (const task of tasks) o._addTask(rec, task);
      for (const id of SPECIALISTS) {
        const mine = run.tasks.filter((t) => t.agentId === id).length;
        o._agent(rec, id, { status: 'waiting', currentTask: `${mine} task(s) queued` });
        await o._pause(rec, 80);
      }
      o._log(rec, 'pm', 'success', `Plan ready: ${run.tasks.length} tasks across ${new Set(run.tasks.map((t) => t.agentId)).size} agents.`);
      await o._pause(rec);
    }
  },
  {
    id: 'implementation-core',
    phase: 'implementation',
    async run(o, rec) {
      const run = rec.run;
      if (o._approvalStatus(rec, 'ap_architecture') === 'rejected') {
        const candidates = run.tasks
          .filter((t) => t.agentId === 'coder' && t.status === 'todo')
          .sort((a, b) => (PRIORITY_RANK[b.priority] ?? 1) - (PRIORITY_RANK[a.priority] ?? 1));
        const deferred = candidates[0];
        if (deferred) {
          o._setTask(rec, deferred.id, { status: 'blocked' });
          rec.internal.scopeReduced = true;
          o._log(rec, 'pm', 'warn', `CEO rejected the full scope. Deferring "${deferred.title}" so the first release stays deliverable.`);
        }
      }
      o._agent(rec, 'pm', { status: 'working', currentTask: 'Coordinating implementation' });
      o._agent(rec, 'coder', { status: 'working', currentTask: 'Starting implementation' });
      const first = run.tasks.filter((t) => t.agentId === 'coder' && t.status === 'todo').slice(0, 3);
      await runTasks(o, rec, 'coder', first);
      o._agent(rec, 'coder', { status: 'waiting', currentTask: 'Waiting on a schema decision' });
      o._log(rec, 'coder', 'info', 'Core workflow is in place. The data model needs a schema change before I can finish the remaining tasks.');
      await o._pause(rec);
    }
  },
  {
    id: 'gate-migration',
    kind: 'gate',
    phase: 'implementation',
    approval: (rec) => ({
      id: 'ap_migration',
      title: 'Approve the database migration',
      detail: `The implementation needs a schema change in ${rec.run.projectName || 'the project'}. Approving applies it to the release build; rejecting switches to an additive, reversible change.`,
      risk: 'medium'
    })
  },
  {
    id: 'implementation-rest',
    phase: 'implementation',
    async run(o, rec) {
      const run = rec.run;
      const rejected = o._approvalStatus(rec, 'ap_migration') === 'rejected';
      o._agent(rec, 'deploy', { status: 'working', currentTask: 'Preparing the migration' });
      if (rejected) {
        o._log(rec, 'deploy', 'warn', 'Migration rejected: using an additive, reversible schema change instead of the destructive one.');
        o._addArtifact(rec, {
          name: 'db/migrations/002_additive.sql',
          type: 'config',
          content: [
            '-- Additive and reversible: no column is dropped, nothing is rewritten.',
            'alter table bookings add column if not exists reminder_sent_at timestamptz;',
            'create index if not exists bookings_reminder_idx on bookings (slot_start) where reminder_sent_at is null;',
            '',
            '-- rollback',
            '-- drop index if exists bookings_reminder_idx;',
            '-- alter table bookings drop column if exists reminder_sent_at;'
          ].join('\n')
        });
      } else {
        o._log(rec, 'deploy', 'info', 'Migration approved: applying the schema change to the release build.');
        o._addArtifact(rec, {
          name: 'db/migrations/002_schema.sql',
          type: 'config',
          content: [
            '-- Approved schema change for this release.',
            'begin;',
            'alter table bookings add column if not exists reminder_sent_at timestamptz;',
            'create unique index if not exists bookings_slot_idx on bookings (slot_start) where status = \'confirmed\';',
            'commit;',
            '',
            '-- rollback: drop index bookings_slot_idx; alter table bookings drop column reminder_sent_at;'
          ].join('\n')
        });
      }
      o._agent(rec, 'deploy', { status: 'waiting', currentTask: 'Waiting for the release gate' });
      o._agent(rec, 'coder', { status: 'working', currentTask: 'Finishing the remaining tasks' });
      const rest = run.tasks.filter((t) => t.agentId === 'coder' && t.status === 'todo');
      await runTasks(o, rec, 'coder', rest);
      o._agent(rec, 'coder', { status: 'done', currentTask: 'Implementation complete' });
      o._log(rec, 'coder', 'success', 'All assigned implementation tasks are done.');
      await o._pause(rec);
    }
  },
  {
    id: 'testing',
    phase: 'testing',
    async run(o, rec) {
      const run = rec.run;
      const testerTasks = run.tasks.filter((t) => t.agentId === 'tester' && t.status === 'todo');
      o._agent(rec, 'pm', { status: 'working', currentTask: 'Reading the test run' });
      o._agent(rec, 'tester', { status: 'working', currentTask: 'Writing the test suite' });
      await runTasks(o, rec, 'tester', testerTasks.slice(0, 1));
      await o._pause(rec);
      o._log(rec, 'tester', 'error', 'Defect found: submitting an empty search returns a 500 instead of an empty list.');
      const defect = o._addTask(rec, {
        title: 'Fix the empty-result crash found in testing',
        agentId: 'coder',
        priority: 'high',
        phase: 'testing'
      });
      o._setTask(rec, defect.id, { status: 'in_progress' });
      o._agent(rec, 'coder', { status: 'working', currentTask: defect.title });
      await o._pause(rec);
      const fix = await o._work(rec, 'coder', defect);
      o._setTask(rec, defect.id, { status: 'done' });
      o._log(rec, 'coder', 'success', fix.summary);
      o._agent(rec, 'coder', { status: 'done', currentTask: 'Defect fixed' });
      await runTasks(o, rec, 'tester', testerTasks.slice(1));
      o._agent(rec, 'tester', { status: 'done', currentTask: 'Suite green' });
      o._log(rec, 'tester', 'success', 'Regression suite green after the fix.');
      await o._pause(rec);
    }
  },
  {
    id: 'security',
    phase: 'security',
    async run(o, rec) {
      const run = rec.run;
      const tasks = run.tasks.filter((t) => t.agentId === 'security' && t.status === 'todo');
      o._agent(rec, 'security', { status: 'working', currentTask: 'Reviewing the attack surface' });
      await runTasks(o, rec, 'security', tasks);
      o._agent(rec, 'security', { status: 'done', currentTask: 'Review complete' });
      o._log(rec, 'security', 'warn', 'Two medium findings: session tokens in localStorage, and no rate limit on the login route. Neither blocks the release; both are tracked.');
      await o._pause(rec);
    }
  },
  {
    id: 'review',
    phase: 'review',
    async run(o, rec) {
      const run = rec.run;
      const tasks = run.tasks.filter((t) => t.agentId === 'reviewer' && t.status === 'todo');
      o._agent(rec, 'reviewer', { status: 'working', currentTask: 'Reviewing the implementation' });
      await runTasks(o, rec, 'reviewer', tasks);
      o._agent(rec, 'reviewer', { status: 'done', currentTask: 'Review complete' });
      o._log(rec, 'reviewer', 'success', 'Approved with notes: error handling is centralised and the data layer is out of the screens.');
      await o._pause(rec);
    }
  },
  {
    id: 'documentation',
    phase: 'documentation',
    async run(o, rec) {
      const run = rec.run;
      const tasks = run.tasks.filter((t) => t.agentId === 'docs' && t.status === 'todo');
      o._agent(rec, 'docs', { status: 'working', currentTask: 'Writing the README and API reference' });
      await runTasks(o, rec, 'docs', tasks);
      o._agent(rec, 'docs', { status: 'done', currentTask: 'Docs written' });
      await o._pause(rec);
    }
  },
  {
    id: 'deployment',
    phase: 'deployment',
    async run(o, rec) {
      const run = rec.run;
      const tasks = run.tasks.filter((t) => t.agentId === 'deploy' && t.status === 'todo');
      o._agent(rec, 'deploy', { status: 'working', currentTask: 'Preparing the release' });
      await runTasks(o, rec, 'deploy', tasks);
      o._agent(rec, 'deploy', { status: 'waiting', currentTask: 'Waiting for the release gate' });
      o._log(rec, 'deploy', 'info', 'Build, environment template and rollback step are ready. The release needs the CEO.');
      await o._pause(rec);
    }
  },
  {
    id: 'gate-release',
    kind: 'gate',
    phase: 'deployment',
    approval: (rec) => ({
      id: 'ap_release',
      title: 'Approve release to production',
      detail: `Everything is tested, reviewed and documented. Approving marks ${rec.run.projectName || 'the project'} ready for production; rejecting delivers it as a staging build with the release plan for manual sign-off.`,
      risk: 'high'
    })
  },
  {
    id: 'delivery',
    phase: 'delivery',
    async run(o, rec) {
      const run = rec.run;
      const res = await o.llm.json({
        system: AGENT_MAP.pm.system,
        user: prompts.deliveryPrompt(run.projectName, run, run.approvals),
        fallback: () => mock.delivery(run.projectName, run)
      });
      o._noteSource(rec, 'pm', res);
      const delivery = normalize.normalizeDelivery(res.value, run.projectName, run);

      if (o._approvalStatus(rec, 'ap_release') === 'rejected') {
        const deployArtifact = run.artifacts.find((a) => a.type === 'deploy');
        if (deployArtifact) o._setArtifact(rec, deployArtifact.id, { status: 'blocked' });
        o._log(rec, 'deploy', 'warn', 'Release rejected: delivered as a staging build. Follow deploy/RELEASE_PLAN.md for manual sign-off.');
      } else {
        o._log(rec, 'deploy', 'success', 'Release approved: the deployment plan is cleared for production.');
      }
      if (rec.internal.scopeReduced) {
        o._log(rec, 'pm', 'warn', 'Scope note: the deferred task stays out of this release and is listed as blocked on the task board.');
      }
      o._addArtifact(rec, {
        name: 'DELIVERY_SUMMARY.md',
        type: 'doc',
        content: [
          `# Delivery summary - ${run.projectName}`,
          '',
          `Run ${run.id} reached delivery with ${run.metrics.tasksDone} of ${run.metrics.tasksTotal} tasks done.`,
          '',
          '## What shipped',
          ...run.artifacts.map((a) => `- ${a.name} (${a.type})`),
          '',
          '## Decisions taken',
          ...run.approvals.map((a) => `- ${a.title}: ${a.status}${a.note ? ` - ${a.note}` : ''}`),
          '',
          '## Still open',
          ...(run.tasks.filter((t) => t.status !== 'done').map((t) => `- ${t.title}`) || ['- nothing'])
        ].join('\n')
      });
      o._agent(rec, 'pm', { status: 'working', currentTask: 'Preparing the handover' });
      o._log(rec, 'pm', 'success', delivery.summary);
      o._emit(rec, 'delivery');
      await o._pause(rec);
    }
  }
];

// Work a list of tasks through todo -> in_progress -> review -> done.
async function runTasks(o, rec, agentId, tasks) {
  for (const task of tasks) {
    o._setTask(rec, task.id, { status: 'in_progress' });
    o._agent(rec, agentId, { status: 'working', currentTask: task.title });
    o._log(rec, agentId, 'info', `Working on: ${task.title}`);
    await o._pause(rec);
    const work = await o._work(rec, agentId, task);
    o._setTask(rec, task.id, { status: 'review' });
    for (const artifact of work.artifacts) o._addArtifact(rec, artifact);
    o._log(rec, agentId, 'success', `${task.title} - ${work.summary}`);
    o._setTask(rec, task.id, { status: 'done' });
    await o._pause(rec, Math.round(o.config.mockDelayMs * 0.6));
  }
}

export const STEP_IDS = STEPS.map((s) => s.id);
// The phase each step runs in, so `npm run check` can prove every step phase
// exists in the shared phase list.
export const STEP_PHASES = STEPS.map((s) => ({ id: s.id, phase: s.phase || null }));
