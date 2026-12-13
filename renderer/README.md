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

## Audio timeline

Audio is mixed by Remotion on the same frame-based timeline as the visuals. Supported track kinds are:

- `narration`: spoken voice track
- `music`: background music
- `sfx`: sound effects

Each track declares a local asset reference, start frame, duration in frames, volume (0–1), optional looping, and fade-in/fade-out frame counts. Audio does not determine scene timing: the video scene durations define the master timeline, and tracks must fit inside it. The renderer rejects tracks that extend beyond the video.

For local API jobs, place source audio files under `.openmontage/audio/` (or the configured data directory's `audio/` folder). The API's `audio_tracks` entries reference paths relative to that directory; absolute paths, parent-directory traversal, and unsupported extensions are rejected. The worker stages each job's files into a job-specific Remotion public directory and removes the staged copies after rendering.

Example job payload:

```json
{
  "title": "A sample video",
  "script": "First sentence. Second sentence.",
  "profile": "portrait",
  "audio_tracks": [
    {
      "kind": "narration",
      "asset": "voiceover/narration.wav",
      "start_frame": 0,
      "duration_in_frames": 390,
      "volume": 1.0,
      "fade_in_frames": 3,
      "fade_out_frames": 6
    },
    {
      "kind": "music",
      "asset": "music/ambient.mp3",
      "start_frame": 0,
      "duration_in_frames": 390,
      "volume": 0.18,
      "loop": true,
      "fade_in_frames": 15,
      "fade_out_frames": 24
    }
  ]
}
```

At 30 fps, 30 frames equal one second. Set the narration duration from the measured audio duration or a forced-alignment result; do not estimate speech timing from word count. The current contract accepts timing metadata but does not generate speech or perform forced alignment. A provider-neutral TTS adapter is a subsequent implementation slice.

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

The worker currently generates title and text scenes from script sentences. Line-art scenes are renderer-level capabilities and are not yet exposed through the Python job contract. Audio tracks are accepted as local asset references; audio generation and forced alignment are not yet integrated.

The worker stores the resulting MP4 at `.openmontage/artifacts/<job-id>/video.mp4`. Poll `GET /v1/jobs/<job-id>` for status and the relative `artifact_path`. The API binds to localhost by default; do not expose it publicly without authentication and deployment hardening.

## Configuration

- `OPENMONTAGE_DATA_DIR`: local database and artifact root (default: `.openmontage`)
- `OPENMONTAGE_RENDERER_DIR`: renderer project directory (default: repository `renderer/`)
- `OPENMONTAGE_NODE_EXECUTABLE`: Node executable (default: `node`)
- `OPENMONTAGE_RENDER_TIMEOUT_SECONDS`: per-render timeout (default: `1800`)
