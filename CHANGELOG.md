# Changelog

All notable stages of the **Möbius Geometry Stand** project documented in repository artifacts are summarized below without fabricated release dates or unverified metrics.

## Repository Cleanup & Architecture Preparation (Current)
- Aligned `package.json` metadata (`name`: `mobius-geometry-stand`, `version`: `2.4.0-r2.1`).
- Removed unconfirmed MIT license statement from `README.md` pending explicit owner decision on repository licensing.
- Corrected `README.md` directory tree, canonical parameterization domain, preset descriptions, and bottom 8-tab analytical console documentation.
- Reorganized `docs/` (`architecture/`, `mathematics/`, `verification/`, `ui-design/`, `research/`) and added full SHA-256 manifest covering all 15 files in `src/math/` (11 production modules + 4 test suites).
- Standardized `prototypes/` (`local-deformation`, `geometric-scanner`, `extended-analytical-tools`) as `PLANNED` documentation-only stubs without premature algorithm lock-in.
- Documented verification results and full `src/math/` SHA-256 comparison in `docs/verification/REPOSITORY_CLEANUP_REPORT.md`.

## UI/UX Redesign, Atlas Patterns & Multilingual Support (`RU | EN | UK`)
(Documented in `MOBIUS_UI_ATLAS_IMPLEMENTATION_REPORT.md`)
- Implemented three-zone split workspace (`Navbar`, `ParameterRail`, `View3D` + `ParameterSpace2D`, `AnalysisConsole`) with resizable panels and mobile drawer navigation.
- Added Reference vs Active comparison table (`src/utils/geometryCompare.ts`) and 65-node parametric cross-section SVG profiles (`Sections` tab).
- Implemented full `RU` (default), `EN`, and `UK` localization dictionaries (`src/locales/`) with `localStorage` persistence (`mobius-stand-lang`).
- Preserved all 11 production modules in `src/math/` byte-for-byte.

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
