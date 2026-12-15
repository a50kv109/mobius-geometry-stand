# `MOBIUS_REMEDIATION_LOG_R1.md`
**Remediation & Mathematical Core Correction Log — Mobius Geometry Stand (Phase 2.3 R1.1)**

> **Audit Basis:** `/MOBIUS_IMPLEMENTATION_AUDIT_R1.md` and Phase 2.2–2.3 contracts (`/public/assets/aistudio/mobius_phase_2_3_errata_md_81758974.md`, `/public/assets/aistudio/mobius_final_contract_consistency_md_dc98a7cd.md`).  
> **Principle:** `ONE GEOMETRY | ONE CANONICAL GEOMETRY STATE | MANY CLIENTS` — `REASON OUTSIDE. VERIFY INSIDE.`

---

## 1. Critical & Architectural Defects Remediated

| Audit Defect | Root Cause in Initial R1 Prototype | Remediation Applied (R1.1) | File(s) |
|---|---|---|---|
| **Missing `h` in `ruv` & `h^2` in `rvv`; unilateral `O(h)` FD** | `evaluateMobiusDerivatives` divided `ruv` by `h * W_half` instead of `h * h * W_half` ($10^6\times$ understatement, distorting $K$ by $10^{12}\times$) and `rvv` by `W_half^2` without `h^2`. | Replaced finite-difference approximations with **exact closed-form analytical derivatives** (`ru`, `rv`, `ruu`, `ruv`, `rvv = {0,0,0}`) derived directly from `r(u, v) = ((R + w cos(alpha)) cos(u) * sx, (R + w cos(alpha)) sin(u) * sy, w sin(alpha) * sz)`, `w = (W/2) v`, `alpha = (n/2) u + twistOffset`. | `src/math/mobius.ts` |
| **Fake `(0,0,1)` normal on Jacobian collapse** | `computeLocalMetrics` returned fallback normal `(0, 0, 1)` when `jacobian === 0`, masking singular surfaces. | Added scale-invariant threshold `eps_reg = 1e-14 * L_char^2`; singular points return `isRegular: false`, `normal: {0,0,0}`, and `NaN` curvatures rather than fabricating a unit normal. | `src/math/mobius.ts` |
| **Unclassified domain vs degeneracy & missing orthogonal checks** | `W <= 0` / `R <= 0` threw `NaN` or misclassified `GeometryState = 'DEGENERATE'`; `n != 1` used heuristic `W > 3.5*R`. | Separated `InputValidationStatus`, `MeshValidationStatus`, `GeometryState`, `NumericalConditionStatus` (`kappa(I)` threshold `1e4` / `1e8`), and `TopologyConformanceStatus`. Restricted the 5-state classification strictly to `n = 1, twistOffset = 0`; `DEGENERATE` is reserved for actual Jacobian collapse (`minJ <= eps_reg`). | `src/types.ts`, `src/math/mobius.ts` |
| **Coarse `60x16` rectangle rule area** | `computeGlobalStats` ignored `nu/nv` and failed benchmark `NT-05` (`A_ref = 10.070029830996873`). | Added cached 32-point **Gauss-Legendre tensor quadrature** (`computeGaussLegendreArea`) with exact `dA = J du dv` over `[0, 2pi] x [-1, 1]`. | `src/math/quadrature.ts` |
| **No `GlueMap` / `MESH-03 Basic` topology engine** | `AnalysisPanel` hardcoded `Non-orientable (omega = 1)`; no edge adjacency, vertex stars, boundary loop count, or dual-graph BFS existed. | Implemented `validateGridParams`, `buildGlueMap`, `buildQuotientMesh` (`mobius` and `cylinder`), and `inspectMeshTopology` computing `(c, chi, beta1, b, omega)` from vertex stars `Lk(v)`, boundary consistency, and signed dual-graph BFS `(G*, tau)`. | `src/math/topology.ts`, `src/math/mesh.ts` |
| **Hardcoded `PASSED` Golden Tests & inverted `GT-02` residual** | `GT-03`, `GT-05..GT-09` returned static `PASSED`; `GT-02` computed `1 / minJ`. | Removed all stubs. Implemented genuine numerical & topological checks `GT-01..GT-09` with real residuals, tolerances, epistemic tags (`PROVEN`, `VERIFIED-NUM`, `OPEN-QUESTION`), and `PENDING` fallback for `GT-06` when `n != 1` or anisotropic. | `src/math/verification.ts` |
| **Static SHA-256 hash & non-injective `configurationId`** | `PassportModal` hardcoded empty-string SHA-256 (`sha256-e3b0c442...`); `configurationId` omitted `nv`, `scales`, `twistOffset`. | Implemented 4-tier identity (`SemanticId`, injective `configurationId` across all 9 parameters, FNV-1a `cacheKey`, real async Web Crypto `SHA-256` `contentDigest` over canonical sorted-key JSON excluding `timestamp`/`contentDigest`). | `src/math/canonicalState.ts`, `src/components/PassportModal.tsx` |
| **Duplicated geometry formula & missing `3D -> 2D` sync** | `View3D` duplicated `r(u,v)` math for marker, had no raycast click handler, and `ParameterSpace2D` drew a horizontal seam at `v=0` and ignored CSS-to-canvas DPI scaling. | `View3D` now calls `evaluateMobiusPosition` directly, performs `THREE.Raycaster` -> barycentric seed -> `solveLocalInverseMap` (damped Newton-Gauss with antiperiodic seam wrap `(u, v) ~ (u ± 2pi, -v)`) on surface click, and attaches `ResizeObserver`. `ParameterSpace2D` draws vertical red dashed seams at `u=0` and `u=2pi`, applies CSS scale ratios, adds `VIS-04` curvature heatmap, and runs in compact synced sidebar mode. | `src/math/inverseMap.ts`, `src/components/View3D.tsx`, `src/components/ParameterSpace2D.tsx` |
| **Experimental `n!=1` mixed into MVP & missing `n=1` states** | `Triple Twist (n=3)` appeared as a standard MVP preset while `AXIS_TOUCH`, `AXIS_CROSSED_EMBEDDED`, `SELF_CONTACT` had no presets. | Cataloged 6 MVP `n=1` presets covering all 5 achievable states plus `NT-05`, and isolated `Triple Twist (n=3)` and `Quintuple Twist (n=5)` under an explicit Experimental / Post-MVP section (`isExperimentalMode = true`). | `src/math/presets.ts`, `src/components/PresetsPanel.tsx` |
| **UI polish defects found in Browser Round 1** | Desktop `1440x900` wrapped the 5 nav buttons and subtitle onto 2 rows; compact 2D Atlas clipped `2pi (seam)` on right margin; mobile resize left WebGL viewport stale. | Tightened `Navbar.tsx` spacing with `whitespace-nowrap`, adjusted compact `padR`/`2π` labels in `ParameterSpace2D.tsx`, and added `ResizeObserver` + `absolute inset-0` mount container in `View3D.tsx`. | `src/components/Navbar.tsx`, `src/components/ParameterSpace2D.tsx`, `src/components/View3D.tsx` |

---

## 2. Files Created & Modified in R1.1

- **Created Modules**:
  - `src/math/quadrature.ts` — 16/32-point Gauss-Legendre integration and `NT05_REFERENCE_AREA`.
  - `src/math/inverseMap.ts` — `wrapMobiusDomain`, Level 2 `solveLocalInverseMap` (damped Newton-Gauss), Level 1 `findPreimageSet`.
  - `src/math/topology.ts` — `validateGridParams`, `buildGlueMap`, `buildQuotientMesh`, `inspectMeshTopology` (`MESH-03 Basic`).
  - `src/math/canonicalState.ts` — `buildCanonicalState`, `buildGeometryPassport`, 4-tier identity, canonical JSON serializer, Web Crypto SHA-256.
  - `src/math/mobius.test.ts` — 5 unit tests covering derivatives, centerline curvatures, `NT-05` quadrature, 5 states + domain validation, and inverse seam wrap / self-contact preimages.
  - `src/math/topology.test.ts` — 4 unit tests covering `MESH-03 Basic` Möbius vs control Cylinder, pinched/odd-`nv` rejection, 4-tier identity, SHA-256 digest, and `GT-01..GT-09`.
- **Modified Core & UI Modules**:
  - `src/types.ts`, `src/math/mobius.ts`, `src/math/mesh.ts`, `src/math/verification.ts`, `src/math/presets.ts`
  - `src/App.tsx`, `src/components/Navbar.tsx`, `src/components/View3D.tsx`, `src/components/ParameterSpace2D.tsx`, `src/components/AnalysisPanel.tsx`, `src/components/VerificationPanel.tsx`, `src/components/PresetsPanel.tsx`, `src/components/PassportModal.tsx`, `src/components/DocumentationModal.tsx`

---

## 3. Remaining Unimplemented / Post-MVP Items (Explicitly Left `PENDING`)

The following items from the broader Phase 2.2–2.3 roadmap remain **unimplemented** in R1.1 and are tracked honestly in `/MOBIUS_IMPLEMENTATION_STATUS_R1.md`:
- `CALC-04` (`2pi` / `4pi` cross-sectional curves) and `UI-03` (dedicated interactive section / Fourier spectrum charts).
- `CALC-03` / `VER-03` (discrete Gauss-Bonnet / cotangent mean curvature on triangulated mesh + mesh refinement convergence study).
- `SYS-03` (window/external Headless JSON-RPC / CLI API wrapper outside TypeScript module exports).
- `MESH-03 Extended` (triangle-triangle BVH / Möller-Trumbore geometric self-intersection collision verifier for arbitrary parameters).
