import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  createSpec,
  buildDispatchPrompt,
  addOutput,
  detectCollisions,
  createChecklist,
  toggleCheck,
  publishGate,
  exportReport,
  createState,
  appendLog,
} from '../src/core.mjs';

const NOW = '2026-01-01T09:00:00.000Z';

function demoSpec() {
  return createSpec({
    title: 'Fictional library guide',
    goal: 'Write a one-page visitor guide for a fictional community library.',
    constraints: ['Fictional data only', 'Fits on one page'],
    acceptance: ['Covers borrowing steps', 'States opening hours'],
    agents: [
      { name: 'Atlas', role: 'researcher' },
      { name: 'Beacon', role: 'writer' },
    ],
    now: NOW,
  });
}

test('createSpec validates title and goal', () => {
  assert.throws(() => createSpec({ title: '', goal: 'x' }), TypeError);
  assert.throws(() => createSpec({ title: 'x', goal: '   ' }), TypeError);
  assert.throws(() => createSpec({}), TypeError);
  const spec = demoSpec();
  assert.equal(spec.title, 'Fictional library guide');
  assert.equal(spec.createdAt, NOW);
  assert.ok(spec.id.startsWith('spec-'));
  assert.deepEqual(spec.constraints, ['Fictional data only', 'Fits on one page']);
  assert.equal(spec.agents.length, 2);
});

test('createSpec trims input and drops blank list entries', () => {
  const spec = createSpec({
    title: '  Spaced title  ',
    goal: '  Spaced goal  ',
    constraints: [' keep ', '', '  '],
    acceptance: [],
    agents: [{ name: ' Atlas ', role: ' researcher ' }],
    now: NOW,
  });
  assert.equal(spec.title, 'Spaced title');
  assert.deepEqual(spec.constraints, ['keep']);
  assert.deepEqual(spec.agents, [{ name: 'Atlas', role: 'researcher' }]);
  assert.throws(
    () => createSpec({ title: 't', goal: 'g', agents: [{ name: '', role: 'x' }] }),
    TypeError,
  );
});

test('buildDispatchPrompt contains goal, constraints, acceptance, and role', () => {
  const spec = demoSpec();
  const prompt = buildDispatchPrompt(spec, spec.agents[0]);
  assert.ok(prompt.includes(spec.title));
  assert.ok(prompt.includes(spec.goal));
  assert.ok(prompt.includes('1. Fictional data only'));
  assert.ok(prompt.includes('2. Fits on one page'));
  assert.ok(prompt.includes('1. Covers borrowing steps'));
  assert.ok(prompt.includes('Atlas'));
  assert.ok(prompt.includes('researcher'));
  // Output-format section asks for all four parts.
  assert.match(prompt, /Summary/);
  assert.match(prompt, /Deliverable/);
  assert.match(prompt, /Self-check/);
  assert.match(prompt, /Open questions/);
  // Deterministic for the same input.
  assert.equal(prompt, buildDispatchPrompt(spec, spec.agents[0]));
});

test('addOutput is immutable and fingerprints are stable', () => {
  const state = createState(demoSpec());
  const next = addOutput(state, {
    agent: 'Atlas',
    content: 'The reading room is on the second floor.',
    sourceUrl: 'https://example.invalid/atlas',
    at: NOW,
  });
  assert.equal(state.outputs.length, 0, 'original state must not change');
  assert.equal(next.outputs.length, 1);
  assert.equal(next.outputs[0].id, 'out-1');
  assert.equal(next.outputs[0].at, NOW);

  // Same normalized content (different case/spacing) -> same fingerprint.
  const again = addOutput(next, {
    agent: 'Beacon',
    content: '  the reading   room is on the second floor. ',
    at: NOW,
  });
  assert.equal(again.outputs[1].fingerprint, next.outputs[0].fingerprint);
  assert.equal(again.outputs[1].id, 'out-2');

  assert.throws(() => addOutput(state, { agent: '', content: 'x' }), TypeError);
  assert.throws(() => addOutput(state, { agent: 'Atlas', content: '  ' }), TypeError);
});

test('detectCollisions flags identical and near-identical, ignores distinct', () => {
  const base = 'the quick brown fox jumps over the lazy dog near the river bank at dawn today';
  const outputs = [
    { id: 'a', agent: 'Atlas', content: base },
    { id: 'b', agent: 'Beacon', content: base },
    // One unique token different out of fourteen -> Jaccard 13/15 ≈ 0.867, still a collision.
    { id: 'c', agent: 'Compass', content: base.replace('today', 'tomorrow') },
    { id: 'd', agent: 'Delta', content: 'quantum sensors measure magnetic fields inside shielded laboratory chambers' },
  ];
  const groups = detectCollisions(outputs);
  assert.equal(groups.length, 1);
  assert.deepEqual([...groups[0]].sort(), ['a', 'b', 'c']);

  assert.deepEqual(detectCollisions([outputs[0], outputs[3]]), []);
  assert.deepEqual(detectCollisions([]), []);
});

test('createChecklist includes acceptance items plus built-ins', () => {
  const checklist = createChecklist(demoSpec());
  const ids = checklist.map((item) => item.id);
  assert.ok(ids.includes('acceptance-1'));
  assert.ok(ids.includes('acceptance-2'));
  assert.ok(ids.includes('tests-pass'));
  assert.ok(ids.includes('privacy-scan'));
  assert.ok(ids.includes('format-check'));
  assert.ok(checklist.every((item) => item.done === false));
  assert.equal(checklist.find((item) => item.id === 'privacy-scan').builtin, true);
  assert.equal(checklist.find((item) => item.id === 'acceptance-1').builtin, false);
  assert.equal(
    checklist.find((item) => item.id === 'acceptance-1').label,
    'Covers borrowing steps',
  );
});

test('publishGate stays blocked until every item is done', () => {
  let checklist = createChecklist(demoSpec());
  let gate = publishGate(checklist);
  assert.equal(gate.ready, false);
  assert.equal(gate.missing.length, checklist.length);

  const original = checklist;
  checklist = toggleCheck(checklist, 'tests-pass', true);
  assert.equal(original.find((item) => item.id === 'tests-pass').done, false,
    'toggleCheck must not mutate the input checklist');
  gate = publishGate(checklist);
  assert.equal(gate.ready, false);
  assert.ok(!gate.missing.includes('tests-pass'));

  for (const item of [...checklist]) {
    checklist = toggleCheck(checklist, item.id, true);
  }
  gate = publishGate(checklist);
  assert.equal(gate.ready, true);
  assert.deepEqual(gate.missing, []);

  assert.throws(() => toggleCheck(checklist, 'no-such-id', true), RangeError);
});

test('exportReport contains sections, collision warning, and checklist marks', () => {
  const spec = demoSpec();
  let state = createState(spec);
  const shared = 'welcome to the fictional library reading room on the second floor';
  state = addOutput(state, { agent: 'Atlas', content: shared, sourceUrl: 'https://example.invalid/a', at: NOW });
  state = addOutput(state, { agent: 'Beacon', content: shared, at: NOW });
  state = { ...state, checklist: toggleCheck(state.checklist, 'tests-pass', true) };
  state = appendLog(state, 'outputs collected', NOW);

  const report = exportReport(state);
  assert.ok(report.includes(`# ${spec.title}`));
  assert.ok(report.includes('## Goal'));
  assert.ok(report.includes('| Atlas | researcher |'));
  assert.ok(report.includes('## Outputs'));
  assert.ok(report.includes('[source](https://example.invalid/a)'));
  assert.match(report, /Collision group: out-1 \(Atlas\), out-2 \(Beacon\)/);
  assert.ok(report.includes('✅'));
  assert.ok(report.includes('⬜'));
  assert.match(report, /Not ready to publish/);
  assert.ok(report.includes('outputs collected'));
});

test('exportReport says ready when the gate passes and no collisions exist', () => {
  const spec = demoSpec();
  let state = createState(spec);
  state = addOutput(state, { agent: 'Atlas', content: 'a unique fictional deliverable about maps', at: NOW });
  for (const item of [...state.checklist]) {
    state = { ...state, checklist: toggleCheck(state.checklist, item.id, true) };
  }
  const report = exportReport(state);
  assert.match(report, /Ready to publish/);
  assert.match(report, /No near-identical outputs detected/);
});

test('createState and appendLog keep provenance immutably', () => {
  const spec = demoSpec();
  const state = createState(spec);
  assert.deepEqual(state.outputs, []);
  assert.deepEqual(state.log, []);
  assert.equal(state.checklist.length, spec.acceptance.length + 3);

  const logged = appendLog(state, 'spec created', NOW);
  assert.equal(state.log.length, 0, 'original state must not change');
  assert.deepEqual(logged.log, [{ event: 'spec created', at: NOW }]);
  assert.throws(() => appendLog(state, '   ', NOW), TypeError);
});
