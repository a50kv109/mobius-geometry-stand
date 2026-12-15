# Möbius Geometry Stand — R2.1 Implementation Report

**Version:** `2.4.0-r2.1`  
**Phase:** `Phase R2.1 (A1 Holonomy + B1 Discrete Geometry + E1 Consistency)`  
**Canonical Parameterization:** Preserved (`n = 1`, $R=2, W=1$ classical benchmark `NT-05 = 10.070029830996873` untouched)  
**Scope Boundary:** Strictly limited to **R2.1** (`A1`, `B1`, `E1`). Phases **R2.2** (`B2`, `C1`, `C2`) and **R2.3** (`A2`, `D1`, `E2`, `A3`) were intentionally **not** implemented in this phase.

---

## 1. Architectural Overview

R2.1 extends the single canonical state pipeline (`ONE GEOMETRY | ONE CANONICAL GEOMETRY STATE | MANY CLIENTS`) in `src/math/canonicalState.ts` with three independent verification and consistency subsystems:

1. **A1 — Frame Holonomy, Levi-Civita Parallel Transport & 720° ($4\pi$) Test** (`src/math/holonomy.ts`)
2. **B1 — Independent Discrete Mesh Differential Geometry & Mismatch Cross-Verification** (`src/math/discreteGeometry.ts` + `src/math/crossVerification.ts`)
3. **E1 — Grid Resolution Consistency, Invalid-Domain Render Guard & Test Scope Separation** (`src/math/mobius.ts`, `src/math/verification.ts`, `src/math/canonicalState.ts`, `src/components/View3D.tsx`, `src/components/VerificationPanel.tsx`, `src/components/AnalysisPanel.tsx`)

All UI views (`3D Explorer`, `Differential Analysis`, `Golden Tests`, `Geometry JSON Passport`, `Navbar`, `DocumentationModal`) read exclusively from `MobiusCanonicalState` produced by `buildCanonicalState(params)` and `buildGeometryPassport(...)`.

---

## 2. Direction A1: Holonomy, Levi-Civita Transport & 720° (`4π`) Diagnostic

### 2.1 Mathematical Contract (`src/math/holonomy.ts`)

`evaluateCurveHolonomy(surface, v0, loopDomain, steps)` strictly separates three distinct geometric phenomena that are commonly conflated on non-orientable surfaces:

1. **Chart Seam Normal Reversal (`seamNormalDot`)**:  
   Evaluates the inner product of analytical chart normals across the quotient gluing map $v \mapsto \text{mapV}(v)$:
   $$\text{seamNormalDot} = \mathbf{n}_{\text{chart}}(2\pi, \text{mapV}(v_0)) \cdot \mathbf{n}_{\text{chart}}(0, v_0)$$
   For odd-twist Möbius strips ($\text{mapV}(v) = -v$), $\text{seamNormalDot} = -1$; for orientable cylinders ($\text{mapV}(v) = v$), $\text{seamNormalDot} = +1$.

2. **Intrinsic Levi-Civita Parallel Transport Angle ($\Delta\theta_{\text{LC}}$)**:  
   Along $u_k = \frac{k}{N} u_{\text{end}}$ ($u_{\text{end}} \in \{2\pi, 4\pi\}$), the continuous ambient normal $\mathbf{n}_{\text{cont}}(u_k)$ is tracked without artificial chart sign jumps ($\mathbf{n}_k \cdot \mathbf{n}_{k-1} \ge 0$). Tangent frame vector $\mathbf{e}_1$ is transported from $T_{p_{k-1}}M$ to $T_{p_k}M$ via the minimal $SO(3)$ Rodrigues rotation mapping $\mathbf{n}_{k-1} \to \mathbf{n}_k$ (`rotateMinimalNormal`), re-projected onto $T_{p_k}M$, and completed with $\mathbf{e}_2 = \mathbf{n}_k \times \mathbf{e}_1$.  
   At each step, the signed angle $\psi_k$ of $\mathbf{e}_1$ relative to the local Darboux curve frame $(\mathbf{t} = \mathbf{r}_u/\|\mathbf{r}_u\|,\; \mathbf{b}_{\text{surf}} = \mathbf{n}_k \times \mathbf{t})$ is unwrapped and accumulated into `intrinsicTransportAngleRad` ($\Delta\theta_{\text{LC}}$), capturing rotation induced purely by geodesic and Gaussian curvature.

3. **Closed-Loop $O(2)$ Holonomy Matrix ($H_\gamma$) & 720° Restoration**:  
   Upon return to the starting point on the quotient manifold ($u_{\text{end}} = 2\pi$ when $\text{mapV}(v_0) = v_0$, or $u_{\text{end}} = 4\pi$ for any $v_0$), the transported frame $[\mathbf{e}_1, \mathbf{e}_2]$ is expressed in the initial chart basis $C_0 = [\mathbf{u}_{1,0}, \mathbf{u}_{2,0}]$ ($\mathbf{u}_{1,0} \times \mathbf{u}_{2,0} = +\mathbf{n}_{\text{chart}}(0, v_0)$), yielding the $2\times 2$ matrix $H_\gamma \in O(2)$:
   - **Orientation character**: $\det(H_\gamma) \in \{+1, -1\}$ (`holonomyDeterminant`).
   - **Identity restoration residual**: $\|H_\gamma - I_2\|_F$ (`identityRestorationResidual`).

### 2.2 Distinguishing Curvature Rotation from Non-Orientability

`analyzeMobiusHolonomy(params)` and `GT-12` evaluate four loops plus a curved orientable control:
- **Möbius $2\pi$ centerline ($v=0$)**: $\det(H_{2\pi}) = -1$, $\text{seamNormalDot} = -1$, `continuousNormalDot = -1`.
- **Möbius $4\pi$ ($720^\circ$) centerline ($v=0$)**: $\det(H_{4\pi}) = +1$, `continuousNormalDot = +1`, $\|H_{4\pi} - I_2\|_F \to 0$.
- **Möbius $4\pi$ offset loop ($v=0.5$)**: closes on quotient with $\det(H_{4\pi}) = +1$ and non-zero $\Delta\theta_{\text{LC}} \neq 0$ (curvature transport).
- **Flat orientable cylinder ($K=0$)**: $\det(H_{\text{cyl}}) = +1$, $\Delta\theta_{\text{LC}} = 0$.
- **Flared orientable cylinder (`createFlaredCylinderSurfaceEvaluator`, $K \neq 0$)**: exhibits large $\Delta\theta_{\text{LC}} \neq 0$ yet strictly satisfies $\det(H) = +1$, proving the stand distinguishes intrinsic curvature rotation from orientation-reversing holonomy.

---

## 3. Direction B1: Independent Discrete Mesh Geometry & Cross-Verification

### 3.1 Strict Isolation Invariant (`src/math/discreteGeometry.ts`)

`src/math/discreteGeometry.ts` computes differential geometry **exclusively from raw vertex positions (`Float64Array`) and triangle face indices (`Array<[number, number, number]>`)**. It enforces a strict structural boundary:
- **Zero imports** from `mobius.ts`, `quadrature.ts`, `holonomy.ts`, or `inverseMap.ts` (asserted statically by regex check in `src/math/r2_1.test.ts`).

For every triangle $(A, B, C)$:
- Computes stable interior angles $\alpha, \beta, \gamma$ via `atan2(||u x v||, u . v)`.
- Accumulates **Meyer et al. (2003) mixed Voronoi / obtuse-triangle areas** $A_{\text{mixed}}(v)$.
- Accumulates symmetric edge cotangents $w_{ij} = \cot\alpha_{ij} + \cot\beta_{ij}$ (clamped safely away from $\sin\theta \to 0$).
- Evaluates on every **interior** vertex $v$:
  - Angle-defect Gaussian curvature: $K_{\text{disc}}(v) = (2\pi - \sum_f \theta_{v,f}) / A_{\text{mixed}}(v)$.
  - Cotangent Laplacian mean curvature normal vector:
    $$\mathbf{H}_{\text{disc}}(v) = \frac{1}{2 A_{\text{mixed}}(v)} \sum_{j \in N(v)} (\cot\alpha_{vj} + \cot\beta_{vj})(\mathbf{x}_v - \mathbf{x}_j) \approx 2 H \mathbf{n}$$
    Because $w_{vj}$ depends solely on interior triangle angles, $\mathbf{H}_{\text{disc}}(v)$ and $|\mathbf{H}_{\text{disc}}(v)|/2$ remain valid on **non-orientable** quotient meshes without requiring a globally consistent outward normal orientation.
  - Discrete interior bending energy density: $(4 |H_{\text{disc}}|^2 - 2 K_{\text{disc}}) A_{\text{mixed}}(v)$.
- Evaluates on every **boundary** vertex $v$:
  - Geodesic turning defect: $\kappa_{g,\text{disc}}(v) = \pi - \sum_f \theta_{v,f}$.
- Computes the intrinsic discrete Gauss-Bonnet sum and compares against Euler characteristic $\chi_{\text{mesh}} = |V| - |E| + |F|$:
  $$\sum_{v \in \text{int}} \delta_v + \sum_{v \in \partial} \kappa_{g,\text{disc}}(v) = 2\pi\chi_{\text{mesh}}$$

### 3.2 Cross-Verification & Mismatch Principle Bridge (`src/math/crossVerification.ts`)

`crossVerifyDiscreteVsAnalytical(params, quadratureArea)` compares the discrete quotient mesh fields (`computeDiscreteMeshGeometry`) against analytical local metrics (`computeLocalMetrics`) at all interior vertices:
- Area-weighted $L^2$ and $L^\infty$ discrepancies for $K$ (`l2ErrorK`, `maxErrorK`) and $|H|$ (`l2ErrorAbsH`, `maxErrorAbsH`).
- Relative area discrepancy (`areaRelativeDiff`) vs 32×32 Gauss-Legendre quadrature.
- **Mismatch Principle alignment** at non-inflection interior vertices ($|H_{\text{ana}}| > 10^{-3}/L_{\text{char}}$):
  $$M_{\text{dist}}(v) = 1 - \frac{|\langle \mathbf{H}_{\text{disc}}(v), \mathbf{n}_{\text{ana}}(v) \rangle|}{\|\mathbf{H}_{\text{disc}}(v)\|_2}$$
  reporting area-weighted `meanVectorMismatch` and `maxVectorMismatch`.

---

## 4. Direction E1: Grid Consistency, Render Guards & Test Scope Separation

1. **Exact Grid Resolution in `computeGlobalStats` (`src/math/mobius.ts`)**:  
   Removed silent `Math.max(64, params.nu)` and `Math.max(16, params.nv)` clamping. Valid grids (`nu >= 16`, `nv >= 4`, `nv` even) now evaluate on the exact `params.nu × params.nv` grid (`sampleGridNu = params.nu`, `sampleGridNv = params.nv`). Invalid grids (`!hasValidGrid`) return `sampleGridNu: 0`, `sampleGridNv: 0`, `NaN` discrete grid aggregates, and `numericalCondition: 'NOT_EVALUATED'` (matching `INVALID_GRID_PARAMS` in `buildCanonicalState`).
2. **3D Render Guard (`src/components/View3D.tsx`)**:  
   Added explicit validation via `validateInputs(params)` and `validateGridParams(params)` prior to calling `generateMobiusMesh(params)`, preventing invalid-domain or invalid-grid geometry generation in WebGL.
3. **Golden Test Scope Separation (`src/types.ts`, `src/math/verification.ts`, `src/math/canonicalState.ts`, `src/components/VerificationPanel.tsx`)**:  
   Every `GoldenTestResult` carries `testScope: 'ACTIVE_CONFIG' | 'STAND_INVARIANT' | 'HYBRID'`:
   - `ACTIVE_CONFIG`: `GT-01..GT-04`, `GT-06`, `GT-08..GT-10`, `GT-12`, `GT-13` (10 tests)
   - `HYBRID`: `GT-05` (includes `NT-05` canonical area reference alongside active regularity), `GT-07` (includes `W=4R` identity alongside active seam continuity) (2 tests)
   - `STAND_INVARIANT`: `GT-11` (stand-wide twist isolation, `NOT_EVALUATED` orthogonality, disconnected $\beta_1$ guard) (1 test)
   `GeometryPassport.verificationSummary` and `VerificationPanel` display both overall counts (`13/13`) and scoped counters (`Active/Hybrid: 12/12 • Stand Invariants: 1/1`).
4. **Passport & UI Integration (`src/components/AnalysisPanel.tsx`, `src/components/Navbar.tsx`, `src/components/DocumentationModal.tsx`)**:  
   - Added two R2.1 diagnostic cards to `AnalysisPanel.tsx`: `Frame Holonomy, Parallel Transport & 720° Test (R2.1 A1)` and `Independent Discrete Geometry & Mismatch Cross-Check (R2.1 B1)`.
   - Extended `GeometryPassport` (`version: '2.4.0-r2.1'`) with `holonomySummary`, `discreteCrossCheck`, and scoped `verificationSummary` inside the SHA-256 hashed payload.

---

## 5. Modified & Added Files

| File | Role in R2.1 |
| --- | --- |
| `src/types.ts` | Added `HolonomyLoopSummary`, `HolonomyAnalysisResult`, `DiscreteMeshGeometrySummary`, `DiscreteVsAnalyticalComparison`, `GoldenTestScope`; extended `MobiusCanonicalState`, `GoldenTestResult`, `GeometryPassport`. |
| `src/math/holonomy.ts` *(new)* | `A1` parallel transport, seam normal dot, $O(2)$ closed-loop holonomy, flat & flared orientable cylinder controls, `analyzeMobiusHolonomy`. |
| `src/math/discreteGeometry.ts` *(new)* | `B1` strictly isolated triangle-mesh discrete geometry engine (mixed Voronoi areas, angle-defect $K$, cotangent $\mathbf{H}_{\text{disc}}$, Gauss-Bonnet sum). |
| `src/math/crossVerification.ts` *(new)* | `B1` analytical-vs-discrete cross-verification bridge ($L^2/L^\infty$ curvature errors & Mismatch Principle $M_{\text{dist}}$). |
| `src/math/mobius.ts` | `E1` exact `nu × nv` grid evaluation in `computeGlobalStats` + invalid-grid `NOT_EVALUATED` guard. |
| `src/math/canonicalState.ts` | Wired `holonomy`, `discreteComparison`, Passport `2.4.0-r2.1` summaries & scoped test counters. |
| `src/math/verification.ts` | Added `testScope` to `GT-01..GT-11`; implemented `GT-12` (`R2.1-A1`) and `GT-13` (`R2.1-B1`). |
| `src/components/View3D.tsx` | Added `validateInputs` / `validateGridParams` guard before mesh construction. |
| `src/components/AnalysisPanel.tsx` | Added `R2.1 A1` Holonomy and `R2.1 B1` Discrete Geometry & Mismatch diagnostic cards. |
| `src/components/VerificationPanel.tsx` | Added `testScope` badges (`ACTIVE_CONFIG`, `HYBRID`, `STAND_INVARIANT`) and scoped summary counters. |
| `src/components/Navbar.tsx`, `src/components/DocumentationModal.tsx` | Updated phase label (`Phase 2.4 R2.1`) and specification documentation for R2.1 contracts. |
| `src/math/r2_1.test.ts` *(new)*, `src/math/topology.test.ts`, `src/math/mutation.test.ts` | Added R2.1 unit & mutation tests (`Mutation 3`, `Mutation 4`, and 3 dedicated R2.1 suites). |
