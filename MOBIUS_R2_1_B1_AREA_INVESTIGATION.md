# Möbius Geometry Stand — R2.1 B1 Surface Area Discrepancy Investigation Report

**Date:** 2026-12-14  
**Scope:** Investigation of the `~25.1%` difference between `NT-05` (`10.070029830996873`) and the reported discrete/GL area (`12.5996431677`), 6-point geometry audit, independent 3rd-method cross-check, code fixes in `crossVerification.ts` / `quadrature.ts` / `verification.ts`, and `GT-14`.  
**Preserved Invariants:** Canonical `n = 1` parameterization, `A1` holonomy, `E1` grid/test scope separation, and `discreteGeometry.ts` zero-import isolation remain untouched.

---

## 1. Executive Conclusion & Root Cause

### 1.1 Primary Root Cause of the `25.1%` Difference (`10.0700` vs `12.5996`)
**There is no mathematical bug in `discreteGeometry.ts`, `buildQuotientMesh`, `GlueMap`, triangle area evaluation, or `computeGaussLegendreArea`.**  
The `25.1%` discrepancy in `MOBIUS_R2_1_VERIFICATION_REPORT.md` resulted from comparing **two different strip widths $W$**:

| Source / Symbol | Configuration | Exact / Converged Area | Ratio vs `W = 0.8` |
| --- | --- | --- | --- |
| `NT05_REFERENCE_AREA` (`src/math/quadrature.ts:196`, `GT-05`) | **`R = 2.0, W = 0.8, n = 1`** (`presets.ts` #6 `nt05-benchmark`) | **`10.070029830996873`** | `1.0000×` |
| Default UI preset (`presets.ts` #1 `canonical`), `stats`, `GT-13` | **`R = 2.0, W = 1.0, n = 1`** (`presets.ts` #1 `canonical`) | **`12.599643167717728`** | **`1.2512×` (`+25.12%`)** |

Because `GT-05` (`HYBRID` scope) evaluates `NT-05` on hardcoded `refParams` (`R = 2.0, W = 0.8`), while `GT-13` and `discreteComparison` evaluated the active default preset (`R = 2.0, W = 1.0`), citing `NT-05 = 10.070029830996873` in the verification report header alongside `12.5996431677` created a false `25.1%` contradiction across mismatched configurations ($1.0 / 0.8 = 1.25$).

When both analytical and discrete evaluators are run on the **same** configuration:
- On **`R = 2, W = 0.8, n = 1`**: Gauss-Legendre (`10.070029830996859`), independent 3rd methods (`10.070029830996866` / `10.070029831118706`), and discrete `B1` (`10.030228 → 10.060061 → 10.067537 → 10.069406`) converge to **`10.07002983...`** at exact $O(h^2)$ rate (`4.00×` error reduction per doubling).
- On **`R = 2, W = 1.0, n = 1`**: Gauss-Legendre (`12.599643167717728`), independent 3rd methods (`12.599643167717762` / `12.599643168106889`), and discrete `B1` (`12.550249 → 12.587271 → 12.596549 → 12.598869`) converge to **`12.59964317...`** at exact $O(h^2)$ rate (`4.00×` error reduction per doubling).

### 1.2 Real Engineering Defects Found & Fixed During the Audit
While the `25.1%` difference was a `W=0.8` vs `W=1.0` configuration mismatch, inspecting all 6 items uncovered **two genuine code defects in `src/math/crossVerification.ts`** (neither in `discreteGeometry.ts`):

1. **Silent `areaRelativeDiff = 0` Fallback (`src/math/crossVerification.ts` lines 134–139 before fix):**  
   When `crossVerifyDiscreteVsAnalytical(params)` was called without the optional `quadratureArea` argument, `refArea` fell back to `discSummary.totalDiscreteArea`, silently returning `areaRelativeDiff = 0` instead of comparing against analytical quadrature.
2. **`Float32Array` Quantization Breakdown on Fine `256×64` Grids (`src/math/crossVerification.ts` lines 35–45 before fix):**  
   `crossVerification.ts` extracted canonical positions from `buildMobiusMeshGeometry(params).vertices` (a WebGL `Float32Array`), introducing $\sim 10^{-7}$ single-precision quantization into `Float64Array` discrete curvature stencils. On `256×64`, where edge lengths are $h \approx 0.03$, $O(\varepsilon_{32}/h^2)$ quantization corrupted $L^2(|H|)$ from `9.96e-5` (`128×32`) UP to `1.52e-4` (`256×64`), breaking refinement convergence!

---

## 2. Six-Point Forensic Audit Results

1. **Vertex Parameterization (`mesh.ts` vs `mobius.ts`):**  
   Grid nodes use identical $u_i = \frac{2\pi i}{N_u}$ ($i = 0 \dots N_u - 1$) and $v_j = -1 + \frac{2j}{N_v}$ ($j = 0 \dots N_v$) in `evaluateMobiusPosition(u, v, params)` over $[0, 2\pi] \times [-1, 1]$. No half-width factor $2\times$ or domain mismatch exists between `buildMobiusMeshGeometry` and `computeLocalMetrics`.
2. **`GlueMap` & Seam Gluing $v \to -v$ (`topology.ts`):**  
   `buildGlueMap(nu, nv, 'mobius')` identifies `(nu, j) ~ (0, nv - j)`. Checked across all `nv + 1` seam pairs on every grid: $\max_j \|\mathbf{r}(2\pi, v_j) - \mathbf{r}(0, -v_j)\|_2 = 6.15 \times 10^{-16}$ (`W=1.0`) and $5.90 \times 10^{-16}$ (`W=0.8`).
3. **Triangle Duplication / Skipping (`topology.ts`, `discreteGeometry.ts`):**  
   On `32×8`, `64×16`, `128×32`, `256×64`: `faces.length === 2 * nu * nv` exactly (`512`, `2048`, `8192`, `32768`); sorted canonical vertex-set count equals `faces.length` (0 duplicate triangles, 0 skipped cells); `isManifold === true`, $\chi = 0$, $b = 1$, $\omega = 1$; and $\sum_v A_{\text{mixed}}(v) = \sum_T A_T$ to floating-point precision (`~1e-14`).
4. **Triangle Area Formula in $\mathbb{R}^3$ (`discreteGeometry.ts`):**  
   Computes exact Euclidean area $A_T = \frac{1}{2}\|(\mathbf{x}_B - \mathbf{x}_A) \times (\mathbf{x}_C - \mathbf{x}_A)\|_2$ purely from raw 3D coordinates and triangle indices, with zero artificial scaling constants.
5. **Analytical vs Discrete Configuration Correspondence (`crossVerification.ts` & `GT-05`):**  
   - Fixed `crossVerification.ts` to compute `Float64Array` positions directly via `evaluateMobiusPosition` (fixing the `256×64` `Float32` noise bug) and to compute `computeGaussLegendreArea(params, 32)` whenever `quadratureArea` is omitted (eliminating the deceptive `areaRelativeDiff = 0` fallback).
   - Updated `GT-05` (`NT-05`) description and `details` to explicitly display both `Fixed NT-05 (W=0.8)` and `Active config (W=...)`.
6. **Independent Third-Method Verification of Surface Area:**  
   Because coordinate curves on isotropic $n=1$ Möbius strip are orthogonal ($F = \mathbf{r}_u \cdot \mathbf{r}_v = 0$), the exact area element is $J(u,v) = w\sqrt{(R + w v \cos\frac{u}{2})^2 + \frac{1}{4}w^2 v^2}$ ($w = W/2$). Two independent numerical methods outside `Gauss-Legendre` and `discreteGeometry.ts` were evaluated:
   - **Method 3A (Exact closed-form $v$-antiderivative + 512-pt periodic trapezoidal rule in $u$)**
   - **Method 3B (`computeSimpsonArea` in `src/math/quadrature.ts` — 2D Composite Simpson quadrature)**

   | Configuration | Method 1: GL `32×32` | Method 1: GL `64×64` | Method 3A: Exact-$v$ + Trap-512 | Method 3B: 2D Simpson `256×64` | `NT05_REFERENCE_AREA` |
   | --- | --- | --- | --- | --- | --- |
   | **`R=2, W=0.8, n=1`** | `10.070029830996859` | `10.070029830996840` | `10.070029830996866` | `10.070029831118706` | `10.070029830996873` |
   | **`R=2, W=1.0, n=1`** | `12.599643167717728` | `12.599643167717770` | `12.599643167717762` | `12.599643168106889` | *(N/A: `W=0.8` only)* |

---

## 3. Before vs After Fix: Mesh Refinement Convergence (`32×8` to `256×64`)

### 3.1 Effect of the `Float32` → `Float64` Bridge Fix (`R=2, W=1.0, n=1`)

| Grid | Before Fix (`Float32` `mesh.ts`): $L^2(K)$ / $L^2(\|H\|)$ | After Fix (`Float64` bridge): $L^2(K)$ / $L^2(\|H\|)$ | Before Fix `areaRelativeDiff` (no arg) | After Fix `areaRelativeDiff` (no arg) |
| --- | --- | --- | --- | --- |
| `32 × 8` | `1.346e-3` / `1.194e-3` | `1.346e-3` / `1.194e-3` | `0` *(silent fallback bug)* | `3.920e-3` |
| `64 × 16` | `4.378e-4` / `3.245e-4` | `4.378e-4` / `3.243e-4` | `0` *(silent fallback bug)* | `9.820e-4` (`3.99×`) |
| `128 × 32` | `1.499e-4` / `9.962e-5` | `1.476e-4` / `9.093e-5` | `0` *(silent fallback bug)* | `2.456e-4` (`4.00×`) |
| `256 × 64` | `1.093e-4` / **`1.523e-4` (broken)** | **`5.085e-5` / `2.682e-5` (monotonic $O(h^2)$)** | `0` *(silent fallback bug)* | **`6.141e-5` (`4.00×`)** |

### 3.2 Full Corrected Convergence Table — Both Configurations (`32×8` → `256×64`)

**Configuration A: `R = 2.0, W = 0.8, n = 1` (`NT-05`, GL `32×32` = `10.070029830996859`)**

| Grid (`nu × nv`) | Discrete Area $\sum A_T$ | Rel. Error vs GL | Decay Ratio | GB Residual | $L^2(K)$ | $L^2(\|H\|)$ | Mean $M_{\text{dist}}$ |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `32 × 8` | `10.03022840` | `3.952e-3` | `—` | `7.86e-14` | `1.043e-3` | `1.207e-3` | `2.55e-6` |
| `64 × 16` | `10.06006116` | `9.899e-4` | `3.99×` | `3.33e-13` | `3.265e-4` | `3.183e-4` | `3.45e-7` |
| `128 × 32` | `10.06753652` | `2.476e-4` | `4.00×` | `1.40e-12` | `1.074e-4` | `8.533e-5` | `4.48e-8` |
| `256 × 64` | `10.06940643` | `6.191e-5` | `4.00×` | `5.68e-12` | `3.650e-5` | `2.375e-5` | `5.70e-9` |

**Configuration B: `R = 2.0, W = 1.0, n = 1` (`canonical`, GL `32×32` = `12.599643167717728`)**

| Grid (`nu × nv`) | Discrete Area $\sum A_T$ | Rel. Error vs GL | Decay Ratio | GB Residual | $L^2(K)$ | $L^2(\|H\|)$ | Mean $M_{\text{dist}}$ |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `32 × 8` | `12.55024866` | `3.920e-3` | `—` | `7.99e-14` | `1.346e-3` | `1.194e-3` | `4.77e-6` |
| `64 × 16` | `12.58727082` | `9.820e-4` | `3.99×` | `3.46e-13` | `4.378e-4` | `3.243e-4` | `6.55e-7` |
| `128 × 32` | `12.59654860` | `2.456e-4` | `4.00×` | `1.45e-12` | `1.476e-4` | `9.093e-5` | `8.58e-8` |
| `256 × 64` | `12.59886943` | `6.141e-5` | `4.00×` | `5.65e-12` | `5.085e-5` | `2.682e-5` | `1.10e-8` |

---

## 4. New Dedicated Golden Test (`GT-14`) & Regression Suite

1. **Added `GT-14` (`R2.1-B1-AREA`, `ACTIVE_CONFIG`, `Numerical`):**
   - Evaluates the active configuration using three independent area engines: discrete triangle mesh (`discreteGeometry.ts`), `32×32` Gauss-Legendre (`computeGaussLegendreArea`), and `2D` Composite Simpson (`computeSimpsonArea`), plus $O(h^2)$ mesh-refinement decay (`> 3.5×`).
   - On `canonical` (`W=1.0, 120×24`): `PASSED` (`Disc=12.596166`, `GL=12.599643`, `Simpson=12.599643`, `|GL-Simp|/GL=4.94e-10`, `areaRelativeDiff=2.76e-4`, $O(h^2)$ decay=`4.00×`).
   - On `nt05-benchmark` (`W=0.8, 120×24`): `PASSED` (`Disc=10.067215`, `GL=10.070030`, `Simpson=10.070030`, `|GL-Simp|/GL=1.94e-10`, `areaRelativeDiff=2.80e-4`, $O(h^2)$ decay=`4.00×`).
2. **Test & Build Verification:**
   - All `19/19` unit & mutation tests pass (`mobius.test.ts`, `topology.test.ts`, `mutation.test.ts`, `r2_1.test.ts`), including the new `B1 Area Investigation` suite covering `32×8 .. 256×64` for both `W=0.8` and `W=1.0`.
   - `vite build`, `tsc --noEmit`, and live Chromium inspection (`14/14` Golden Tests `PASSED`, `0` console errors/warnings) all pass cleanly.
