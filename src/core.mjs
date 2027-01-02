// Conductor core logic — pure functions, no DOM, no fs, no network.
// Shared by the Node CLI and the test suite; index.html carries an inline
// mirror of this logic (kept in sync manually).
//
// All functions are pure and immutable: inputs are never mutated, new
// objects/arrays are returned. Timestamps are passed in by the caller
// (the only exception is createSpec's optional `now`, which defaults to
// the current time so interactive use stays convenient).

function normalizeText(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

// Simple stable hash (FNV-1a, 32-bit) rendered as 8 hex chars.
// Not cryptographic — it only needs to be deterministic for fingerprinting.
function stableHash(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function fingerprintOf(content) {
  return stableHash(normalizeText(content));
}

function tokenize(content) {
  // Latin/digit words as whole tokens; each CJK character as its own token,
  // so similarity also works for Chinese/Japanese/Korean text without spaces.
  const matches = normalizeText(content).match(/[a-z0-9]+|[㐀-鿿]/g);
  return new Set(matches ?? []);
}

function jaccard(a, b) {
  if (a.size === 0 && b.size === 0) return 1;
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function cleanStringList(value, field) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    throw new TypeError(`${field} must be an array of strings`);
  }
  return value.map((item) => String(item).trim()).filter((item) => item !== '');
}

function cleanAgents(value) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    throw new TypeError('agents must be an array of {name, role} objects');
  }
  return value.map((agent, index) => {
    const name = String(agent?.name ?? '').trim();
    const role = String(agent?.role ?? '').trim();
    if (name === '') {
      throw new TypeError(`agents[${index}].name must be a non-empty string`);
    }
    return { name, role };
  });
}

/**
 * Create a validated task spec.
 * @param {{title: string, goal: string, constraints?: string[],
 *          acceptance?: string[], agents?: {name: string, role: string}[],
 *          now?: string}} input
 */
export function createSpec({ title, goal, constraints = [], acceptance = [], agents = [], now } = {}) {
  const cleanTitle = String(title ?? '').trim();
  const cleanGoal = String(goal ?? '').trim();
  if (cleanTitle === '') {
    throw new TypeError('title must be a non-empty string');
  }
  if (cleanGoal === '') {
    throw new TypeError('goal must be a non-empty string');
  }
  const createdAt = now ?? new Date().toISOString();
  return {
    id: `spec-${stableHash(`${cleanTitle}\n${cleanGoal}\n${createdAt}`)}`,
    title: cleanTitle,
    goal: cleanGoal,
    constraints: cleanStringList(constraints, 'constraints'),
    acceptance: cleanStringList(acceptance, 'acceptance'),
    agents: cleanAgents(agents),
    createdAt,
  };
}

/**
 * Build a complete, copy-ready dispatch prompt for one agent.
 * Deterministic: same spec + same agent always yields the same string.
 */
export function buildDispatchPrompt(spec, agent) {
  if (!spec || typeof spec !== 'object') {
    throw new TypeError('spec must be an object created by createSpec');
  }
  const name = String(agent?.name ?? '').trim();
  const role = String(agent?.role ?? '').trim();
  if (name === '') {
    throw new TypeError('agent.name must be a non-empty string');
  }

  const constraintLines = spec.constraints.length > 0
    ? spec.constraints.map((item, i) => `${i + 1}. ${item}`)
    : ['(none)'];
  const acceptanceLines = spec.acceptance.length > 0
    ? spec.acceptance.map((item, i) => `${i + 1}. ${item}`)
    : ['(none)'];

  return [
    `# Task: ${spec.title}`,
    '',
    `You are ${name}${role ? `, acting as: ${role}` : ''}.`,
    'You are one of several AI assistants working on this task in parallel.',
    'Work independently; do not assume what the others will produce.',
    '',
    '## Goal',
    spec.goal,
    '',
    '## Constraints',
    ...constraintLines,
    '',
    '## Acceptance criteria',
    ...acceptanceLines,
    '',
    '## Output format',
    'Reply with exactly these four sections:',
    '',
    '### 1. Summary',
    'Two or three sentences describing what you produced and the key decisions.',
    '',
    '### 2. Deliverable',
    'The complete deliverable itself (code, text, design, or analysis), ready to use as-is.',
    '',
    '### 3. Self-check',
    'Go through every acceptance criterion above, one by one, and state for each',
    'whether your deliverable meets it and how. Be honest about anything unmet.',
    '',
    '### 4. Open questions',
    'Anything ambiguous, assumed, or left for the human conductor to decide.',
    'Write "None" if there is nothing.',
  ].join('\n');
}

function sourceLink(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  try {
    const url = new URL(raw);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return '';
    return url.href.replace(/[()]/g, v => v === '(' ? '%28' : '%29');
  } catch { return ''; }
}
function nextOutputNumber(state) {
  const ids = (state.outputs ?? []).map(o => o.id).concat(
    (state.log ?? []).map(e => String(e.event).match(/^output removed: (out-\d+)$/)?.[1]));
  let next = Number.isSafeInteger(state.nextOutputNumber) && state.nextOutputNumber > 0 ? state.nextOutputNumber : 1;
  for (const id of ids) next=Math.max(next,(Number(/^out-(\d+)$/.exec(id ?? '')?.[1])||0)+1);
  return next;
}
function invalidateReview(state) {
  return { ...state, checklist:createChecklist(state.spec),
    reviewRevision:(state.reviewRevision ?? 0)+1, publishedRevision:null };
}
export function removeOutput(state, id) {
  if (!state.outputs.some(output => output.id === id)) throw new RangeError('unknown output');
  return invalidateReview({ ...state, nextOutputNumber:nextOutputNumber(state),
    outputs:state.outputs.filter(output=>output.id!==id) });
}
export function runGate(state) {
  const required = createChecklist(state.spec);
  const missing = required.filter(item => !state.checklist?.some(check =>
    check.id === item.id && check.done === true)).map(item=>item.id);
  if (!state.outputs?.length) missing.unshift('collect-output');
  return { ready:missing.length === 0, missing };
}
export function isPublished(state) {
  return Number.isSafeInteger(state.publishedRevision) &&
    state.publishedRevision === state.reviewRevision && runGate(state).ready;
}
export function setReviewCheck(state, id, done) {
  const checklist = toggleCheck(state.checklist,id,done);
  const changed = checklist.some((item,i)=>item.done!==state.checklist[i].done);
  if (!changed) return state;
  return { ...state, checklist, publishedRevision:null,
    reviewRevision:(state.reviewRevision??0)+(isPublished(state)?1:0) };
}
export function markPublished(state, at) {
  if (!runGate(state).ready) throw new Error('Review incomplete');
  if (isPublished(state)) return state;
  return appendLog({ ...state, publishedRevision:state.reviewRevision },
    'published revision ' + state.reviewRevision, at);
}
export function restoreRun(data) {
  const state = { ...data, outputs:Array.isArray(data.outputs)?data.outputs:[],
    log:Array.isArray(data.log)?data.log:[] };
  state.nextOutputNumber = nextOutputNumber(state);
  if (!Number.isSafeInteger(data.reviewRevision)) {
    state.reviewRevision=0; state.publishedRevision=null;
    state.checklist=createChecklist(state.spec);
  } else {
    state.checklist=createChecklist(state.spec).map(item=>({
      ...item,done:Array.isArray(data.checklist)&&data.checklist.some(c=>c.id===item.id&&c.done===true) }));
  }
  return state;
}
function fencedOutput(content) {
  const text = String(content ?? '');
  let longest=2;
  for (const m of text.matchAll(/\x60+/g)) longest=Math.max(longest,m[0].length);
  const fence = '\x60'.repeat(longest+1);
  return fence+'text\n'+text+'\n'+fence;
}

/**
 * Append a collected output to the state. Returns a new state;
 * the input state is never mutated.
 */
export function addOutput(state, { agent, content, sourceUrl = '', at } = {}) {
  if (!state || typeof state !== 'object' || !Array.isArray(state.outputs)) {
    throw new TypeError('state must be an object created by createState');
  }
  const cleanAgent = String(agent ?? '').trim();
  const cleanContent = String(content ?? '');
  if (cleanAgent === '') {
    throw new TypeError('agent must be a non-empty string');
  }
  if (cleanContent.trim() === '') {
    throw new TypeError('content must be a non-empty string');
  }
  const source = sourceLink(sourceUrl);
  if (String(sourceUrl ?? "").trim() && !source) throw new TypeError("sourceUrl must be an HTTP(S) URL without credentials");
  const number = nextOutputNumber(state);
  const output = {
    id: 'out-' + number,
    agent: cleanAgent,
    content: cleanContent,
    sourceUrl: source,
    at: at ?? null,
    fingerprint: fingerprintOf(cleanContent),
  };
  return invalidateReview({ ...state, outputs: [...state.outputs, output], nextOutputNumber:number+1 });
}

/**
 * Flag near-identical outputs ("collisions" — two AIs produced basically
 * the same work). Returns groups (arrays of output ids, size >= 2) whose
 * normalized token Jaccard similarity is >= 0.85. Grouping is transitive:
 * if A~B and B~C, all three land in one group.
 */
export function detectCollisions(outputs) {
  if (!Array.isArray(outputs)) {
    throw new TypeError('outputs must be an array');
  }
  const tokenSets = outputs.map((output) => tokenize(output?.content ?? ''));
  const parent = outputs.map((_, i) => i);
  const find = (i) => {
    let root = i;
    while (parent[root] !== root) root = parent[root];
    while (parent[i] !== root) {
      const next = parent[i];
      parent[i] = root;
      i = next;
    }
    return root;
  };
  for (let i = 0; i < outputs.length; i += 1) {
    for (let j = i + 1; j < outputs.length; j += 1) {
      if (jaccard(tokenSets[i], tokenSets[j]) >= 0.85) {
        parent[find(j)] = find(i);
      }
    }
  }
  const groups = new Map();
  outputs.forEach((output, i) => {
    const root = find(i);
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root).push(output.id);
  });
  return [...groups.values()].filter((group) => group.length >= 2);
}

const BUILTIN_CHECKS = [
  { id: 'tests-pass', label: 'Tests pass (or deliverable verified by running it)' },
  { id: 'privacy-scan', label: 'Privacy scan: no real names, emails, accounts, keys, or personal data' },
  { id: 'format-check', label: 'Format check: deliverable renders / parses as intended' },
];

/**
 * Build the acceptance checklist: one item per acceptance criterion,
 * plus the built-in checks every publish must pass.
 */
export function createChecklist(spec) {
  if (!spec || typeof spec !== 'object') {
    throw new TypeError('spec must be an object created by createSpec');
  }
  const fromAcceptance = (spec.acceptance ?? []).map((label, i) => ({
    id: `acceptance-${i + 1}`,
    label: String(label),
    done: false,
    builtin: false,
  }));
  const builtins = BUILTIN_CHECKS.map((check) => ({ ...check, done: false, builtin: true }));
  return [...fromAcceptance, ...builtins];
}

/** Toggle one checklist item. Returns a new checklist; input untouched. */
export function toggleCheck(checklist, id, done) {
  if (!Array.isArray(checklist)) {
    throw new TypeError('checklist must be an array');
  }
  if (!checklist.some((item) => item.id === id)) {
    throw new RangeError(`unknown checklist id: ${id}`);
  }
  return checklist.map((item) => (item.id === id ? { ...item, done: Boolean(done) } : item));
}

/** Publish is unlocked only when every checklist item is done. */
export function publishGate(checklist) {
  if (!Array.isArray(checklist)) {
    throw new TypeError('checklist must be an array');
  }
  const missing = checklist.filter((item) => !item.done).map((item) => item.id);
  return { ready: missing.length === 0, missing };
}

/** Fresh state for a spec: no outputs yet, checklist built, empty log. */
export function createState(spec) {
  if (!spec || typeof spec !== 'object') {
    throw new TypeError('spec must be an object created by createSpec');
  }
  return {
    spec,
    outputs: [],
    nextOutputNumber: 1,
    reviewRevision: 0,
    publishedRevision: null,
    checklist: createChecklist(spec),
    log: [],
  };
}

/** Append a provenance event. Returns a new state; input untouched. */
export function appendLog(state, event, at) {
  if (!state || typeof state !== 'object' || !Array.isArray(state.log)) {
    throw new TypeError('state must be an object created by createState');
  }
  const cleanEvent = String(event ?? '').trim();
  if (cleanEvent === '') {
    throw new TypeError('event must be a non-empty string');
  }
  return { ...state, log: [...state.log, { event: cleanEvent, at: at ?? null }] };
}

/** Render the full run as a Markdown report. */
export function exportReport(state) {
  if (!state || typeof state !== 'object' || !state.spec) {
    throw new TypeError('state must be an object created by createState');
  }
  const { spec } = state;
  const outputs = state.outputs ?? [];
  const checklist = state.checklist ?? [];
  const log = state.log ?? [];
  const collisions = detectCollisions(outputs);
  const gate = runGate(state);
  const agentById = new Map(outputs.map((output) => [output.id, output.agent]));

  const lines = [
    `# ${spec.title}`,
    '',
    '## Goal',
    '',
    spec.goal,
    '',
  ];

  if (spec.constraints?.length) {
    lines.push('## Constraints', '');
    spec.constraints.forEach((item, i) => lines.push(`${i + 1}. ${item}`));
    lines.push('');
  }

  lines.push('## Agents', '');
  if (spec.agents?.length) {
    lines.push('| Agent | Role |', '| --- | --- |');
    for (const agent of spec.agents) {
      lines.push(`| ${agent.name} | ${agent.role || '—'} |`);
    }
  } else {
    lines.push('_No agents defined._');
  }
  lines.push('');

  lines.push('## Outputs', '');
  if (outputs.length === 0) {
    lines.push('_No outputs collected yet._', '');
  } else {
    for (const output of outputs) {
      const when = output.at ? ` · ${output.at}` : '';
      const safe = sourceLink(output.sourceUrl);
      const source = safe ? ' · [source]('+safe+')' : '';
      lines.push(`### ${output.agent}${when}${source}`, '');
      lines.push(`- id: \`${output.id}\``);
      lines.push(`- fingerprint: \`${output.fingerprint ?? fingerprintOf(output.content ?? '')}\``);
      lines.push('',fencedOutput(output.content));
      lines.push('');
    }
  }

  lines.push('## Collision warnings', '');
  if (collisions.length === 0) {
    lines.push('No near-identical outputs detected.', '');
  } else {
    lines.push(
      'Warning: the following outputs are near-identical (token similarity >= 0.85).',
      'Two AIs may have produced the same work — review before publishing.',
      '',
    );
    for (const group of collisions) {
      const members = group.map((id) => `${id} (${agentById.get(id) ?? 'unknown'})`).join(', ');
      lines.push(`- Collision group: ${members}`);
    }
    lines.push('');
  }

  lines.push('## Acceptance checklist', '');
  if (checklist.length === 0) {
    lines.push('_Checklist is empty._', '');
  } else {
    for (const item of checklist) {
      lines.push(`- ${item.done ? '✅' : '⬜'} ${item.label} (\`${item.id}\`)`);
    }
    lines.push('');
  }

  lines.push('## Publish status', '');
  lines.push(gate.ready
    ? (isPublished(state) ? 'Published: current reviewed revision.' : 'Ready to publish: every checklist item is done.')
    : `Not ready to publish. Missing: ${gate.missing.map((id) => `\`${id}\``).join(', ')}.`);
  lines.push('');

  if (log.length > 0) {
    lines.push('## Provenance log', '');
    for (const entry of log) {
      lines.push(`- ${entry.at ? `${entry.at} · ` : ''}${entry.event}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}
