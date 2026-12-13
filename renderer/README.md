# OpenMontage Renderer

The renderer is a standalone Remotion application. Remotion owns the final frame timeline and composition. The Python worker invokes it as a subprocess and passes typed scene props through a temporary JSON file.

## Requirements

- Python 3.11+
- Node.js 20+
- npm

## Install and validate

```bash
cd renderer
npm ci
npm run typecheck
```

## Render a sample

```bash
npm run render:sample
```

The sample includes title, text, and ink-reveal scenes. It is a renderer smoke test, not the final production visual system.

Available compositions:

- `OpenMontage-portrait`: 1080x1920
- `OpenMontage-landscape`: 1920x1080
- `OpenMontage-square`: 1080x1080

## Motion system

- Remotion's `useCurrentFrame()` is the master clock.
- GSAP timelines are created paused and explicitly seeked to `frame / fps`.
- No GSAP timeline is allowed to free-run or use wall-clock playback for rendered animation.
- SVG paths and nodes are reusable visual primitives; scene content remains structured data.
- Ink scenes accept a list of SVG path strokes with stable IDs, stroke colors, widths, and optional start frames. Each path is measured at render time and revealed by animating its dash offset.
- Existing title and text scene contracts remain compatible with Python job submissions.

This makes the same frame reproducible regardless of render speed, worker load, or frame sampling order.

## Python worker integration

From the repository root, install the Python package and start the API and worker in separate terminals:

```bash
python -m pip install -e ".[dev]"
openmontage api
openmontage worker
```

Submit a job:

```bash
curl -X POST http://127.0.0.1:8000/v1/jobs \
  -H "Content-Type: application/json" \
  -d '{"title":"A sample video","script":"First sentence. Second sentence.","profile":"portrait"}'
```

The worker converts the script into a title scene followed by sentence scenes, invokes Remotion, and stores the resulting MP4 at:

`.openmontage/artifacts/<job-id>/video.mp4`

Poll `GET /v1/jobs/<job-id>` for status and the relative `artifact_path`. The API binds to localhost by default; do not expose it publicly without authentication and deployment hardening.

## Configuration

- `OPENMONTAGE_DATA_DIR`: local database and artifact root (default: `.openmontage`)
- `OPENMONTAGE_RENDERER_DIR`: renderer project directory (default: repository `renderer/`)
- `OPENMONTAGE_NODE_EXECUTABLE`: Node executable (default: `node`)
- `OPENMONTAGE_RENDER_TIMEOUT_SECONDS`: per-render timeout (default: `1800`)
