# Project Roadmap (`mobius-geometry-stand`)

This roadmap separates verified functionality from items requiring further verification, planned modules, and open research hypotheses.

---

## 1. Implemented (Verified in Phase 2.4 R2.1)

- **Analytical Mathematical Core (`src/math/`)**:
  - Exact parametric surface $r(u, v)$ and analytical 1st/2nd partial derivatives.
  - Fundamental forms $(E, F, G)$ and $(e, f, g)$, Gaussian curvature $K$, signed $H$, invariant $|H|$, principal curvatures $(k_1, k_2)$, Jacobian $J$, metric condition $\kappa(I)$.
  - Gauss-Legendre quadrature (16×16, 32×32, 64×64) for area and bending energy + 2D Simpson area cross-check.
  - Quotient mesh topology inspection (`MESH-03 Basic`: $c, \chi, \beta_1, b, \omega$).
  - Frame holonomy, Levi-Civita parallel transport, and $2\pi$ vs $4\pi$ ($720^\circ$) restoration check (`holonomy.ts`).
  - Isolated discrete differential geometry (`discreteGeometry.ts`, `crossVerification.ts`) with angle-defect $K$, cotangent $|H_{\text{disc}}|$, discrete Gauss-Bonnet sum, and Mismatch Principle $M_{\text{dist}}$.
  - 14 Golden Tests (`GT-01..GT-14`), mutation tests, 9-parameter IEEE-754 `configurationId`, and Web Crypto SHA-256 `GeometryPassport`.
- **Three-Zone Split Workspace & Multilingual UI**:
  - `Navbar` with 5 orthogonal annunciator statuses, Undo/Redo, `RU | EN | UK` switcher (`localStorage` persisted), and modal dialogs (`Passport`, `Specs`).
  - `ParameterRail` with 6 canonical MVP presets ($n=1$), 2 isolated experimental presets ($n=3, 5$), critical markers ($2R, 4R$), color maps, overlays, and cross-section cursor.
  - `View3D` Three.js viewport with decoupled camera controls, 3D→2D click picking, and dockable/expandable `ParameterSpace2D`.
  - `AnalysisConsole` with 8 analytical tabs (`Geometry`, `Curvature`, `Topology`, `Holonomy`, `Sections`, `Discrete Geometry`, `Verification`, `Passport`) and live Reference vs Active comparison.

---

## 2. Requires Verification

- **Extended Cross-Device & Touch Ergonomics**: Systematic usability testing of split dividers, mobile drawer workflows, and WebGL orbit/pick gestures across physical mobile/tablet hardware.
- **High-Density Mesh Performance**: Stress testing frame times and Gauss-Bonnet / discrete-vs-analytical computations when scaling grid resolution beyond current UI slider bounds ($N_u > 240, N_v > 48$).
- **Experimental Modes ($n \neq 1$, $\text{twistOffset} \neq 0$)**: Independent analytical verification of threshold regimes beyond canonical $n = 1$ (currently marked `UNCLASSIFIED_EXPERIMENTAL`).
- **Repository Licensing**: Owner selection and creation of an official `LICENSE` file matching project distribution intent.

---

## 3. Planned (`PLANNED` Stubs in `prototypes/`)

- **`prototypes/local-deformation/` (`PLANNED`)**: Visually driven local geometric modification of the Möbius strip (narrowing, widening, regional width edits, smooth/sharp transitions) with automatic mathematical parameter recording and verification.
- **`prototypes/geometric-scanner/` (`PLANNED`)**: Standalone virtual geometric inspection tool for traversing the surface, inspecting transverse profiles and patches, accumulating measurements and area, pausing/resuming scans, and plotting results.
- **`prototypes/extended-analytical-tools/` (`PLANNED`)**: Extended plotting, dependency analysis, multi-configuration comparison, local extrema search, and curvature variation analysis.

---

## 4. Research Hypotheses (Open Questions)

- **Parameterization of Visually Controlled Local Deformations**: Determining a mathematically smooth, invertible representation $W(u)$ or $\delta r(u,v)$ that preserves antiperiodic seam continuity $(0, v) \sim (2\pi, -v)$ and maps interactive visual edits cleanly to recorded coefficients.
- **Virtual Geometric Scanner Traversal & Accumulation Semantics**: Formulating surface-path stepping, local measurement sampling, and non-duplicating area accumulation rules across single-turn $[0, 2\pi]$ vs double-turn $[0, 4\pi]$ coordinates without committing prematurely to a specific physical metaphor.
- **Self-Intersection Thresholds for Higher Odd Twists ($n \ge 3$)**: Analytical derivation and numerical verification of axis-touch and self-contact boundaries when $n \neq 1$ or `twistOffset != 0`.
- **Global Spatial Self-Intersection Detector**: Replacing heuristic multi-start preimage sampling with a certified global self-intersection boundary detector in $\mathbb{R}^3$.
