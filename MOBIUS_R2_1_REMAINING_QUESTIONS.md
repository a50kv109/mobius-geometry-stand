# Möbius Geometry Stand — R2.1 Remaining Questions & Deferred Scope

This document records the honest epistemic limits of **Phase R2.1** and lists the items explicitly deferred to **R2.2** and **R2.3**.

---

## 1. Epistemic Limits of R2.1

1. **Discrete Step Approximation in Holonomy (`A1`)**:  
   `evaluateCurveHolonomy` uses piecewise minimal $SO(3)$ Rodrigues transport along $N$ uniform steps in $u$ ($N=512$ for $2\pi$, $N=1024$ for $4\pi$). While step-refinement convergence (`256 → 512 → 1024`) is verified numerically, `GT-12` remains **`VERIFIED-NUM`** rather than a symbolic closed-form theorem proof of the continuous holonomy group.
2. **Grid Sensitivity in Discrete Curvature & Boundary Terms (`B1`)**:  
   Discrete angle-defect $K_{\text{disc}}$ and cotangent $\mathbf{H}_{\text{disc}}$ converge as $O(h^2)$ on smooth, well-shaped grids, and Gauss-Bonnet $\sum_{\text{int}}\delta_v + \sum_{\partial}\kappa_{g,\text{disc}} = 2\pi\chi$ holds to floating-point precision (`~1e-13`). However:
   - Extremely anisotropic aspect ratios (`nu >> nv` or `nv >> nu`) or near-singular embeddings ($W/R \approx 2$ or $W \gg R$ with high $|n|$) produce obtuse triangles where cotangent weights clamp and convergence rate decreases.
   - `GT-13` evaluates interior vertices (`v` strictly inside $(-1, 1)$); discrete boundary mean curvature is not defined by the interior cotangent flux formula.
3. **Experimental Configurations (`n != 1` or `twistOffset != 0`)**:  
   All `n != 1` and `twistOffset != 0` configurations remain classified as `UNCLASSIFIED_EXPERIMENTAL`, and their Passports retain `epistemicStatus: 'DESIGN-DECISION'`. Passing `GT-12`/`GT-13` on a specific `n=3` or `n=5` grid checks local differential regularity and discrete mesh consistency, **not** global embeddedness or self-intersection absence.
4. **Canonical Identity Scope**:  
   The SHA-256 `contentDigest` inside `GeometryPassport` verifies payload integrity of the exported JSON object only; it is not a cryptographic origin signature or a formal proof certificate.

---

## 2. Deferred to Phase R2.2 (Not Implemented in R2.1)

| Track | Deferred Requirement | Status |
| --- | --- | --- |
| **B2** | **Spatial Self-Intersection Detector**: exact/BVH collision detection between non-adjacent triangle pairs in $\mathbb{R}^3$ to geometrically detect physical self-crossings independent of parametric heuristics. | **Deferred (R2.2)** |
| **C1** | **Outside-Manifold Inverse Projection Status**: explicit classification separating exact surface preimages from nearest-point projections (`OUTSIDE_MANIFOLD` vs `ON_SURFACE`) with normal distance residual reporting. | **Deferred (R2.2)** |
| **C2** | **Certified Branch-and-Prune Preimage Solver**: interval/Lipschitz-bounded subdivision search replacing heuristic multi-seed inverse projection so exhaustive preimage claims (`isExhaustiveProof: true`) become mathematically defensible. | **Deferred (R2.2)** |

---

## 3. Deferred to Phase R2.3 (Not Implemented in R2.1)

| Track | Deferred Requirement | Status |
| --- | --- | --- |
| **A2** | **Cross-Sections, Fourier Spectral Analysis & Topological/Differential Diagnostic Maps (TDI)**: $u$/$v$ slice profiles, spectral harmonic decomposition, and spatial error heatmaps. | **Deferred (R2.3)** |
| **D1** | **`UI-03` Interactive Charts & $4\pi$ Holonomy Animation**: animated 720° frame-transport visualization on the 3D strip and interactive convergence/spectral plots. | **Deferred (R2.3)** |
| **E2** | **Standalone CLI Verification Runner**: headless batch runner executing `GT-01..GT-13+` across preset/sweep matrices with JSON/CI exit reporting. | **Deferred (R2.3)** |
| **A3** | **Analytical State Classification for `n != 1`**: deriving and proving closed-form self-intersection/axis-touch thresholds for higher odd-twist strips ($n = 3, 5, \dots$). | **Deferred (R2.3)** |
