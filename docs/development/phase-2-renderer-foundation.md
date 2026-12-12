# Phase 2 — Remotion Renderer Foundation

## Goal

Establish a separately installable and testable Remotion renderer with deterministic frame-based composition and explicit output profiles.

## Included in this first slice

- Remotion 4 application under `renderer/`
- Portrait (1080x1920), landscape (1920x1080), and square (1080x1080) compositions
- 30 fps, 540-frame (18-second) baseline
- Typed composition props
- Frame-driven title/body transitions and progress indicator
- TypeScript typecheck in CI

## Deliberate boundaries

- The Python worker is not connected to Node in this slice.
- No AI-generated storyboard, GSAP library, audio, Blender, Modal, or publishing integration.
- The current composition is a technical sample, not a finished visual template.
- FFmpeg post-processing and output QA are added after the renderer can produce a stable MP4.

## Local validation

```bash
cd renderer
npm install
npm run typecheck
npm run render:sample
```

The render command should produce an 18-second MP4 in `renderer/out/`.
