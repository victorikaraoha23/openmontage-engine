# Architecture Decisions

This file records decisions that materially constrain the system. Add a dated entry when a decision changes; do not silently rewrite architectural history.

## Accepted decisions

### ADR-001 — Local-first development

**Decision:** Build and verify the complete production path locally before introducing Modal or distributed infrastructure.

**Reason:** A cloud deployment cannot compensate for an unreliable renderer. Local execution reduces debugging variables and operating cost.

### ADR-002 — Remotion is the final compositor

**Decision:** Remotion owns the final composition and frame-based master timeline.

**Reason:** Multiple competing renderers or timeline owners create synchronization and integration complexity. GSAP and SVG are visual systems controlled by the Remotion frame.

### ADR-003 — GSAP + SVG is the primary 2D visual system

**Decision:** Use GSAP and SVG for the initial motion-graphics capability. Add ink-motion as a focused SVG path-animation capability.

**Reason:** These systems cover the first target formats without introducing another full rendering framework.

### ADR-004 — Blender is deferred

**Decision:** Blender is a later specialist integration, not part of the first production milestone.

**Reason:** 3D adds a separate asset and rendering pipeline. It should be justified by actual content requirements after the 2D path is stable.

### ADR-005 — Orchestration and publishing stay external

**Decision:** n8n (or another orchestrator) owns scheduling and publishing workflows. OpenMontage owns production jobs and artifacts.

**Reason:** This keeps the engine reusable and avoids duplicating workflow orchestration and platform integrations.

### ADR-006 — Structured contracts at AI boundaries

**Decision:** AI stages must emit versioned, schema-validated data. Model output is never executed as code.

**Reason:** Unvalidated generative output is an unsafe and unreliable renderer interface.

### ADR-007 — Defer infrastructure until required

**Decision:** Start with local worker execution and simple persistence/storage abstractions. Add database, queue, and durable object storage only when a demonstrated requirement appears.

**Reason:** Premature infrastructure increases setup and maintenance burden before the product's core value is proven.

## Deferred decisions

- Database and job-queue implementation
- Durable artifact storage provider
- Modal deployment topology
- Audio generation and forced-alignment providers
- AI model/provider selection
- Character asset format and authoring workflow
- Blender integration contract
- Authentication and multi-tenant access model

Resolve each when its implementation phase begins, using current cost, reliability, and operational requirements.
