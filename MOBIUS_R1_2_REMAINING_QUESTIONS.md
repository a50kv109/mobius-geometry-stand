# MOBIUS GEOMETRY STAND — REMAINING QUESTIONS & R2 BACKLOG

**Status:** R1.2 establishes numerical/topological consistency and honest verification boundaries for the MVP core (`Phase 2.3 R1.2`). The following research, mathematical, and implementation items remain open or deferred to **Phase R2** and are **NOT** claimed as verified in R1.2.

---

## 1. Open Mathematical & Epistemic Questions

1. **Analytic Thresholds for Experimental Modes (`n !== 1` or `twistOffset !== 0`):**
   - `PATCH-03` isolates `n !== 1` and `twistOffset !== 0` as `UNCLASSIFIED_EXPERIMENTAL`.
   - Exact analytic self-intersection and pinch-threshold criteria ($W/R$ or generalized surfaces) for multi-half-twist and twisted-phase parameterizations have not yet been derived or verified.
2. **Global Preimage Completeness Proof (`PATCH-06`):**
   - `findPreimageSet` uses multi-start local damped Newton projection and honestly reports `isExhaustiveProof: false` with heuristic status (`FOUND_CANDIDATES`, `NO_CANDIDATE_FOUND`, `SEARCH_INCOMPLETE`, `SOLVER_FAILURE`).
   - Certified global root-isolation (e.g., interval arithmetic / branch-and-prune over $[0, 2\pi) \times [-1, 1]$) to mathematically guarantee all preimages $\mathbf{r}(u,v) = \mathbf{p}$ remains open.
3. **Analytic Global Extrema Bounds (`PATCH-05`):**
   - `sampledMinK/MaxK` and `sampledMinH/MaxH` are discrete samples on the active $N_u \times N_v$ grid. Exact analytical or interval-verified global curvature extrema over the continuous domain remain open.

---

## 2. Deferred Phase R2 Engineering Modules

| ID | Feature / Module | Status | Notes |
| :--- | :--- | :--- | :--- |
| **CALC-04** | $2\pi$ / $4\pi$ Section Curves & Fourier Harmonic Analysis | `PENDING (R2)` | Longitudinal $v$-slice, transverse $u$-slice, and $4\pi$ double-cover continuity plots. |
| **CALC-03 / VER-03** | Discrete Mesh Curvature Convergence Study | `PENDING (R2)` | Comparison of cotangent/Voronoi discrete $K, H$ on the triangulated mesh against analytical differential invariants under $(N_u, N_v)$ refinement. |
| **MESH-03 Ext** | Triangle-Triangle Self-Intersection & Spatial Collision | `PENDING (R2)` | BVH / spatial-hash collision detection across non-adjacent triangles (beyond topological 2-manifold checks in `MESH-03 Basic`). |
| **UI-03** | Interactive Charts & Cross-Sectional Plots | `PENDING (R2)` | Plotting curvature profiles, convergence curves, and section diagnostics in the Differential Analysis tab. |
| **SYS-03** | Headless CLI & JSON-RPC Batch Runner | `PENDING (R2)` | Standardized CLI/RPC wrapper around `src/math/*` for automated external benchmark sweeps. |
