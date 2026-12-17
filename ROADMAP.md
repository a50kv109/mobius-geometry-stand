# Project Roadmap (`mobius-geometry-stand`)

This roadmap reflects the verified state of **Möbius Geometry Stand (MMG)**, separating completed stages, the active checkpoint, items remaining `PENDING`, and planned future tracks.

---

## 1. Current Research Checkpoint

- **Checkpoint:** `MMG M1.0.1 + Documentation & Research Onboarding v1.0` (built on frozen `MMG 2.4.2 — Research Baseline` / `R2.1`)
- **Frozen Mathematical Core:** 28 files (`src/math/*`, `src/developable/*`, `src/cutting/*`), aggregate SHA-256 `a9a454f5033598a46f0b45c56478baefd1bfbeb75ecfb3d7997f0c7053c97087`
- **Next Major Phase (`M2`):** **NOT STARTED** — awaits explicit owner decision.

---

## 2. Completed Stages

- **Phase R1 / R1.2 / R2.1 (`src/math/`)**: Exact analytical derivatives, fundamental forms, Gaussian/mean/principal curvatures, Gauss-Legendre & 2D Simpson quadratures, quotient topology (`GlueMap`), holonomy & $4\pi$ ($720^\circ$) restoration, discrete triangle-mesh cross-check, inverse projection, 14 Golden Tests (`GT-01..GT-14`), Web Crypto SHA-256 passport.
- **Integrated Geometry Stand `MMG 2.4` / `2.4.1`**: Developable strip engine (`src/developable/`), Stage C1.1 cutting/material identity (`src/cutting/`), MMGV representation bus, material/spatial separation, `MobiusSeam` audit, `ElementInspectorPanel`, Focus 3D workspace, and `RU | EN | UK` localization.
- **M0 — Research Baseline Freeze (`MMG 2.4.2`)**: 28-file SHA-256 manifest (`docs/research/BASELINE_MANIFEST.json`), documentation of independent Grok sessions (`docs/research/INDEPENDENT_AI_EXPERIMENT_GROK.md`), and research roadmap (`docs/ROADMAP_RESEARCH.md`).
- **M1 Phase 1 — GRVL v0.1 (`src/grvl/`)**: Isolated validation layer with 5 check groups (17 checks), provenance tracking, and initial validation report (`docs/research/GRVL_VALIDATION_REPORT.md`).
- **Experiment E-01 (`src/grvl/experiments/E01ParityExperiment.ts`)**: Parity & geometric closure experiment for $n \in \{1..6, 1.5\}$ separating documentation errors from R2.1 code behavior (`docs/research/E01_PARITY_EXPERIMENT_REPORT.md`).
- **M1.0.1 — Documentation & Validation Refinement**: Exhaustive 10-code Provenance Auditor (`STRUCTURAL_INDEPENDENCE_AUDIT`), epistemic taxonomy mapping, split pairwise residuals (`GL_VS_SIMPSON`, `GL_VS_DISCRETE`, `SIMPSON_VS_DISCRETE`), annulus terminology clarification for even $n$, and `docs/research/EXPERIMENT_REGISTRY.md` (`docs/research/M1_0_1_REFINEMENT_REPORT.md`).
- **Documentation & Research Onboarding v1.0**: Updated `README.md`, navigation docs, `docs/AI_AGENT_GUIDE.md`, `CONTRIBUTING.md`, reproducible `package.json` scripts (`scripts/`), and headless GitHub Actions CI (`.github/workflows/ci.yml`).

---

## 3. Items Remaining `PENDING` / Requiring Verification

- **`GRVL-PI-03` (`PENDING`) — True External Independent Confirmation (`INDEPENDENT_EXTERNAL = 0`)**: Current cross-checks share the R2.1 coordinate root (`PARTIAL_SHARED_ROOT`). Genuine external independence is deferred to **M2**.
- **`GRVL-CS-04` (`PENDING`) — General 3D Self-Intersection Detector & Non-Canonical Thresholds**: `classifyGeometryState` is proven strictly for $n = 1, \text{twistOffset} = 0$. Self-contact/self-intersection thresholds for odd $n \ge 3$, even $n \ge 2$ (orientable strip with annulus topology), and $\text{twistOffset} \neq 0$ remain unverified.
- **Static / Runtime Code Independence Auditing**: `auditGrvlResults()` performs declarative structural auditing (`STRUCTURAL_INDEPENDENCE_AUDIT`), not AST or runtime call-graph verification.
- **Repository Licensing (`LICENSE`)**: Formal license selection and publication awaits project owner decision.
- **Extended Cross-Device & High-Density Mesh Stress Testing**: Systematic hardware testing on mobile/tablet touchscreens and grids beyond slider defaults ($N_u > 240, N_v > 48$).

---

## 4. Planned Research & Engineering Stages (NOT STARTED)

See also [`docs/ROADMAP_RESEARCH.md`](docs/ROADMAP_RESEARCH.md):

1. **M2 — Multi-Method Geometry Engine** (`PLANNED`, NOT STARTED): Independent alternative computational representations/solvers enabling `INDEPENDENT_EXTERNAL` confirmation in GRVL (`docs/architecture/MULTI_METHOD_GEOMETRY_ENGINE.md`).
2. **M3 — Agent Research Interface** (`PLANNED`): Stable headless JSON protocol and task runner for external AI agents (`docs/architecture/GEOMETRY_RESEARCH_ENVIRONMENT_FOR_AI.md`).
3. **M4 — Reproducible Geometry Experiments** (`PLANNED`): Standardized experiment bundles, passports, and reproducible execution archives building on `EXPERIMENT_REGISTRY.md`.
4. **M5 — New Geometry Objects** (`PLANNED`): Extending the architecture to additional surfaces (sphere, torus, right circular cylinder, helicoid/catenoid, etc.).
5. **Prototype Research Modules (`prototypes/` — `PLANNED` stubs only)**:
   - `prototypes/local-deformation/` — visually driven local deformation with verified mathematical parameter recording.
   - `prototypes/geometric-scanner/` — standalone virtual geometric surface inspection tool.
   - `prototypes/extended-analytical-tools/` — extended plotting, dependency analysis, and extrema search.
