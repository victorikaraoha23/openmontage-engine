# OpenMontage Engine

OpenMontage is a reusable, local-first video production engine. It turns validated production specifications into deterministic rendered videos.

The engine owns video production. External workflow tools such as n8n own scheduling, business logic, notifications, and publishing.

## Current status

The repository is being rebuilt from a clean foundation. The first milestone is a reliable local end-to-end render before cloud workers, autonomous planning, or advanced animation systems are introduced.

## Architecture direction

- **Python + FastAPI + Pydantic:** job API and validated contracts.
- **Remotion:** final composition and deterministic frame-based rendering.
- **GSAP + SVG:** primary 2D motion-graphics system.
- **SVG path animation:** ink-motion and illustration reveals.
- **FFmpeg:** encoding, media inspection, and post-processing utilities.
- **Blender:** optional specialist 3D asset renderer; exports deterministic PNG sequences for Remotion to composite.
- **Modal:** future cloud execution target, after local rendering is proven.

## Development principles

1. Local-first; prove the complete production path before deploying workers.
2. Remotion is the master timeline and final compositor.
3. Animation systems produce scene visuals; they do not compete to own final rendering.
4. Validate structured inputs at every boundary. Never pass arbitrary agent-generated instructions directly to the renderer.
5. Keep orchestration and publishing outside the engine.
6. Prefer bounded retries, observable failures, and scene-level recovery over regenerating entire jobs.
7. Add infrastructure only when a demonstrated requirement justifies it.

See [Architecture Overview](docs/architecture/overview.md) and [Development Workflow](docs/development/workflow.md).


## Render quality assurance

Production renders are checked with FFprobe before a job can be marked successful.
The technical gate verifies the MP4-compatible container, H.264 video stream,
profile dimensions, 30 fps frame rate, expected timeline duration, and the presence
of an audio stream whenever audio tracks were requested. A successful job stores
a `qa-report.json` beside `video.mp4`.

Install FFmpeg and ensure both `ffmpeg` and `ffprobe` are available on PATH.
Creative quality (story clarity, visual appeal, pacing, factual accuracy) is not
certified by these deterministic checks and remains a separate review step.


## Production planning

The optional planning module converts scripts into validated, renderer-aware storyboards. Its deterministic baseline provider is suitable for local tests; LLM providers can be added behind the same interface without making a model vendor a core dependency. See [Phase 9 planning](docs/development/phase-9-planning.md).


## API security and artifact retrieval

The job API permits unauthenticated requests only from loopback clients when
`OPENMONTAGE_API_KEY` is not configured. Requests from remote clients are rejected.
For any hosted deployment, set a long, randomly generated `OPENMONTAGE_API_KEY`
environment secret. Protected endpoints require:

```http
Authorization: Bearer YOUR_OPENMONTAGE_API_KEY
```

The health endpoint remains public for platform health checks. Job submission,
status, cancellation, and artifact retrieval require authorization for remote
clients. A completed MP4 can be retrieved from
`GET /v1/jobs/{job_id}/artifact`; requests for unfinished jobs return HTTP 409.
Artifact paths are resolved beneath the configured data directory and traversal
outside that directory is rejected.

Example:

```bash
curl -H "Authorization: Bearer $OPENMONTAGE_API_KEY" \
  https://YOUR_API_HOST/v1/jobs/JOB_ID/artifact \
  --output video.mp4
```
