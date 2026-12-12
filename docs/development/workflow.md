# Development Workflow

## Branch model

- `main`: production-ready baseline.
- `develop`: active integration branch.
- Feature work: short-lived branches created from `develop`, merged by pull request.
- Production promotion: merge `develop` into `main) only after the agreed verification gates pass.

Merges are manual. Do not enable automatic merging.

## Build discipline

1. Work in small, reviewable phases.
2. Define the contract and acceptance criteria before implementing a subsystem.
3. Build the smallest vertical slice that proves the behavior.
4. Add tests at the same time as implementation.
5. Run formatting, linting, type checks, and tests relevant to the change.
6. Update docs when a public contract or architecture decision changes.
7. Keep unrelated cleanup out of feature changes unless it is necessary to unblock them.

## Pull requests

Every PR should state:
- What changed and why
- How it was tested
- Any API/schema or artifact-format changes
- Known limitations and follow-up work

Do not merge a PR solely because the code compiles. Verify the behavior described by its acceptance criteria.

## Engineering constraints

- Keep Python and TypeScript contracts explicit.
- Validate external input at API boundaries.
- Avoid arbitrary shell execution from job payloads.
- Do not put secrets in source control, logs, job specs, or generated artifacts.
- Make retries bounded and idempotency behavior explicit.
- Record stage-level errors with enough context to debug without leaking credentials.
- Keep local development reproducible with documented commands.

## Phase completion

A phase is complete only when its acceptance criteria pass, tests are present, documentation is current, and the result is merged into `develop`. Promote to `main` deliberately.
