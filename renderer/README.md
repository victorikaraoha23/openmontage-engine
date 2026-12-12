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
npm run render:sample -- --props='{"title":"A sample video","script":"First scene. Second scene. Third scene.","profile":"portrait"}'
```

The sample composition is 18 seconds at 30 fps. It currently demonstrates the renderer foundation, not the final production visual system.

Available compositions:

- `OpenMontage-portrait`: 1080x1920
- `OpenMontage-landscape`: 1920x1080
- `OpenMontage-square`: 1080x1080

All animation is derived from Remotion's current frame. Do not introduce wall-clock timers into timeline-critical animation.
