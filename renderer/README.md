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

The sample includes title, text, and a reusable character scene. It is a renderer smoke test, not the final production visual system.

Available compositions:

- `OpenMontage-portrait`: 1080x1920
- `OpenMontage-landscape`: 1920x1080
- `OpenMontage-square`: 1080x1080

## Motion and character systems

- Remotion's `useCurrentFrame()` is the master clock.
- GSAP timelines used by existing motion-graphics scenes are created paused and explicitly seeked to `frame / fps`.
- The line-art gait solver is pure: a pose is calculated directly from elapsed scene time. It does not use requestAnimationFrame, wall-clock time, or mutable per-frame physics state.
- The line-art drawing primitives output SVG path data. React renders the paths declaratively, so arbitrary frames can be rendered in parallel.
- The original line-art walker remains available as a dedicated scene type.
- The reusable character library currently contains one parameterized `line-figure` asset. Character scenes select an action (`idle`, `walk`, `run`, `wave`, `point`, `think`) and expression (`neutral`, `happy`, `surprised`), with optional title and accent color.
- Character motion is derived from the Remotion frame and FPS. The walk/run actions reuse the existing pure gait solver; no browser animation loop or runtime randomness is used.
- Character definitions and action/expression unions live in `src/characters/types.ts`. Add new character assets there and implement their renderer behind the same typed scene contract.
- The walking character is adapted from [JDhruv14/line-art-animation](https://github.com/JDhruv14/line-art-animation). Its MIT license is retained at `src/line-art/UPSTREAM-LICENSE`. The upstream DOM animation loop and plugin/MCP packaging are intentionally not imported.

Example scene:

```json
{
  "id": "character-intro",
  "type": "character",
  "durationInFrames": 150,
  "character": "line-figure",
  "action": "wave",
  "expression": "happy",
  "title": "Hello there",
  "accent": "#9b83ff"
}
```

## Audio timeline

Audio is mixed by Remotion on the same frame-based timeline as the visuals. Supported track kinds are:

- `narration`: spoken voice track
- `music`: background music
- `sfx`: sound effects

Each track declares a local asset reference, start frame, duration in frames, volume (0–1), optional looping, and fade-in/fade-out frame counts. Audio does not determine scene timing: the video scene durations define the master timeline, and tracks must fit inside it. The renderer rejects tracks that extend beyond the video. If a job does not provide a `music` track, the worker automatically adds the bundled OpenMontage placeholder loop at low volume. Provide your own `music` track to replace it; narration and SFX remain independent tracks. The bundled loop is a technical default, not a production soundtrack.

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

At 30 fps, 30 frames equal one second. Set the narration duration from the measured audio duration or a forced-alignment result; do not estimate speech timing from word count.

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

The worker currently generates title and text scenes from script sentences. Character and line-art scenes are renderer-level capabilities and are not yet exposed through the Python job contract. Audio tracks are accepted as local asset references.

The worker stores the resulting MP4 at `.openmontage/artifacts/<job-id>/video.mp4`. Poll `GET /v1/jobs/<job-id>` for status and the relative `artifact_path`. The API binds to localhost by default; do not expose it publicly without authentication and deployment hardening.

## Configuration

- `OPENMONTAGE_DATA_DIR`: local database and artifact root (default: `.openmontage`)
- `OPENMONTAGE_RENDERER_DIR`: renderer project directory (default: repository `renderer/`)
- `OPENMONTAGE_NODE_EXECUTABLE`: Node executable (default: `node`)
- `OPENMONTAGE_RENDER_TIMEOUT_SECONDS`: per-render timeout (default: `1800`)

## Local Kokoro narration

Install the optional local TTS dependencies from the repository root:

```bash
python -m pip install -e ".[dev,tts]"
```

Install the system `espeak-ng` package separately: `sudo apt-get install espeak-ng` on Debian/Ubuntu, `brew install espeak-ng` on macOS, or install the Windows x64 MSI from the [espeak-ng releases](https://github.com/espeak-ng/espeak-ng/releases) and ensure its install directory is on `PATH`. Kokoro downloads its model weights on first use and caches them locally. The worker reuses the loaded pipeline for subsequent jobs in the same process.

To generate narration from the job script, include a `narration` object:

```json
{
  "title": "A narrated sample",
  "script": "This is the narration generated locally by Kokoro.",
  "profile": "portrait",
  "narration": {
    "provider": "kokoro",
    "lang_code": "a",
    "voice": "af_heart",
    "speed": 1.0,
    "volume": 1.0,
    "fade_in_frames": 3,
    "fade_out_frames": 6
  }
}
```

Supported language codes follow Kokoro: `a` (American English), `b` (British English), `e` (Spanish), `f` (French), `h` (Hindi), `i` (Italian), `p` (Brazilian Portuguese), `j` (Japanese), and `z` (Mandarin). The default is American English with voice `af_heart`.

Generated WAV files are stored under `.openmontage/audio/generated/<job-id>.wav` and staged into the renderer for that job. The engine measures the actual WAV duration at 24 kHz and converts it to 30 fps frames. If narration exceeds the initial visual duration, the final text scene is extended to prevent narration from being cut off. This first adapter does not yet provide word-level alignment, subtitles, pronunciation dictionaries, or GPU/device configuration.

Kokoro is an optional dependency: jobs without a `narration` object do not import or load the model. Install `espeak-ng` as a system dependency before requesting narration; model weights are downloaded on first use and cached locally.


## Optional Blender 3D asset pipeline

Blender is an optional specialist asset renderer. It exports a numbered PNG image sequence; Remotion reads those frames and remains responsible for scene timing, audio, transitions, and final MP4 output.

Install Blender separately and make its executable available on PATH. No Blender Python package or Node dependency is required.

From Python, render a `.blend` project into a directory under `renderer/public/`:

```python
from pathlib import Path
from openmontage.blender import BlenderRenderer

frames = BlenderRenderer().render_sequence(
    blend_file=Path("assets/3d/scene.blend"),
    output_dir=Path("renderer/public/blender/scene"),
    frame_start=1,
    frame_end=90,
    fps=30,
    width=1080,
    height=1920,
    transparent=True,
)
```

The adapter invokes Blender in background mode, validates the project and render settings, supports cancellation and timeout, and verifies that every expected PNG exists. The bundled Blender script sets resolution, FPS, frame range, PNG/RGBA output, and transparency. Blender remains an external executable and is not installed by the Python package.

Use the generated sequence in a renderer scene:

```json
{
  "id": "3d-product-shot",
  "type": "blender-sequence",
  "durationInFrames": 90,
  "srcPattern": "blender/scene/frame_{frame}.png",
  "frameStart": 1,
  "frameCount": 90,
  "sourceFps": 30
}
```

The `{frame}` token is replaced with a four-digit frame number. The source sequence is sampled against Remotion's FPS and clamped to its final frame. The sequence directory must be inside Remotion's `public/` directory and remain available for the final render. For alpha compositing, keep Blender's transparent film enabled and export RGBA PNGs.

This first integration deliberately does not automate modeling, rigging, materials, simulation, or scene generation. It provides a deterministic bridge from an authored Blender project to the existing Remotion timeline.
