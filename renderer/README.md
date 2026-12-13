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

The sample includes title, text, and a procedural line-art walking character. It is a renderer smoke test, not the final production visual system.

Available compositions:

- `OpenMontage-portrait`: 1080x1920
- `OpenMontage-landscape`: 1920x1080
- `OpenMontage-square`: 1080x1080

## Motion system

- Remotion's `useCurrentFrame()` is the master clock.
- GSAP timelines used by existing motion-graphics scenes are created paused and explicitly seeked to `frame / fps`.
- The line-art gait solver is pure: a pose is calculated directly from elapsed scene time. It does not use requestAnimationFrame, wall-clock time, or mutable per-frame physics state.
- The line-art drawing primitives output SVG path data. React renders the paths declaratively, so arbitrary frames can be rendered in parallel.
- The walking character is adapted from [JDhruv14/line-art-animation](https://github.com/JDhruv14/line-art-animation). Its MIT license is retained at `src/line-art/UPSTREAM-LICENSE`. The upstream DOM animation loop and plugin/MCP packaging are intentionally not imported.

Supported line-art scene props:

```json
{
  "id": "walker",
  "type": "line-art",
  "durationInFrames": 300,
  "title": "A character in motion",
  "gait": "walk",
  "accent": "#b34d3c"
}
```

Gait options: `walk`, `shuffle`, `run`. Character motion is calculated from Remotion's frame and fps; never add requestAnimationFrame or performance.now() to renderer code.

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

The worker currently generates title and text scenes from script sentences. Line-art scenes are renderer-level capabilities and are not yet exposed through the Python job contract. That integration should be a separate, explicit contract change rather than silently expanding the API.

The worker stores the resulting MP4 at `.openmontage/artifacts/<job-id>/video.mp4`. Poll `GET /v1/jobs/<job-id>` for status and the relative `artifact_path`. The API binds to localhost by default; do not expose it publicly without authentication and deployment hardening.

## Configuration

- `OPENMONTAGE_DATA_DIR`: local database and artifact root (default: `.openmontage`)
- `OPENMONTAGE_RENDERER_DIR`: renderer project directory (default: repository `renderer/`)
- `OPENMONTAGE_NODE_EXECUTABLE`: Node executable (default: `node`)
- `OPENMONTAGE_RENDER_TIMEOUT_SECONDS`: per-render timeout (default: `1800`)
