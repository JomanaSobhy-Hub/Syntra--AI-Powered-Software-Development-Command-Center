// Validation for model output. Anything malformed is repaired or replaced with
// the offline generator, so a bad reply never breaks a run.
import { SPECIALISTS } from './agents.js';
import { asString, asArray, pickEnum } from './util.js';
import * as mock from './mock.js';

const PHASES_OK = ['implementation', 'testing', 'security', 'review', 'documentation', 'deployment'];
const PRIORITIES = ['high', 'medium', 'low'];

export function normalizeAnalysis(value, idea, seed = '') {
  const fb = mock.analysis(idea, seed);
  return {
    projectName: asString(value?.projectName, fb.projectName).slice(0, 60),
    summary: asString(value?.summary, fb.summary).slice(0, 400)
  };
}

export function normalizeRequirements(value, idea, projectName, seed = '') {
  const fb = mock.requirements(idea, projectName, seed);
  const list = asArray(value?.requirements)
    .slice(0, 8)
    .map((r, i) => ({
      id: asString(r?.id, `R${i + 1}`).slice(0, 12),
      title: asString(r?.title, '').slice(0, 120),
      detail: asString(r?.detail, '').slice(0, 400),
      acceptance: asString(r?.acceptance, '').slice(0, 300),
      priority: pickEnum(r?.priority, PRIORITIES, 'medium')
    }))
    .filter((r) => r.title);
  const risks = asArray(value?.risks).map((r) => asString(r, '')).filter(Boolean).slice(0, 5);
  return {
    requirements: list.length >= 3 ? list : fb.requirements,
    risks: risks.length ? risks : fb.risks
  };
}

export function normalizeTasks(value, projectName, requirements) {
  const fb = mock.tasks(projectName, requirements);
  const list = asArray(value?.tasks)
    .slice(0, 14)
    .map((t) => ({
      title: asString(t?.title, '').slice(0, 140),
      agentId: pickEnum(t?.agentId, SPECIALISTS, 'coder'),
      priority: pickEnum(t?.priority, PRIORITIES, 'medium'),
      phase: pickEnum(t?.phase, PHASES_OK, 'implementation')
    }))
    .filter((t) => t.title);
  if (list.length < 5) return fb;
  for (const id of SPECIALISTS) {
    if (!list.some((t) => t.agentId === id)) {
      const filler = fb.find((t) => t.agentId === id);
      if (filler) list.push({ ...filler });
    }
  }
  return list;
}

export function normalizeWork(value, agentId, task) {
  const summary = asString(value?.summary, '').slice(0, 500);
  const artifacts = asArray(value?.artifacts)
    .slice(0, 4)
    .map((a) => ({
      name: asString(a?.name, '').slice(0, 90),
      type: pickEnum(a?.type, ['code', 'test', 'doc', 'config', 'report', 'deploy'], 'code'),
      content: asString(a?.content, '').slice(0, 4000)
    }))
    .filter((a) => a.name);
  return {
    summary: summary || `${task.title} completed.`,
    artifacts
  };
}

export function normalizeProposal(value, projectName) {
  const fb = mock.proposal(projectName);
  return {
    topic: asString(value?.topic, fb.topic).slice(0, 140),
    proposal: asString(value?.proposal, fb.proposal).slice(0, 600)
  };
}

export function normalizePosition(value, agentId, topic, proposalText, projectName, seed = '') {
  const fb = mock.position(agentId, topic, proposalText, projectName, seed);
  return {
    stance: pickEnum(value?.stance, ['support', 'concern', 'question', 'tradeoff'], fb.stance),
    text: asString(value?.text, fb.text).slice(0, 500)
  };
}

export function normalizeConsensus(value, projectName) {
  const fb = mock.consensus(projectName);
  return {
    consensus: asString(value?.consensus, fb.consensus).slice(0, 500),
    recommendation: asString(value?.recommendation, fb.recommendation).slice(0, 400)
  };
}

export function normalizeDelivery(value, projectName, run) {
  const fb = mock.delivery(projectName, run);
  return { summary: asString(value?.summary, fb.summary).slice(0, 900) };
}
