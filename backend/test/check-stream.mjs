// Validates a captured SSE log against the fixed contract: every message is
// data: {"type": "...", "run": {...}} and the run snapshot has every required
// field with a valid value. Exits non-zero on the first contract violation.
import fs from 'node:fs';

const file = process.argv[2];
if (!file) {
  console.error('usage: node test/check-stream.mjs <stream.log>');
  process.exit(2);
}

const EVENT_TYPES = ['run', 'phase', 'agent', 'task', 'log', 'boardroom', 'approval', 'delivery', 'done'];
const RUN_STATUS = ['running', 'awaiting_approval', 'delivered', 'failed'];
const AGENT_STATUS = ['idle', 'working', 'waiting', 'done'];
const TASK_STATUS = ['todo', 'in_progress', 'review', 'done', 'blocked'];
const LOG_LEVEL = ['info', 'warn', 'error', 'success'];
const APPROVAL_STATUS = ['pending', 'approved', 'rejected'];
const RUN_KEYS = ['id', 'idea', 'projectName', 'createdAt', 'status', 'phase', 'progress', 'agents', 'tasks', 'logs', 'boardroom', 'approvals', 'artifacts', 'metrics'];

const lines = fs.readFileSync(file, 'utf8').split('\n');
let messages = 0;
let heartbeats = 0;
const types = new Map();
const problems = [];

const check = (cond, message) => {
  if (!cond) problems.push(message);
};

for (const line of lines) {
  const text = line.trim();
  if (!text) continue;
  if (text.startsWith(':')) {
    heartbeats += 1;
    continue;
  }
  if (text.startsWith('retry:') || text.startsWith('event:') || text.startsWith('id:')) continue;
  if (!text.startsWith('data: ')) {
    problems.push(`non-SSE line: ${text.slice(0, 60)}`);
    continue;
  }
  let msg;
  try {
    msg = JSON.parse(text.slice(6));
  } catch {
    problems.push(`message is not JSON: ${text.slice(0, 60)}`);
    continue;
  }
  messages += 1;
  types.set(msg.type, (types.get(msg.type) || 0) + 1);
  check(EVENT_TYPES.includes(msg.type), `unknown event type ${msg.type}`);
  const run = msg.run;
  check(run && typeof run === 'object', `message ${messages} has no run`);
  if (!run) continue;
  for (const key of RUN_KEYS) check(key in run, `run is missing "${key}"`);
  check(RUN_STATUS.includes(run.status), `bad run.status ${run.status}`);
  check(typeof run.progress === 'number' && run.progress >= 0 && run.progress <= 100, `bad progress ${run.progress}`);
  check(run.phase && typeof run.phase.index === 'number' && typeof run.phase.total === 'number', 'bad phase');
  for (const agent of run.agents || []) {
    check(AGENT_STATUS.includes(agent.status), `bad agent.status ${agent.status}`);
    check(typeof agent.contribution === 'number', 'agent.contribution is not a number');
  }
  for (const task of run.tasks || []) {
    check(TASK_STATUS.includes(task.status), `bad task.status ${task.status}`);
  }
  for (const log of run.logs || []) {
    check(LOG_LEVEL.includes(log.level), `bad log.level ${log.level}`);
  }
  for (const approval of run.approvals || []) {
    check(APPROVAL_STATUS.includes(approval.status), `bad approval.status ${approval.status}`);
  }
  const board = run.boardroom;
  check(board && typeof board.topic === 'string' && Array.isArray(board.messages), 'bad boardroom');
  check(run.metrics && typeof run.metrics.tasksDone === 'number', 'bad metrics');
}

const summary = [...types.entries()].sort().map(([t, n]) => `${t}=${n}`).join(' ');
console.log(`messages: ${messages}   heartbeats: ${heartbeats}`);
console.log(`event types: ${summary}`);
if (problems.length) {
  console.error(`CONTRACT FAILURES (${problems.length}):`);
  for (const p of [...new Set(problems)].slice(0, 15)) console.error(`  - ${p}`);
  process.exit(1);
}
console.log('stream contract: OK');
