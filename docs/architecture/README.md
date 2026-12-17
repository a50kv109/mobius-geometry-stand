# Application Architecture (`docs/architecture/`)

## 1. Core Architectural Principle

**`ONE GEOMETRY — ONE CANONICAL GEOMETRY STATE — MANY REPRESENTATIONS`**

Every viewport, inspector, chart, verification suite, and passport derives from a single immutable `MobiusCanonicalState` computed via `buildCanonicalState(params)` (`src/math/canonicalState.ts`), linked across analytical, material, spatial ($\mathbb{R}^3$), and discrete mesh representations by `GeometryRepresentationBus` (`src/mmgv/representationBus.ts`).

```text
┌────────────────────────────────────────────────────────────────────────────┐
│                           UI & Interactive Layer                           │
│  src/components/: Navbar · ParameterRail · View3D · ParameterSpace2D       │
│                   AnalysisConsole · ElementInspectorPanel · Modals         │
└────────────────────────────────────┬───────────────────────────────────────┘
                                     │ reads CanonicalState & MMGV / dispatches MobiusParams
                                     ▼
┌────────────────────────────────────────────────────────────────────────────┐
│             MMGV, Localization & Utilities (Non-Frozen Layer)              │
│  src/mmgv/   : representationBus · materialSpatialMetrics · seamAudit      │
│                provenanceRegistry · visualGeometry                         │
│  src/locales/: RU/EN/UK i18n     │  src/utils/: geometryCompare · layout   │
└───────────────┬────────────────────────────────────────┬───────────────────┘
                │ read-only calls                        │ read-only validation
                ▼                                        ▼
┌──────────────────────────────────────────┐  ┌──────────────────────────────┐
│  FROZEN Mathematical Core R2.1 (28 files)│  │  GRVL v0.1.1 (src/grvl/)     │
│  src/math/        (15 files)             │  │  5 validation groups (17     │
│  src/developable/ ( 8 files)             │  │  checks), Provenance Auditor │
│  src/cutting/     ( 5 files)             │  │  & experiments/ (E-01)       │
└──────────────────────────────────────────┘  └──────────────────────────────┘
```

## 2. Directory Index (`docs/architecture/`)

| Document | Role |
|---|---|
| [`SYSTEM_ARCHITECTURE.md`](SYSTEM_ARCHITECTURE.md) | Integrated MMG 2.4 system architecture across all layers |
| [`DATA_FLOW_AND_INTEGRATION.md`](DATA_FLOW_AND_INTEGRATION.md) | Data flow from `MobiusParams` through `CanonicalState` and `GeometryRepresentationBus` to UI |
| [`MODULE_CONTRACTS.md`](MODULE_CONTRACTS.md) | Contracts between frozen core, MMGV, and UI components |
| [`GRVL_V0_1_SPEC.md`](GRVL_V0_1_SPEC.md) | Authoritative specification of **GRVL v0.1.1** (M1 / M1.0.1), Provenance Auditor (`STRUCTURAL_INDEPENDENCE_AUDIT`), and split pairwise residuals |
| [`GEOMETRY_RESULT_VALIDATION_LAYER.md`](GEOMETRY_RESULT_VALIDATION_LAYER.md) | Conceptual design document for GRVL (M0) |
| [`MULTI_METHOD_GEOMETRY_ENGINE.md`](MULTI_METHOD_GEOMETRY_ENGINE.md) | Architectural concept for **M2** (`PLANNED`, NOT STARTED) |
| [`GEOMETRY_RESEARCH_ENVIRONMENT_FOR_AI.md`](GEOMETRY_RESEARCH_ENVIRONMENT_FOR_AI.md) | Conceptual architecture for **M3** AI research environment (`PLANNED`) |
| [`VERIFICATION_STATUS.md`](VERIFICATION_STATUS.md) | Current verification suite summary and experiment semantics |
| [`WORKSPACE_GUIDE.md`](WORKSPACE_GUIDE.md) | Workspace layout and interactive inspection guide |
| [`PROJECT_CHECKPOINT.md`](PROJECT_CHECKPOINT.md) | Historical MMG 2.4 consolidation checkpoint |

## 3. Module Responsibility Boundaries

| Directory | Responsibility | Restrictions |
|---|---|---|
| `src/math/`, `src/developable/`, `src/cutting/` | Frozen R2.1 mathematical core (28 files): analytical geometry, topology, quadrature, holonomy, discrete cross-check, developable strips, cutting & material identity | **FROZEN** (`docs/research/BASELINE_MANIFEST.json`, `npm run verify:baseline`); zero React/DOM dependencies |
| `src/grvl/` | Isolated Geometry Result Validation Layer (`GRVL v0.1.1`), Provenance Auditor, and research experiments (`experiments/E01ParityExperiment.ts`) | Read-only access to frozen core; must never fabricate independent methods or hide `PENDING` items |
| `src/mmgv/` | `GeometryRepresentationBus`, material vs spatial deformation channels, `MobiusSeam` audit, visual geometry bundle, provenance registry | Must preserve strict separation between material strain and rigid/spatial motion |
| `src/utils/` | Non-core UI calculation helpers (`buildSliceProfile`, `compareCanonicalStates`, `workspaceLayout`) | Calls `src/math/` without duplicating formulas |
| `src/locales/` | `ru`, `en`, `uk` dictionaries, `I18nProvider`, `localStorage` persistence | Preserves machine codes and mathematical symbols |
| `src/components/` | Presentation, 3D/2D rendering, split-pane controls, element inspector, modals | Never re-implements mathematical geometry invariants |
| `scripts/` | Reproducible headless CLI runners (`runGoldenTests.ts`, `verifyBaselineManifest.ts`) | Read-only verification runners; no mutation of core logic |
| `prototypes/` | `PLANNED` research module stubs only | No production code or unverified math |
