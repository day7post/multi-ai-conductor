# Conductor

**[Live demo / 在线体验](https://day7post.github.io/multi-ai-conductor/)** — choose Load demo to try the fictional workflow and review gate.

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node >= 18](https://img.shields.io/badge/node-%3E%3D18-brightgreen.svg)](https://nodejs.org/)
[![Zero dependencies](https://img.shields.io/badge/dependencies-zero-success.svg)](#quick-start)
[![Tests](https://img.shields.io/badge/tests-node%3Atest-informational.svg)](#run-the-tests)

**One spec. Many AIs. Acceptance before publish.**

Conductor is a local-first, zero-backend workbench for orchestrating multiple AI
assistants. One human conductor defines a task spec once, dispatches generated
prompts to several AIs, collects their outputs with provenance, compares them
side by side, runs an acceptance checklist, and only then unlocks "publish".
Everything lives in a single HTML file plus a small Node CLI. No accounts, no
server, no tracking — data stays in your browser (localStorage) or local files.

[简体中文](README.zh-CN.md)

## The pain point

Running several AIs in parallel sounds great until you actually do it:

- You retype the same task into three chats, and the three versions quietly
  drift apart — different constraints, different definitions of "done".
- Outputs land in scattered tabs. A week later you cannot remember which AI
  produced what, from which prompt, or where the original conversation is.
- Two AIs hand back near-identical work and you only notice after publishing.
- "Looks good" replaces acceptance. Nobody checked the output against the
  criteria, scanned it for private data, or verified it actually runs.

None of this needs a platform, an account, or a subscription. It needs one
spec, generated prompts, provenance, a collision check, and a publish gate.
That is Conductor.

## Features

- **Spec once** — title, goal, constraints, acceptance criteria, and the
  agents (name + role) you will dispatch to.
- **Dispatch prompts** — a complete, copy-ready prompt per agent: same goal,
  constraints, and criteria for everyone, their own role, and a fixed output
  format (summary / deliverable / self-check / open questions).
- **Collect with provenance** — every output keeps its agent, timestamp,
  optional source link, and a stable content fingerprint.
- **Compare + collision detection** — outputs side by side; near-identical
  pairs (token Jaccard similarity ≥ 0.85) are flagged before they embarrass you.
- **Acceptance gate** — your criteria plus built-in checks (tests pass,
  privacy scan, format check). Publish stays locked until every item is done.
- **Markdown report** — the whole run as one document: spec, agents, outputs,
  collision warnings, checklist, publish status, provenance log.
- **Local-first & offline** — one HTML file, zero external requests, works
  from `file://`. Light/dark theme with system follow, responsive, keyboard
  friendly, touch targets ≥ 44px.
- **Zero-dependency CLI** — the same core logic from the terminal.

## How it works

```mermaid
flowchart LR
    A[Spec<br/>title · goal · constraints<br/>acceptance · agents] --> B[Dispatch<br/>one prompt per agent]
    B --> C1[AI 1]
    B --> C2[AI 2]
    B --> C3[AI 3]
    C1 --> D[Collect<br/>output + provenance]
    C2 --> D
    C3 --> D
    D --> E[Compare<br/>side by side +<br/>collision warnings]
    E --> F{Accept<br/>checklist<br/>all done?}
    F -- no --> B
    F -- yes --> G[Publish<br/>Markdown report]
```

The web app (`index.html`) and the CLI (`tools/conductor.mjs`) share one pure
core (`src/core.mjs`): spec validation, prompt building, fingerprinting,
collision detection, checklist/gate logic, and report export. The HTML file
carries an inline mirror of that core so it stays a single self-contained file.

## Screenshots

> Placeholder: screenshots are intentionally not committed yet, so there are
> no broken image links. To capture them, open `index.html`, click
> **Load demo**, and screenshot the Compare tab (collision warning visible)
> and the Accept tab (publish gate) in both light and dark themes.

## Quick start

### Web app (no install)

Open `index.html` in any modern browser — double-click it, or:

```sh
open index.html        # macOS
xdg-open index.html    # Linux
```

Click **Load demo** to explore with fictional data, or write your own spec.
State persists in `localStorage` under the key `conductor-state-v1`;
**Reset** clears it.

### CLI

Requires Node.js ≥ 18. No dependencies to install.

```sh
# Validate a spec and print a dispatch prompt for every agent
node tools/conductor.mjs init examples/demo-spec.json

# Print the prompt for one agent
node tools/conductor.mjs prompt examples/demo-spec.json Atlas

# Print the Markdown report for a saved state ({spec, outputs, checklist, log})
node tools/conductor.mjs report path/to/state.json

node tools/conductor.mjs --help
```

### Run the tests

```sh
node --test
```

## How the workflow maps to real multi-AI work

1. **Spec** — write the task the way you would brief a team: goal,
   constraints, and the criteria you will judge by. Assign roles (researcher,
   writer, reviewer…) instead of asking every AI for everything.
2. **Dispatch** — paste each generated prompt into that AI's chat. Everyone
   works from the identical spec; only the role differs.
3. **Collect** — paste replies back with the source link. Provenance is
   captured at collection time, not reconstructed later.
4. **Compare** — read side by side. If the collision warning fires, two AIs
   converged on the same answer: pick one, or re-dispatch with a sharper role.
5. **Accept** — check each criterion against the chosen deliverable, run the
   built-ins (tests / privacy scan / format), and only then publish.
6. **Report** — export the Markdown record of the whole run for your notes,
   repo, or team.

## Privacy

Local-first by design: no accounts, no server, no analytics, no external
requests — the web app makes zero network calls and works fully offline.
Your specs and outputs live in your browser's localStorage or in files you
control. The built-in privacy-scan checklist item is a reminder to keep real
names, emails, accounts, and keys out of anything you publish; the bundled
demo data is entirely fictional.

## Repository layout

```
conductor/
├── index.html            # single-file web app (inline CSS+JS, no CDN, offline via file://)
├── src/core.mjs          # pure logic shared by CLI and tests (mirrored inline in index.html)
├── tools/conductor.mjs   # Node CLI: init / prompt / report
├── tests/core.test.mjs   # node --test suite for the core logic
├── examples/demo-spec.json
├── README.md / README.zh-CN.md
├── CHANGELOG.md
└── LICENSE
```

## Roadmap

- [ ] Import/export run state as JSON from the web UI (CLI already reads it)
- [ ] Per-output diff view in Compare
- [ ] Configurable collision threshold
- [ ] Multiple saved runs (run switcher) in localStorage
- [ ] Prompt templates per role (code, design, research, writing)

## Contributing

Issues and pull requests are welcome. Please keep the hard constraints:
zero dependencies, no network calls, no CDN, fictional demo data only, and
`node --test` green. If you change `src/core.mjs`, mirror the change in
`index.html` (search for `core logic mirrored from src/core.mjs`).

## License

[MIT](LICENSE)

### Review integrity

Collecting or removing an output resets the acceptance checklist: earlier approvals cannot mark changed work as published. A run needs at least one output, and the Markdown report includes each full output as literal text. Existing stored outputs and logs are preserved; legacy checklist approvals must be rechecked once. Source links accept HTTP(S) only.
