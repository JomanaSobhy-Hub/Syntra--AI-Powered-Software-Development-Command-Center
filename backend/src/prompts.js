// Prompt builders. Every prompt asks for one JSON object, which the client
// validates and repairs on if the model answers with prose.

export function intakePrompt(idea) {
  return `The CEO submitted this software project idea:

"""
${idea}
"""

Return JSON with exactly these keys:
{"projectName": "2-5 word product name", "summary": "one sentence describing what is being built and for whom"}`;
}

export function requirementsPrompt(projectName, summaryText, idea) {
  return `Project: ${projectName}
Summary: ${summaryText}
Original idea: ${idea}

Return JSON with exactly these keys:
{"requirements": [{"id": "R1", "title": "short requirement name", "detail": "what the system must do", "acceptance": "how we know it is done", "priority": "high" | "medium" | "low"}], "risks": ["short risk", "short risk"]}

Rules: 5 to 8 requirements. Each one concrete and testable. No prose outside the JSON.`;
}

export function planningPrompt(projectName, requirements, specialists) {
  return `Project: ${projectName}
Requirements:
${JSON.stringify(requirements, null, 1)}

Team you can assign to: ${specialists.join(', ')}.

Return JSON with exactly this key:
{"tasks": [{"title": "what gets done", "agentId": "coder", "priority": "high" | "medium" | "low", "phase": "implementation" | "testing" | "security" | "review" | "documentation" | "deployment"}]}

Rules: 8 to 14 tasks. Every task maps to exactly one agentId from the list. At least three implementation tasks, and at least one task each for tester, security, reviewer, docs and deploy. Titles are concrete, no numbering. No prose outside the JSON.`;
}

export function workPrompt(projectName, summaryText, task, requirements) {
  return `Project: ${projectName}
Summary: ${summaryText}
Your task: ${task.title}
Phase: ${task.phase}
Requirements in scope: ${requirements.map((r) => r.title).join('; ')}

Do the task now. Return JSON with exactly these keys:
{"summary": "what you did, 1-2 sentences, specific to this task", "artifacts": [{"name": "path or filename you produced", "type": "code" | "test" | "doc" | "config" | "report" | "deploy", "content": "the actual body of that file"}]}

The content field must be the real file the team is handing over, complete and usable as it stands: for code, a standalone file that opens by itself with no install, no build step and no second file next to it. The main code artifact is a full index.html with its CSS in a <style> block and its JS in a <script> block, so a double-click opens it in a browser and it works. Never a fragment, an excerpt, a diff, or "// rest of the file here". Name each file the way it would be committed (index.html, src/app.js, docs/API.md); folders in the name are kept in the delivery pack. For a test, a real test file; for a doc or a report, real prose with headings. 12 to 40 lines, plain text, no markdown fences around it. The CEO reads it in the delivery pack, so never write a placeholder such as "TODO" or "generated code here".`;
}

export function proposalPrompt(projectName, summaryText, requirements) {
  return `Project: ${projectName}
Summary: ${summaryText}
Requirements: ${requirements.map((r) => r.title).join('; ')}

You are opening the boardroom. State the one architectural decision the team must settle before implementation, and your proposal for it.

Return JSON with exactly these keys:
{"topic": "the decision in one short phrase", "proposal": "your proposal in 1-2 sentences, addressed to the board"}`;
}

export function positionPrompt(agentRole, projectName, topic, proposalText, prior) {
  const history = prior.length
    ? prior.map((m) => `- ${m.agentId} (${m.stance}): ${m.text}`).join('\n')
    : '(you speak first)';
  return `Project: ${projectName}
Boardroom topic: ${topic}
The Project Manager proposes: ${proposalText}
Positions so far:
${history}

You are the ${agentRole}. Argue from your own role only, and answer the position before yours if there is one. Be concrete, one or two sentences.

Return JSON with exactly these keys:
{"stance": "support" | "concern" | "question" | "tradeoff", "text": "your position"}`;
}

export function consensusPrompt(projectName, topic, messages) {
  const history = messages.map((m) => `- ${m.agentId} (${m.stance}): ${m.text}`).join('\n');
  return `Project: ${projectName}
Boardroom topic: ${topic}
Positions:
${history}

You are the moderator. Record what the board actually agreed on, and what the CEO is being asked to approve.

Return JSON with exactly these keys:
{"consensus": "the decision in one sentence", "recommendation": "what the CEO should approve, in one sentence"}`;
}

export function deliveryPrompt(projectName, run, decisions) {
  return `Project: ${projectName}
Tasks: ${run.tasks.map((t) => `${t.title} [${t.status}]`).join('; ')}
Artifacts: ${run.artifacts.map((a) => `${a.name} (${a.type})`).join(', ') || 'none'}
CEO decisions: ${decisions.length ? decisions.map((d) => `${d.title}: ${d.status}${d.note ? ` (${d.note})` : ''}`).join('; ') : 'none'}

Write the delivery summary the CEO reads at the end of the run.

Return JSON with exactly these keys:
{"summary": "3-4 sentences: what was built, what is ready, what the CEO should do next"}`;
}
