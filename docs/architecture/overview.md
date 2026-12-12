# Architecture Overview

## 1. Product boundary

OpenMontage is the production engine behind automated video workflows. It accepts a production job, validates its specification, executes the required production stages, renders a video, runs quality checks, and exposes the resulting artifacts and job status.

It is not the workflow scheduler, social-media publisher, or analytics platform.

### Responsibilities

| System | Owns |
|---|---|
| n8n or another external orchestrator | Scheduling, upstream research/script workflows, job submission, polling/callback handling, notifications, publishing triggers |
| OpenMontage API and worker | Job validation, production lifecycle, stage coordination, rendering, technical QA, artifact references, execution status |
| Animation systems | Scene-level visual assets and motion |
| Remotion | Master frame timeline, final composition, audio/video sequencing, final render |
| FFmpeg | Encoding and media inspection/post-processing |
| Modal (future) | Cloud execution of workers |
| Publishing provider (future) | Distribution to YouTube, Instagram, TikTok, etc. |

The engine must remain usable without n8n or any specific publishing provider.

## 2. End-to-end production flow

1. An orchestrator submits a versioned job specification to the API.
2. The API validates the request and creates a job with a traceable ID.
3. A worker claims the job and records stage transitions.
4. The production pipeline prepares and validates the script and storyboard. Initially these may be supplied inputs; AI planning is introduced only after the render path is reliable.
5. The coordinator maps storyboard scenes to supported visual systems.
6. Scene systems generate deterministic, renderable scene descriptions/assets.
7. Audio assets and timing metadata are prepared when the job includes audio.
8. Remotion composes all scenes and audio against one frame-based master timeline.
9. FFmpeg performs required encoding or post-processing.
10. Technical QA validates the output file, dimensions, duration, frame rate, audio stream, and other declared constraints.
11. The engine stores artifacts and final job status, then exposes the result to the orchestrator.

Failures must identify the stage and preserve useful diagnostics. Retry only the failed stage or scene when safe; do not blindly rerun the entire production.

## 3. Rendering model

Remotion is the single final compositor and the master clock.

- All timeline-critical animation must be deterministic and seekable by frame.
- GSAP may drive SVG/DOM animation, but it must be controlled from the Remotion frame rather than from wall-clock playback.
- Simple motion can use Remotion's native interpolation.
- Animation modules return scene-level output; they do not create competing final video timelines.
- Frame rate, dimensions, duration, and format are explicit job or render-profile inputs.

Initial target profile: portrait 1080x1920 at 30 fps. Other aspect ratios and profiles should be added through explicit profiles rather than scattered conditionals.

## 4. Visual systems

### Primary: GSAP + SVG

Use for kinetic typography, diagrams, charts, shapes, icons, transitions, and general 2D motion graphics.

### Ink-motion: SVG paths

Use stroke drawing/reveals, masks, transforms, and controlled path animation for hand-drawn illustration effects.

### Reusable 2D characters

A later system based on reusable character assets, expressions, and gestures. Do not attempt unrestricted character generation in the initial engine.

### Blender

A later specialist pipeline for scenes that genuinely need 3D. Blender is not a prerequisite for the first usable release.

## 5. API, worker, and persistence

The initial implementation is local-first:

- FastAPI exposes a small versioned job API.
- Pydantic models define and validate request, stage, and result contracts.
- A local worker executes jobs.
- Persistence is behind a small interface so the first implementation can be simple without coupling the pipeline to a database.
- Artifacts are stored through a storage interface. Local disk is sufficient for development; cloud storage is selected when remote workers require durable shared artifacts.

Do not introduce a database, queue service, object store, or distributed orchestration layer before the local lifecycle demonstrates the need.

## 6. AI and agent boundary

AI-assisted research, script writing, storyboarding, and production planning are pipeline modules added after the deterministic production core works.

Every AI stage must return versioned structured data validated by application code. The renderer must never execute arbitrary model-generated code or accept unbounded free-form instructions as its control contract.

Use bounded retries and explicit failure states. Human review may remain necessary for subjective creative quality.

## 7. Deployment direction

Local execution is the reference environment during early development. Modal is a future worker runtime, not a required part of the local architecture. Its ephemeral filesystem means job artifacts must use durable storage when workers become remote.

## 8. Explicit non-goals for the first milestone

- Multi-agent autonomy
- Blender/3D rendering
- Cloud worker deployment
- Social-platform publishing
- Analytics feedback loops
- Complex distributed queues
- Multi-tenant user management

These are deferred until a reliable local video can be produced from a validated job.
