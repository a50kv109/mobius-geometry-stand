# Architecture Overview

The Möbius Geometry Stand follows a strict separation of concerns, decoupling the mathematical core from the UI rendering and interactive control layers.

```text
┌────────────────────────────────────────────────────────┐
│                     UI & Three.js                      │
│  (3D Explorer, 8-Tab Atlas, Consoles, Dual Workspace)  │
└───────────────────────────┬────────────────────────────┘
                            │
                            ▼
┌────────────────────────────────────────────────────────┐
│                   State & Localization                 │
│         (React State + i18n [ru, en, uk] + LocalStorage)│
└───────────────────────────┬────────────────────────────┘
                            │
                            ▼
┌────────────────────────────────────────────────────────┐
│               Mathematical Core (`src/math/`)          │
│   (Parametric Surface, Fundamental Forms, Curvatures,  │
│    $Z_2$ Orientation, Factor Grid, Golden Tests)       │
└────────────────────────────────────────────────────────┘
```

## Core Principles
1. **Immutability of Mathematical Core**: `src/math/` operates as a pure functional geometry library with zero React dependencies, ensuring deterministic verification and SHA-256 integrity.
2. **One Geometry State**: All views (3D Explorer, 2D Atlas, Differential Analysis, Passport) derive their state from a single synchronized geometry configuration object.
