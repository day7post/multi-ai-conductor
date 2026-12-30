#!/usr/bin/env node
// Conductor CLI — zero dependencies, Node >= 18.
// Usage:
//   node tools/conductor.mjs init <spec.json>
//   node tools/conductor.mjs prompt <spec.json> <agentName>
//   node tools/conductor.mjs report <state.json>
//   node tools/conductor.mjs --help

import { readFileSync } from 'node:fs';
import {
  createSpec,
  buildDispatchPrompt,
  createState,
  createChecklist,
  exportReport,
} from '../src/core.mjs';

const USAGE = `Conductor — multi-AI orchestration & acceptance workbench (CLI)

Usage:
  node tools/conductor.mjs init <spec.json>
      Validate a task spec and print a dispatch prompt for every agent.
  node tools/conductor.mjs prompt <spec.json> <agentName>
      Print the dispatch prompt for one agent.
  node tools/conductor.mjs report <state.json>
      Print the Markdown report for a saved state
      ({spec, outputs, checklist, log}).
  node tools/conductor.mjs --help
      Show this help.

Spec JSON shape:
  {
    "title": "Task title",
    "goal": "What done looks like",
    "constraints": ["..."],
    "acceptance": ["..."],
    "agents": [{ "name": "Atlas", "role": "researcher" }]
  }

See examples/demo-spec.json for a complete fictional example.
Everything runs locally; no network calls are made.`;

function fail(message) {
  console.error(`error: ${message}`);
  process.exit(1);
}

function readJson(path, label) {
  let raw;
  try {
    raw = readFileSync(path, 'utf8');
  } catch (error) {
    fail(`cannot read ${label} file "${path}": ${error.message}`);
  }
  try {
    return JSON.parse(raw);
  } catch (error) {
    fail(`${label} file "${path}" is not valid JSON: ${error.message}`);
  }
  return undefined; // unreachable; fail() exits
}

function loadSpec(path) {
  const data = readJson(path, 'spec');
  try {
    return createSpec(data);
  } catch (error) {
    fail(`invalid spec in "${path}": ${error.message}`);
    return undefined;
  }
}

function commandInit(specPath) {
  const spec = loadSpec(specPath);
  if (spec.agents.length === 0) {
    fail(`spec "${specPath}" defines no agents; add at least one {name, role} to "agents"`);
  }
  console.log(`Spec OK: ${spec.title} (${spec.id})`);
  console.log(`Agents: ${spec.agents.map((agent) => agent.name).join(', ')}`);
  for (const agent of spec.agents) {
    console.log(`\n${'='.repeat(72)}`);
    console.log(`Dispatch prompt for ${agent.name}${agent.role ? ` (${agent.role})` : ''}`);
    console.log('='.repeat(72));
    console.log(buildDispatchPrompt(spec, agent));
  }
}

function commandPrompt(specPath, agentName) {
  const spec = loadSpec(specPath);
  const agent = spec.agents.find((candidate) => candidate.name === agentName);
  if (!agent) {
    const known = spec.agents.map((candidate) => candidate.name).join(', ') || '(none)';
    fail(`agent "${agentName}" not found in spec; known agents: ${known}`);
  }
  console.log(buildDispatchPrompt(spec, agent));
}

function commandReport(statePath) {
  const data = readJson(statePath, 'state');
  if (!data || typeof data !== 'object' || !data.spec) {
    fail(`state file "${statePath}" must be an object with a "spec" field`);
  }
  let spec;
  try {
    spec = createSpec(data.spec);
  } catch (error) {
    fail(`invalid spec inside state file "${statePath}": ${error.message}`);
  }
  // Preserve a saved spec id/createdAt when present, so reports stay stable.
  if (data.spec.id) spec = { ...spec, id: data.spec.id };
  if (data.spec.createdAt) spec = { ...spec, createdAt: data.spec.createdAt };

  const base = createState(spec);
  const state = {
    spec,
    outputs: Array.isArray(data.outputs) ? data.outputs : base.outputs,
    checklist: Array.isArray(data.checklist) && data.checklist.length > 0
      ? data.checklist
      : createChecklist(spec),
    log: Array.isArray(data.log) ? data.log : base.log,
  };
  console.log(exportReport(state));
}

function main(argv) {
  const [command, ...args] = argv;
  switch (command) {
    case '--help':
    case '-h':
    case 'help':
      console.log(USAGE);
      return;
    case 'init':
      if (args.length !== 1) fail('usage: conductor init <spec.json>');
      commandInit(args[0]);
      return;
    case 'prompt':
      if (args.length !== 2) fail('usage: conductor prompt <spec.json> <agentName>');
      commandPrompt(args[0], args[1]);
      return;
    case 'report':
      if (args.length !== 1) fail('usage: conductor report <state.json>');
      commandReport(args[0]);
      return;
    case undefined:
      console.error(USAGE);
      process.exit(1);
      return;
    default:
      fail(`unknown command "${command}" (try --help)`);
  }
}

main(process.argv.slice(2));
