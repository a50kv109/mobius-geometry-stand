# Möbius Geometry Stand — R2.1 Verification Report

**Version Verified:** `2.4.0-r2.1`  
**Active Default Preset:** `cfg|R=2|W=1|n=1|sx=1|sy=1|sz=1|tw=0|nu=120|nv=24` (`W = 1.0`, area `12.599643167717728`)  
**Fixed `NT-05` Benchmark (`GT-05`, `HYBRID`):** `R=2, W=0.8, n=1` (`NT05_REFERENCE_AREA = 10.070029830996873`)

---

## 1. Epistemic Classification Standard

To maintain strict mathematical honesty, every result in this report is classified into one of three distinct epistemic categories:

1. **Analytical / Structural Invariant (`PROVEN` / Structural)**: Properties established directly from exact closed-form formulas, algebraic identities (e.g., $\chi = V - E + F$, $k_1 k_2 = K$, $k_1 + k_2 = 2H$), static dependency boundaries, or combinatorial manifold rules on the finite quotient complex.
2. **Verified Numerical Computation (`VERIFIED-NUM`)**: Properties tested up to explicit machine/quadrature/discretization tolerances via Gauss-Legendre integration, 2D Composite Simpson quadrature, finite-difference checks, discrete Levi-Civita transport, or mesh refinement convergence ($O(h^2)$ decay). **Numerical agreement does not constitute an analytical theorem proof** across unverified continuous regions or arbitrary $n \neq 1$ embeddings.
3. **Engineering / Regression Check (Unit, Mutation & Browser)**: Automated checks confirming error guards, fault detection under deliberate mathematical mutations, build compilation, TypeScript typing, and live WebGL UI rendering.

---

## 2. Automated Unit & Mutation Test Suite (`19/19` Passing)

Command executed after all code and test edits:

```bash
npx --yes tsx --test src/math/mobius.test.ts src/math/topology.test.ts src/math/mutation.test.ts src/math/r2_1.test.ts
```

**Result:** `19 passed, 0 failed, 0 skipped` (exit code `0`).

| Suite | Subtests | Scope & Verification Type | Status |
| --- | --- | --- | --- |
| `src/math/mobius.test.ts` | 5 | Analytical vs central FD derivatives, `n=1` centerline $K(u,0)/H(u,0)$, `NT-05` & 16/32/64 GL bending convergence, 5 classical states + `twistOffset` isolation + `INVALID_DOMAIN` `NOT_EVALUATED`, inverse seam wrap & non-exhaustive preimage flag | **5/5 PASS** |
| `src/math/topology.test.ts` | 6 | `MESH-03 Basic` Möbius ($c=1, \chi=0, \beta_1=1, b=1, \omega=1$), cylinder control ($b=2, \omega=0$), disconnected $c=2 \implies \beta_1=\text{PENDING}$, odd-$n_v$ / pinch rejection, `SemanticId` vs 9-param `configurationId` IEEE-754 injectivity, orthogonal `NOT_EVALUATED` + 14 Golden Tests + SHA-256 Passport | **6/6 PASS** |
| `src/math/mutation.test.ts` | 4 | **Mutation 1:** sign-flip $r_{uv}$ caught by FD & centerline $K$; **Mutation 2:** corrupted `GlueMap` caught by `MESH-03`; **Mutation 3 (`A1`):** corrupted `+v` seam gluing fails $10^{-9}$ `GT-12` tolerance (`|seamNormalDot + 1| = 8.03e-3`), and $n=2$ orientable control returns $\det H = +1$; **Mutation 4 (`B1`):** inverted triangle / vertex spike caught by Gauss-Bonnet residual & discrete $K$ spike | **4/4 PASS** |
| `src/math/r2_1.test.ts` | 4 | **A1:** $2\pi$ vs $4\pi$ holonomy, flared cylinder ($K \neq 0, \det = +1$), $256 \to 512 \to 1024$ step convergence; **B1:** static zero-import check on `discreteGeometry.ts`, flat cylinder $K_{\text{disc}} \approx 0$, Möbius $O(h^2)$ decay; **E1:** exact `32×8` grid (no `64×16` clamp), `INVALID_GRID_PARAMS` guard, 14 scoped Golden Tests & Passport digest; **B1 Area:** 3-method area agreement & $O(h^2)$ convergence across `32×8..256×64` for both `W=0.8` (`NT-05`) and `W=1.0` | **4/4 PASS** |

---

## 3. Observed `GT-01..GT-14` Suite Telemetry (`R=2, W=1, n=1, nu=120, nv=24`)

All **14/14** checks pass (`Active/Hybrid: 13/13`, `Stand Invariants: 1/1`):

| ID | Scope | Epistemic Tag | Observed Residual | Tolerance | Status |
| --- | --- | --- | --- | --- | --- |
| `GT-01` | `ACTIVE_CONFIG` | `PROVEN` | `0.00e+0` | `0.00e+0` | **PASSED** |
| `GT-02` | `ACTIVE_CONFIG` | `PROVEN` | `0.00e+0` | `4.00e-14` | **PASSED** |
| `GT-03` | `ACTIVE_CONFIG` | `VERIFIED-NUM` | `1.67e-8` | `1.00e-6` | **PASSED** |
| `GT-04` | `ACTIVE_CONFIG` | `PROVEN` | `2.22e-16` | `1.00e-11` | **PASSED** |
| `GT-05` | `HYBRID` | `VERIFIED-NUM` | `1.42e-14` | `1.00e-5` | **PASSED** |
| `GT-06` | `ACTIVE_CONFIG` | `PROVEN` | `4.16e-17` | `1.00e-12` | **PASSED** |
| `GT-07` | `HYBRID` | `PROVEN` | `3.08e-16` | `1.00e-13` | **PASSED** |
| `GT-08` | `ACTIVE_CONFIG` | `PROVEN` | `0.00e+0` | `0.00e+0` | **PASSED** |
| `GT-09` | `ACTIVE_CONFIG` | `VERIFIED-NUM` | `9.71e-17` | `1.00e-11` | **PASSED** |
| `GT-10` | `ACTIVE_CONFIG` | `VERIFIED-NUM` | `2.73e-16` | `1.00e-8` | **PASSED** |
| `GT-11` | `STAND_INVARIANT` | `PROVEN` | `0.00e+0` | `0.00e+0` | **PASSED** |
| `GT-12` | `ACTIVE_CONFIG` | `VERIFIED-NUM` | `8.59e-17` | `1.00e-9` | **PASSED** |
| `GT-13` | `ACTIVE_CONFIG` | `VERIFIED-NUM` | `1.01e-12` | `1.00e-10` | **PASSED** |
| `GT-14` | `ACTIVE_CONFIG` | `VERIFIED-NUM` | `2.76e-4` | `5.21e-3` | **PASSED** |

---

## 4. Detailed Observed Metrics for `A1` and `B1`

### 4.1 `A1` Holonomy & 720° Diagnostics (`R=2, W=1, n=1`)

- **Centerline $2\pi$ (`v0=0`, 512 steps):** `seamNormalDot = -1`, `continuousNormalDot = -1`, `holonomyDeterminant = -1`, `intrinsicTransportAngleRad = 1.84e-16`, `identityRestorationResidual = 2`.
- **Centerline $4\pi$ (`v0=0`, 1024 steps):** `seamNormalDot = -1`, `continuousNormalDot = +1`, `holonomyDeterminant = +1`, `intrinsicTransportAngleRad = -1.65e-16`, `identityRestorationResidual = 8.59e-17`.
- **Offset $4\pi$ (`v0=0.5`, 1024 steps):** `isClosedOnQuotient = true`, `continuousNormalDot = +1`, `holonomyDeterminant = +1`, `intrinsicTransportAngleRad = 0.398118 rad`.
- **Flat Control Cylinder $2\pi$ (`v0=0`, 512 steps):** `seamNormalDot = +1`, `holonomyDeterminant = +1`, `intrinsicTransportAngleRad = 0`.
- **Flared Orientable Cylinder $2\pi$ (`flare=0.35`, `v0=0.5`, 512 steps):** `holonomyDeterminant = +1`, `intrinsicTransportAngleRad = 3.603 rad` (confirms curvature transport does not trigger false non-orientability).

### 4.2 `B1` Discrete Mesh Refinement Convergence (`R=2, W=1, n=1`)

Canonical Gauss-Legendre $32 \times 32$ reference area (`W=1.0`): `12.599643167717728` (and `10.070029830996859` on `NT-05` `W=0.8`; full comparison in `MOBIUS_R2_1_B1_AREA_INVESTIGATION.md`).

| Grid (`nu × nv`) | Interior Vertices | Discrete Area | Area Rel. Err vs GL | Gauss-Bonnet Residual | $L^2(K)$ Error | $L^2(\|H\|)$ Error | Mean Mismatch $M_{\text{dist}}$ |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `32 × 8` | 224 | `12.550249` | `3.920e-3` | `7.99e-14` | `1.346e-3` | `1.194e-3` | `4.77e-6` |
| `64 × 16` | 960 | `12.587271` | `9.820e-4` | `3.46e-13` | `4.378e-4` | `3.243e-4` | `6.55e-7` |
| `128 × 32` | 3968 | `12.596549` | `2.456e-4` | `1.45e-12` | `1.476e-4` | `9.093e-5` | `8.58e-8` |
| `256 × 64` | 16128 | `12.598869` | `6.141e-5` | `5.65e-12` | `5.085e-5` | `2.682e-5` | `1.10e-8` |

Refinement ratios observed from `32×8 → 64×16 → 128×32 → 256×64`:
- Area error decays by `3.99× → 4.00× → 4.00×` ($O(h^2)$).
- $L^2(K)$ error decays by `3.07× → 2.97× → 2.90×` (`> 2.5×` threshold).
- $L^2(|H|)$ error decays by `3.68× → 3.57× → 3.39×` (`> 2.5×` threshold).
- Mean vector mismatch decays to `1.10e-8` at `256×64`.
- Control flat cylinder (`32×8`, `K=0`): `sampledMaxDiscreteK < 1e-11`, `gaussBonnetResidual < 1e-11`.

### 4.3 Passport & Digest Consistency

On the canonical configuration, `buildGeometryPassport` produces:
- `version`: `"2.4.0-r2.1"`
- `verificationSummary`: `{ passed: 14, failed: 0, pending: 0, total: 14, activeConfigPassed: 13, activeConfigTotal: 13, standInvariantPassed: 1, standInvariantTotal: 1, status: "VERIFIED", configurationMatched: true }`
- `digestStatus`: `"COMPUTED"` (`sha256-1494278d9564ce8e1ef9ede146978ea8e20b96968afd0fc8b1ec29bad7a631ac`)

---

## 5. Build, Lint & Live Browser Verification

- **Build (`compile_applet`):** Succeeded cleanly (`vite build`).
- **Type Check (`lint_applet`):** Succeeded with zero TypeScript errors (`tsc --noEmit`).
- **Live Browser Inspection (`playwright-cli` on `http://localhost:3000`, `1440×900`):**
  - Console check: **0 errors, 0 warnings**.
  - Verified 3D Explorer renders with `Phase 2.4 R2.1` badge and valid status pills (`Input: OK`, `Mesh: OK`, `Geometry: VALID`, `Cond: WELL_CONDITIONED`, `Topology: CONFORMS_MOBIUS`).
  - Verified `Differential Analysis` view renders both R2.1 cards (`Frame Holonomy, Parallel Transport & 720° Test (R2.1 A1)` and `Independent Discrete Geometry & Mismatch Cross-Check (R2.1 B1)`).
  - Verified `Golden Tests` view displays `14 PASSED • 0 FAILED • 0 PENDING (out of 14 checks) — Active/Hybrid: 13/13 • Stand Invariants: 1/1` with scope badges (`ACTIVE_CONFIG`, `HYBRID`, `STAND_INVARIANT`), including `GT-14`.
  - Verified `Geometry JSON Passport` modal displays `version: "2.4.0-r2.1"`, `Math: VERIFIED`, `SHA-256: COMPUTED`, `holonomySummary`, and `discreteCrossCheck`.
