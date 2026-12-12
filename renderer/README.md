# OpenMontage Renderer

The renderer is a standalone Remotion application. Remotion owns the final frame timeline and composition.

## Requirements

- Node.js 20+
- npm

## Install and validate

```bash
cd renderer
npm install
npm run typecheck
```

## Render a sample

```bash
npm run render:sample -- --props='{"profile":"portrait","scenes":[{"id":"opening","type":"title","durationInFrames":90,"title":"A sample video","subtitle":"Built from structured scenes."},{"id":"point-one","type":"text","durationInFrames":150,"text":"First scene."},{"id":"point-two","type":"text","durationInFrames":150,"text":"Second scene."}]}'
```

The default sample is 13 seconds at 30 fps. The total duration is calculated from the sum of each scene's `durationInFrames`.

Available compositions:

- `OpenMontage-portrait`: 1080x1920
- `OpenMontage-landscape`: 1920x1080
- `OpenMontage-square`: 1080x1080

## Scene contract

Every scene has a unique `id`, a supported `type`, and a positive integer `durationInFrames`.

Supported scene types:

- `title`: requires `title`; supports an optional `subtitle`.
- `text`: requires `text`.

Scene durations are explicit frame counts. At 30 fps, 90 frames equal 3 seconds. Scene order in the array is playback order. The renderer rejects empty scenes, duplicate IDs, missing text, and invalid durations.

All animation is derived from Remotion's current frame. Do not introduce wall-clock timers into timeline-critical animation. Audio-driven timing and richer transitions are separate follow-up work.
