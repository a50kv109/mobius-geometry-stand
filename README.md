# Möbius Geometry Stand (`mobius-geometry-stand`)

Interactive mathematical research and verification stand for the differential geometry, topology, and discrete cross-verification of the Möbius strip (`Phase 2.4 R2.1`).

Built around a single canonical geometry state (`ONE GEOMETRY | ONE CANONICAL GEOMETRY STATE | MANY CLIENTS`) with a verified analytical mathematical core (`src/math/`), an interactive Three.js 3D viewport with a synchronized 2D parameter atlas, an 8-tab analytical console, and full `RU | EN | UK` localization.

---

## Implemented Capabilities (Phase 2.4 R2.1)

1. **Protected Analytical Mathematical Core (`src/math/`)**
   - Exact parametric embedding $r(u, v)$ and analytical derivatives ($r_u, r_v, r_{uu}, r_{uv}, r_{vv}$) over $u \in [0, 2\pi]$ and dimensionless $v \in [-1, 1]$.
   - First ($E, F, G$) and second ($e, f, g$) fundamental forms, Gaussian curvature $K$, signed mean curvature $H$, orientation-invariant $|H|$, principal curvatures $(k_1, k_2)$, Jacobian $J = \|r_u \times r_v\|_2$, and metric condition number $\kappa(I)$.
   - High-accuracy Gauss-Legendre quadrature (16×16, 32×32, 64×64) for surface area and bending energy $E_{\text{bend}} = \int (k_1^2 + k_2^2) \, dA$, plus independent 2D Simpson cross-check.
   - Quotient mesh topology inspector (`MESH-03 Basic`) via `GlueMap` $(0, v) \sim (2\pi, -v)$, verifying connected components $c$, Euler characteristic $\chi$, first Betti number $\beta_1$, boundary components $b$, and non-orientability $\omega$.
   - Frame holonomy, Levi-Civita parallel transport, and 720° ($4\pi$) non-orientability restoration (`holonomy.ts`, R2.1 A1).
   - Isolated discrete triangle-mesh geometry (`discreteGeometry.ts`, `crossVerification.ts`, R2.1 B1) with mixed Voronoi areas, angle-defect $K$, cotangent $|H_{\text{disc}}|$, discrete Gauss-Bonnet sum, and Mismatch Principle alignment $M_{\text{dist}}$.
   - Newton-Gauss local inverse projection (`inverseMap.ts`), four-tier configuration identity (`canonicalState.ts`) with real Web Crypto SHA-256 content control digest, and 14 Golden Tests (`GT-01`..`GT-14`).

2. **Three-Zone Split Workspace (`src/components/`)**
   - **Top Engineering Bar (`Navbar.tsx`)**: Active parameter summary (`R`, `W`, `n`, `nu × nv`), 5 orthogonal state annunciator badges (`Input`, `Mesh`, `Geometry`, `Cond`, `Topology`), Undo/Redo history, `Passport` and `Specs` modal triggers, `RU | EN | UK` language switcher, and an isolated `Restore n = 1` control in experimental mode.
   - **Left Parameter Rail (`ParameterRail.tsx`)**:
     - 6 canonical MVP presets ($n = 1$: `canonical`, `axis-touch`, `axis-crossed-embedded`, `self-contact`, `self-intersecting`, `nt05-benchmark`).
     - Isolated experimental preset group ($n = 3$: `triple-twist`, $n = 5$: `quintuple-twist`).
     - Bounded steppers with `1x / 0.1x` precision toggle, critical markers $W = 2R$ and $W = 4R$ with snap buttons, anisotropic scale controls ($s_x, s_y, s_z$), discrete grid controls ($N_u, N_v$), surface color maps (`gaussian`, `mean`, `u_param`, `v_param`, `wireframe`), viewport layer toggles (`Wireframe`, `Normals`, `Axis`), and cross-section cursor (`u = const` / `v = const`).
   - **Center 3D Viewport (`View3D.tsx`) & 2D Parameter Atlas (`ParameterSpace2D.tsx`)**:
     - Interactive Three.js WebGL scene with decoupled camera presets (`Iso`, `Top`, `Front`, `Reset View`), 3D→2D surface click picking via local inverse projection, active slice curve rendering, and `webglcontextlost`/`webglcontextrestored` handling.
     - Dockable and expandable 2D parameter atlas $[0, 2\pi] \times [-1, 1]$ showing curvature heatmaps, antiperiodic seam boundaries, active slice line, and antipodal twin markers.
   - **Bottom Resizable Analytical Console (`AnalysisConsole.tsx`)** with 8 tabs:
     1. `Geometry` — Global invariants (GL area, GL bending energy, min $J$, seam residual), Reference vs Active comparison table, and local point / preimage summary.
     2. `Curvature` — Sampled extrema $[K_{\min}, K_{\max}]$, $[|H|_{\min}, |H|_{\max}]$, 1st & 2nd fundamental forms, and local curvatures at the selected point.
     3. `Topology` — `MESH-03 Basic` signature ($c, \chi, \beta_1, b, \omega$, complex counts, 2-manifold vertex star check).
     4. `Holonomy` — $2\pi$ centerline loop ($\det = -1$), $4\pi$ ($720^\circ$) restoration ($\det = +1$), offset $4\pi$ Levi-Civita rotation, and control cylinder $2\pi$ reference.
     5. `Sections` — Parametric cross-section SVG profiles ($z$, $K$, $|H|$) evaluated from 65 analytical `computeLocalMetrics` nodes along the active slice cursor.
     6. `Discrete Geometry` — Independent discrete mesh area, Gauss-Bonnet residual, $L^2$ curvature errors, and Mismatch $M_{\text{dist}}$.
     7. `Verification` — Interactive runner for all 14 Golden Tests (`VerificationPanel.tsx`) with scope labels (`ACTIVE_CONFIG`, `HYBRID`, `STAND_INVARIANT`) and epistemic tags.
     8. `Passport` — Four-tier identity readout, SHA-256 content control hash, and full JSON Passport modal (`PassportModal.tsx`) with Copy / Download actions.

3. **Multilingual Interface (`src/locales/`)**
   - Full localization in Russian (`ru`, default), English (`en`), and Ukrainian (`uk`) persisted in `localStorage` (`mobius-stand-lang`).

---

## Canonical Parameterization & Domain

With half-width $w = W / 2$, $q = w \cdot v$, and $\theta = \frac{n}{2}(u + \text{twistOffset})$ for $u \in [0, 2\pi]$ and $v \in [-1, 1]$:

$$\begin{aligned}
x(u, v) &= s_x \left(R + q \cos\theta\right) \cos u \\
y(u, v) &= s_y \left(R + q \cos\theta\right) \sin u \\
z(u, v) &= s_z \, q \sin\theta
\end{aligned}$$

- **Continuous domain (`validateInputs`)**: $R > 0$, $W > 0$, $s_x, s_y, s_z > 0$, and $n$ is a positive odd integer.
- **MVP scope**: strictly $n = 1$ and $\text{twistOffset} = 0$. Configurations with $n \neq 1$ or $\text{twistOffset} \neq 0$ are classified as `UNCLASSIFIED_EXPERIMENTAL`.
- **Discrete grid (`validateGridParams`)**: $N_u \ge 16$, $N_v \ge 4$ ($N_v$ even).

---

## Project Structure

```text
mobius-geometry-stand/
├── src/
│   ├── math/                     # Protected mathematical core R2.1 (11 modules + 4 test suites)
│   ├── components/               # UI components (Navbar, ParameterRail, View3D, ParameterSpace2D,
│   │                             # AnalysisConsole, VerificationPanel, PassportModal, DocumentationModal)
│   ├── locales/                  # RU / EN / UK localization dictionaries, I18nProvider, i18n.test.ts
│   ├── utils/                    # Geometry comparison & slice helpers (geometryCompare.ts + test)
│   ├── App.tsx                   # Three-zone split workspace & canonical state wiring
│   ├── main.tsx                  # Application entry point
│   ├── types.ts                  # Shared mathematical, verification & state contracts
│   └── index.css                 # Tailwind v4 global styling & tabular-nums workstation tokens
├── docs/
│   ├── architecture/             # App architecture, UI-to-math coupling & module boundaries
│   ├── mathematics/              # Canonical parameterization, contracts & invariants
│   ├── verification/             # Full SHA-256 manifest, Golden Tests, test runs & cleanup report
│   ├── ui-design/                # Three-zone layout, 8 analytical tabs & RU/EN/UK localization
│   └── research/                 # Research directions & open questions
├── prototypes/                   # Future research modules (PLANNED stubs only — not implemented)
│   ├── local-deformation/
│   ├── geometric-scanner/
│   └── extended-analytical-tools/
├── public/                       # Static assets directory
├── index.html                    # Entry HTML & IBM Plex Sans / Mono font imports
├── metadata.json                 # Application metadata
├── package.json                  # Project manifest & scripts
├── tsconfig.json                 # TypeScript configuration
├── vite.config.ts                # Vite build configuration
├── CHANGELOG.md                  # Phase-based repository history
└── ROADMAP.md                    # Implemented / Requires Verification / Planned / Research Hypotheses
```

---

## Future Research Modules (`PLANNED`)

The `prototypes/` directory holds documentation-only stubs for future research directions that are **not implemented** in the current stand:
- `prototypes/local-deformation/` — visually driven local width/shape deformation with automatic mathematical parameter recording (`PLANNED`).
- `prototypes/geometric-scanner/` — standalone virtual geometric surface inspection tool (`PLANNED`).
- `prototypes/extended-analytical-tools/` — extended analytical plotting, dependency analysis, and extrema search (`PLANNED`).

---

## Getting Started

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Start development server** (port `3000`):
   ```bash
   npm run dev
   ```
3. **Run TypeScript check (`lint`) and production build**:
   ```bash
   npm run lint
   npm run build
   ```
4. **Run automated test suite** (math core, mutation guards, localization, geometry compare):
   ```bash
   npx --yes tsx --test src/math/*.test.ts src/locales/i18n.test.ts src/utils/geometryCompare.test.ts
   ```

---

## License

License selection is **pending project owner confirmation** (no `LICENSE` file has been finalized yet). Note that existing TypeScript source headers currently include template `SPDX-License-Identifier: Apache-2.0` annotations; the final repository license will be formally chosen and added by the project owner.
