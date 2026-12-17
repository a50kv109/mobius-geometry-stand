# Changelog

All notable stages of the **Möbius Geometry Stand (MMG)** project documented in repository artifacts are summarized below. Historical stages are preserved intact.

---

## Documentation & Research Onboarding v1.0 (2026-12-17)
(Documented in `docs/research/DOCUMENTATION_ONBOARDING_V1_REPORT.md`)
- Rebuilt `README.md` to reflect the actual repository architecture (`src/math/`, `src/developable/`, `src/cutting/`, `src/grvl/`, `src/mmgv/`, `src/components/`, `src/locales/`, `src/utils/`, `scripts/`, `docs/`, `prototypes/`), clearly separating `IMPLEMENTED`, `VERIFIED`, and `PLANNED` capabilities, explaining GRVL and Provenance Auditor honestly, and highlighting E-01 as the first exemplar research experiment.
- Created `docs/AI_AGENT_GUIDE.md` with full onboarding, architecture map, verified headless commands, experimental protocol (`E-02` template), and mandatory epistemic rules for AI agents.
- Created `CONTRIBUTING.md` covering frozen R2.1 core rules, tests, provenance requirements, hypothesis framing, and negative/`PENDING` result retention.
- Updated navigation documents (`docs/research/README.md`, `docs/verification/README.md`, `docs/architecture/README.md`, `docs/architecture/VERIFICATION_STATUS.md`, `docs/ROADMAP_RESEARCH.md`, `ROADMAP.md`, `CHANGELOG.md`).
- Added reproducible headless scripts (`test`, `test:grvl`, `test:e01`, `test:golden`, `run:e01`, `verify:baseline`) in `package.json` with lightweight runners in `scripts/` (`runGoldenTests.ts`, `verifyBaselineManifest.ts`) and minimal GitHub Actions CI in `.github/workflows/ci.yml`.
- Verified frozen R2.1 core integrity (`28/28` files, aggregate SHA-256 `a9a454f5033598a46f0b45c56478baefd1bfbeb75ecfb3d7997f0c7053c97087`).

## MMG M1.0.1 — Documentation & Validation Refinement (2026-12-17)
(Documented in `docs/research/M1_0_1_REFINEMENT_REPORT.md`, `docs/research/EXPERIMENT_REGISTRY.md`, `docs/architecture/GRVL_V0_1_SPEC.md`)
- Corrected parity phrasing in `docs/architecture/GRVL_V0_1_SPEC.md` (separating integer parity $2k$ / $2k+1$ from code twist rate $k_{\text{rate}} = n / 2$).
- Refined even-$n$ terminology to **«ориентируемая полоса с топологией аннулюса»** (explicitly distinguishing annulus topology from $K < 0$ twisted ruled geometry, flat cylinder $K \equiv 0$, and unverified 3D self-intersections); appended a dated M1.0.1 addendum to `docs/research/E01_PARITY_EXPERIMENT_REPORT.md` without altering original E-01 results.
- Upgraded `auditGrvlResults()` in `src/grvl/provenanceValidator.ts` to validate all mandatory contract fields (10 violation classes), declare `auditCapability: 'STRUCTURAL_INDEPENDENCE_AUDIT'` with explicit limitations, and export `mapIndependenceLevelToEpistemicTaxonomy()`.
- Preserved separate pairwise residuals (`GL_VS_SIMPSON`, `GL_VS_DISCRETE`, `SIMPSON_VS_DISCRETE`) with individual tolerances and estimator provenance in `GRVL-DIM-01` and `GRVL-SI-03`.
- Added tests `GRVL-12..GRVL-14` (`14/14` GRVL tests, `98/98` total `node:test`) and created `docs/research/EXPERIMENT_REGISTRY.md` registering **E-01**.

## Experiment E-01 — Parity and Geometric Closure of Parameter `n` (2026-12-17)
(Documented in `docs/research/E01_PARITY_EXPERIMENT_REPORT.md`, `src/grvl/experiments/E01ParityExperiment.ts`)
- Investigated the contradictory phrasing «нечётное $n = 2k$» from `GRVL_V0_1_SPEC.md:77` without modifying the frozen R2.1 core or altering the spec prior to completion.
- Built standalone experiment script `src/grvl/experiments/E01ParityExperiment.ts` and 4 automated tests (`E01-01..E01-04`, `4/4 PASS`) comparing arithmetic parity and geometric closure for $n \in \{1, 2, 3, 4, 5, 6\}$ and control $n = 1.5$.
- Established that the error existed strictly in documentation (notation collision with local variable `k = n / 2`), while R2.1 domain validation (`n % 2 === 0`) and geometry computations behave correctly.

## MMG M1 Phase 1 — Geometry Result Validation Layer `GRVL v0.1` (2026-12-17)
(Documented in `docs/architecture/GRVL_V0_1_SPEC.md`, `docs/research/GRVL_VALIDATION_REPORT.md`)
- Implemented isolated validation layer in `src/grvl/` (5 validation groups, 17 checks: Analytical Invariants, Dimensionless Validation, Scale Invariance, Critical State Validation, Provenance & Independence).
- Added initial `auditGrvlResults()` provenance auditor and 11 GRVL tests (`GRVL-01..GRVL-11`), confirming `15 PASS / 0 FAIL / 2 PENDING` (`GRVL-CS-04`, `GRVL-PI-03`) with `0` provenance violations and `28/28` R2.1 core integrity preserved.

## MMG M0 — Research Baseline Freeze `MMG 2.4.2` (2026-12-17)
(Documented in `docs/research/MMG_RESEARCH_BASELINE.md`, `docs/research/BASELINE_MANIFEST.json`, `docs/research/INDEPENDENT_AI_EXPERIMENT_GROK.md`, `docs/ROADMAP_RESEARCH.md`)
- Froze the 28-file mathematical baseline (`src/math/*`, `src/developable/*`, `src/cutting/*`) in `docs/research/BASELINE_MANIFEST.json` with aggregate SHA-256 `a9a454f5033598a46f0b45c56478baefd1bfbeb75ecfb3d7997f0c7053c97087`.
- Documented the two independent headless Grok AI research sessions and error self-corrections (`INDEPENDENT_AI_EXPERIMENT_GROK.md`).
- Established architectural specifications for GRVL, Multi-Method Geometry Engine (M2), AI Research Environment (M3), and the M0–M5 research roadmap.

## Integrated Geometry Stand `MMG 2.4` / `2.4.1` (2026-12-16)
(Documented in `docs/architecture/SYSTEM_ARCHITECTURE.md`, `docs/architecture/VERIFICATION_STATUS.md`, `docs/architecture/PROJECT_CHECKPOINT.md`)
- Integrated MMGV (`src/mmgv/`), `GeometryRepresentationBus`, `MobiusSeam` audit, `ElementInspectorPanel`, developable strips (`src/developable/`), and Stage C1.1 cutting/material identity (`src/cutting/`).
- Added workspace layout refinements (Focus 3D, collapsible parameter rail, responsive layout) and refined deformation/seam-cut semantics (`normal_bend`, `intentional_cut`, `createIsometricHingeFoldStrip`).

## Repository Cleanup & Architecture Preparation
(Documented in `docs/verification/REPOSITORY_CLEANUP_REPORT.md`)
- Aligned `package.json` metadata (`name`: `mobius-geometry-stand`, `version`: `2.4.0-r2.1`).
- Removed unconfirmed MIT license statement pending explicit owner decision on repository licensing.
- Reorganized `docs/` (`architecture/`, `mathematics/`, `verification/`, `ui-design/`, `research/`) and added initial 15-file SHA-256 manifest for `src/math/`.
- Standardized `prototypes/` (`local-deformation`, `geometric-scanner`, `extended-analytical-tools`) as `PLANNED` documentation-only stubs.

## UI/UX Redesign, Atlas Patterns & Multilingual Support (`RU | EN | UK`)
(Documented in `MOBIUS_UI_ATLAS_IMPLEMENTATION_REPORT.md`)
- Implemented three-zone split workspace (`Navbar`, `ParameterRail`, `View3D` + `ParameterSpace2D`, `AnalysisConsole`) with resizable panels and mobile drawer navigation.
- Added Reference vs Active comparison table (`src/utils/geometryCompare.ts`) and 65-node parametric cross-section SVG profiles (`Sections` tab).
- Implemented full `RU` (default), `EN`, and `UK` localization dictionaries (`src/locales/`) with `localStorage` persistence (`mobius-stand-lang`).

## Phase R2.1 (`2.4.0-r2.1` — Mathematical Verification & Cross-Check)
(Documented in `MOBIUS_R2_1_IMPLEMENTATION_REPORT.md`, `MOBIUS_R2_1_VERIFICATION_REPORT.md`, `MOBIUS_R2_1_B1_AREA_INVESTIGATION.md`)
- Added frame holonomy, Levi-Civita parallel transport, and 720° ($4\pi$) non-orientability restoration (`src/math/holonomy.ts`, `GT-12`).
- Added isolated discrete triangle-mesh geometry engine (`src/math/discreteGeometry.ts`, `src/math/crossVerification.ts`, `GT-13`, `GT-14`) and 2D Simpson area cross-check.
- Enforced exact discrete grid fidelity without silent clamping (`E1`) and resolved NT-05 area reference comparison ($W = 0.8$ vs $W = 1.0$).

## Phase R1.2 (Consistency & Identity Hardening)
(Documented in `MOBIUS_R1_2_CONSISTENCY_PATCH.md`, `MOBIUS_R1_2_VERIFICATION_REPORT.md`)
- Isolated experimental `twistOffset != 0` configurations as `UNCLASSIFIED_EXPERIMENTAL`.
- Enforced orthogonal `NOT_EVALUATED` state on invalid domains and guarded `beta1` computation on disconnected complexes (`c != 1`).
- Enforced injective 9-parameter IEEE-754 `configurationId` and real Web Crypto SHA-256 digest in `buildGeometryPassport`.

## Phase R1 / R1.1 (Initial Audit & Math Core Remediation)
(Documented in `MOBIUS_IMPLEMENTATION_AUDIT_R1.md`, `MOBIUS_MATHEMATICAL_VERIFICATION_R1.md`, `MOBIUS_REMEDIATION_LOG_R1.md`)
- Replaced inaccurate finite-difference curvature estimates with exact analytical derivatives (`src/math/mobius.ts`).
- Implemented `GlueMap` quotient topology inspection (`MESH-03 Basic`, `src/math/topology.ts`), Gauss-Legendre quadrature (`src/math/quadrature.ts`), local Newton-Gauss inverse map (`src/math/inverseMap.ts`), and canonical state / Golden Tests (`GT-01..GT-11`).
