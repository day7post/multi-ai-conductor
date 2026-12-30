# Changelog

All notable changes to Conductor are documented here.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.0] - 2026-12-30

### Added

- Single-file web app (`index.html`): Liquid Glass UI with
  Spec → Dispatch → Collect → Compare → Accept → Report tabs, light/dark
  theme with system follow, responsive layout, empty states, and
  localStorage persistence (`conductor-state-v1`). Zero external requests;
  works offline via `file://`.
- Fictional demo data behind **Load demo**, including a deliberately
  near-identical output pair so collision detection is visible immediately.
- Pure core logic (`src/core.mjs`): `createSpec`, `buildDispatchPrompt`,
  `addOutput` (with stable content fingerprints), `detectCollisions`
  (token Jaccard ≥ 0.85), `createChecklist` (acceptance items + built-in
  tests-pass / privacy-scan / format-check), `toggleCheck`, `publishGate`,
  `exportReport`, `createState`, `appendLog`. All immutable; timestamps
  passed in.
- Zero-dependency Node CLI (`tools/conductor.mjs`): `init`, `prompt`,
  `report`, and `--help`, with exit code 1 and clear errors on bad input.
- Test suite (`tests/core.test.mjs`) using `node:test`.
- English and Simplified Chinese READMEs, fictional example spec
  (`examples/demo-spec.json`), MIT license.
