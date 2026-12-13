# Phase 9 — AI Production Planning and Storyboarding

## Purpose

Convert a title, script, render profile, and target duration into a validated,
renderer-aware storyboard. The planner is a production module, not an autonomous
agent or a replacement for the job API.

## Current implementation

- `ProductionPlanner` accepts a provider through a small protocol.
- `RuleBasedPlanningProvider` is the deterministic baseline and test provider.
- Pydantic contracts reject unknown fields, invalid scene IDs, unsupported
  animation systems, invalid system-specific fields, duplicate IDs, and invalid
  scene timelines.
- Semantic validation ensures storyboard narration preserves the complete source
  script in order and preserves the requested title, profile, and duration.
- Scene count is capped at 12; duration is capped at 60 minutes.
- The baseline provider uses text scenes only. It does not pretend to infer
  useful line-art, character, or Blender scenes without a capable provider.
- Provider output is treated as untrusted data. It cannot supply code, shell
  commands, file paths for arbitrary execution, or renderer instructions.

## Renderer boundary

Allowed visual-system identifiers mirror existing Remotion scene capabilities:
`text`, `line-art`, `character`, and `blender-sequence`. The storyboard
contract is intentionally separate from the existing job API and Remotion
composition contract. A later integration phase must explicitly map validated
plans into renderer scene specs; this phase does not change job submission or
silently claim that every storyboard type is already executable end-to-end.

## Provider policy

The provider protocol allows a future LLM adapter without making a model vendor
or API key a base dependency. Provider output is validated once and rejected with
clear errors. There are no unbounded repair loops or autonomous agent handoffs.
