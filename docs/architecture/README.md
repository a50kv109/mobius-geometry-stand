# Application Architecture (`docs/architecture/`)

## 1. Core Architectural Principle

**`ONE GEOMETRY | ONE CANONICAL GEOMETRY STATE | MANY CLIENTS`**

Every viewport, inspector, chart, verification suite, and passport derives from a single immutable `MobiusCanonicalState` computed via `buildCanonicalState(params)` (`src/math/canonicalState.ts`).

```text
┌──────────────────────────────────────────────────────────────────────────┐
│                         UI & Interactive Layer                           │
│  Navbar.tsx │ ParameterRail.tsx │ View3D.tsx + ParameterSpace2D.tsx      │
│             │                   │ AnalysisConsole.tsx + Modals           │
└───────────────────────────────┬──────────────────────────────────────────┘
                                │ reads MobiusCanonicalState / dispatches MobiusParams
                                ▼
┌──────────────────────────────────────────────────────────────────────────┐
│                     State, Localization & Utilities                      │
│  App.tsx (params, Undo/Redo history, split-pane layout, selectedPoint)   │
│  src/locales/ (RU/EN/UK i18n)   │  src/utils/geometryCompare.ts          │
└───────────────────────────────┬──────────────────────────────────────────┘
                                │ pure function calls (zero React in math/)
                                ▼
┌──────────────────────────────────────────────────────────────────────────┐
│                   Protected Mathematical Core (`src/math/`)              │
│  mobius.ts · quadrature.ts · topology.ts · holonomy.ts · mesh.ts         │
│  discreteGeometry.ts · crossVerification.ts · inverseMap.ts · presets.ts │
│  canonicalState.ts · verification.ts (14 Golden Tests GT-01..GT-14)      │
└──────────────────────────────────────────────────────────────────────────┘
```

## 2. Connections Between UI and Mathematical Core

- **`App.tsx`** holds `params: MobiusParams`, parameter Undo/Redo `history`, `selectedPoint`, `sliceConfig`, and split-pane sizes (`railWidth`, `consoleHeight`). It computes:
  - `canonicalState = buildCanonicalState(params)`
  - `testResults = runGoldenTests(params)`
  - `selectedMetrics = computeLocalMetrics(selectedPoint.u, selectedPoint.v, params)`
- **`View3D.tsx`** generates surface geometry using `generateMobiusMesh(params, colorMode)` (`src/math/mesh.ts`), validates renderability via `validateInputs` and `validateGridParams`, and refines 3D surface clicks to `(u, v)` coordinates via `solveLocalInverseMap` (`src/math/inverseMap.ts`). Camera controls (`Iso`, `Top`, `Front`, `Reset View`, OrbitControls) are strictly decoupled from `MobiusParams` and Undo/Redo history.
- **`ParameterSpace2D.tsx`** evaluates local curvature heatmaps directly from `computeLocalMetrics(u, v, params)`.
- **`AnalysisConsole.tsx`** displays global invariants, Reference vs Active comparison (`compareCanonicalStates`), cross-section profiles (`buildSliceProfile`), topology, holonomy, discrete cross-check, interactive `VerificationPanel`, and inline `Passport` summary.
- **`PassportModal.tsx`** asynchronously constructs `GeometryPassport` via `buildGeometryPassport(...)` with a Web Crypto SHA-256 content control hash.

## 3. Module Responsibility Boundaries

| Directory | Responsibility | Restrictions |
|---|---|---|
| `src/math/` | Pure analytical geometry, topology, quadrature, holonomy, discrete cross-check, verification & passport hashing | Zero React/DOM dependencies; protected R2.1 baseline |
| `src/utils/` | Non-core UI calculation helpers (`buildSliceProfile`, `compareCanonicalStates`) | Must call `src/math/` instead of duplicating formulas |
| `src/locales/` | `ru`, `en`, `uk` dictionaries, `I18nProvider`, `localStorage` persistence | Preserves machine codes & mathematical symbols untranslated |
| `src/components/` | Presentation, 3D/2D rendering, split-pane controls, modals | Never re-implements mathematical geometry invariants |
| `prototypes/` | `PLANNED` research module stubs only | No production code or unverified math |
