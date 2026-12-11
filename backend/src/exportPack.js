// The delivery pack: every artifact of a run as a file in one zip, plus a README
// that says what the run was, who worked on it, what they did and what the CEO
// decided. No npm dependency: the archive is written by ./zip.js.
import { createZip } from './zip.js';

const BAD_CHARS = /[<>:"|?*\u0000-\u001f]/g;

const slug = (value) =>
  String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'syntra';

// Keep the artifact's own name and any folders inside it, but make the path safe
// on Windows and macOS too: no drive letters, no "..", no reserved characters.
function safePath(raw, used, fallback) {
  const cleaned = String(raw || '')
    .replace(/\\/g, '/')
    .split('/')
    .map((part) => part.trim().replace(BAD_CHARS, '_').replace(/\.+$/, ''))
    .filter((part) => part && part !== '.' && part !== '..')
    .join('/');
  let path = cleaned || fallback;
  // README.md at the root is the summary, so an artifact may not take that name.
  if (path.toLowerCase() === 'readme.md') path = 'README.artifact.md';
  let candidate = path;
  let n = 2;
  while (used.has(candidate.toLowerCase())) {
    const dot = path.lastIndexOf('.');
    const base = dot > 0 ? path.slice(0, dot) : path;
    const ext = dot > 0 ? path.slice(dot) : '';
    candidate = `${base}-${n}${ext}`;
    n += 1;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

const when = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
};

const clock = (seconds) => {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  const m = Math.floor(s / 60);
  return m > 0 ? `${m}m ${s % 60}s` : `${s}s`;
};

function readme(run, files) {
  const tasks = Array.isArray(run.tasks) ? run.tasks : [];
  const agents = Array.isArray(run.agents) ? run.agents : [];
  const approvals = Array.isArray(run.approvals) ? run.approvals : [];
  const metrics = run.metrics || {};
  const out = [];

  out.push(`# ${run.projectName || 'SYNTRA project'}`, '');
  out.push(
    `This pack is the output of one SYNTRA run: a team of specialist agents took a brief from the CEO, planned the work, built it, tested and reviewed it, and handed it over.`,
    ''
  );
  if (run.idea) out.push(`**The brief:** ${run.idea}`, '');
  out.push(
    `**Run:** ${run.id || 'unknown'} - ${run.status || 'unknown'} - started ${when(run.createdAt) || 'unknown'} - ${clock(
      metrics.elapsedSec
    )} of run time - ${metrics.tasksDone ?? 0} of ${metrics.tasksTotal ?? tasks.length} tasks closed.`,
    ''
  );

  out.push('## The team', '');
  if (agents.length) {
    for (const agent of agents) {
      const owned = tasks.filter((t) => t.agentId === agent.id);
      const done = owned.filter((t) => t.status === 'done').length;
      out.push(
        owned.length
          ? `- **${agent.name}** (${agent.role}) - ${done}/${owned.length} task${owned.length === 1 ? '' : 's'} closed`
          : `- **${agent.name}** (${agent.role}) - ran the intake, the boardroom and the delivery`
      );
    }
  } else {
    out.push('- No agent roster was recorded for this run.');
  }
  out.push('');

  out.push('## The work', '');
  if (tasks.length) {
    for (const task of tasks) {
      const owner = agents.find((a) => a.id === task.agentId);
      const mark = task.status === 'done' ? 'x' : task.status === 'blocked' ? '!' : ' ';
      out.push(`- [${mark}] ${task.title} - ${owner ? owner.name : task.agentId || 'unassigned'} (${task.status})`);
    }
  } else {
    out.push('- No tasks were recorded for this run.');
  }
  out.push('');

  out.push('## CEO decisions', '');
  if (approvals.length) {
    for (const approval of approvals) {
      const at = when(approval.decidedAt);
      const note = approval.note ? ` - note: ${approval.note}` : '';
      out.push(
        `- **${approval.title}** (${approval.id}): ${approval.status}${at ? ` at ${at}` : ''}${note}`
      );
    }
  } else {
    out.push('- The run did not reach an approval gate.');
  }
  out.push('');

  out.push('## What is in this pack', '');
  for (const file of files) out.push(`- \`${file.path}\``);
  out.push('');

  out.push('## Opening the code', '');
  out.push(
    'The code artifacts are complete standalone files, not fragments: double-click an .html file and it opens in any browser with its CSS and JS already inside it. No install and no build step.',
    ''
  );

  return out.join('\n');
}

// Build the archive for one run: README.md first, then every artifact under its
// own name, keeping the folders in that name.
export function buildPack(run, options = {}) {
  const now = options.now instanceof Date ? options.now : new Date();
  const artifacts = Array.isArray(run?.artifacts) ? run.artifacts : [];
  const used = new Set(['readme.md']);
  const entries = artifacts.map((artifact, i) => ({
    path: safePath(artifact?.name, used, `artifact-${i + 1}.txt`),
    data: String(artifact?.content ?? ''),
    type: artifact?.type || 'code'
  }));

  const files = [{ path: 'README.md', data: readme(run || {}, entries), type: 'doc' }, ...entries];
  const buffer = createZip(files);
  return {
    filename: `syntra-${slug(run?.projectName || run?.id)}.zip`,
    buffer,
    files: files.map(({ path, type }) => ({ path, type }))
  };
}
