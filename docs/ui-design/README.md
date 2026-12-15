# UI Design & Localization (`docs/ui-design/`)

## 1. Three-Zone Split Console Layout

The application uses a dark scientific workstation layout (`#070a10` canvas background vs `#0d121b` / `#121926` control surfaces) with `IBM Plex Sans` and `IBM Plex Mono` (`tabular-nums` on all numeric readouts):

1. **Top Engineering Bar (`Navbar.tsx`)**:
   - Brand title, `Phase 2.4 R2.1` badge, live parameter summary (`R`, `W`, `n`, `Nu × Nv`), and experimental badge when $n \neq 1$ or `twistOffset != 0`.
   - Orthogonal 5-badge state annunciator matrix (`Input`, `Mesh`, `Geometry`, `Cond`, `Topology`).
   - Isolated `Restore n = 1` reset button (visible only in experimental mode), Undo/Redo history controls, `Passport` & `Specs` modal triggers, and `RU | EN | UK` language switcher.
2. **Left Parameter Rail (`ParameterRail.tsx`, resizable `270–440 px` on desktop, drawer on mobile `< 1024 px`)**:
   - 6 canonical MVP presets ($n = 1$) + isolated experimental presets ($n = 3, 5$).
   - Bounded stepper scrubbers (`-` / `+` buttons + slider + `1x / 0.1x` step toggle) for $R$, $W$ (with critical $2R$ / $4R$ markers and snap buttons), $s_x, s_y, s_z$, $N_u, N_v$, and $n$.
   - Surface color field selector (`Gaussian K`, `Mean |H|`, `u`, `v`, `Solid Matte`), layer toggles (`Wireframe`, `Normals`, `Centerline & Z-Axis`), and cross-section slice cursor (`u = const` / `v = const`).
3. **Center 3D Stage (`View3D.tsx`) & 2D Parameter Atlas (`ParameterSpace2D.tsx`)**:
   - Primary Three.js WebGL viewport with decoupled camera controls (`Iso`, `Top`, `Front`, `Reset View`) that never mutate `MobiusParams` or Undo/Redo history.
   - Synchronized dockable/expandable 2D Parameter Atlas $[0, 2\pi] \times [-1, 1]$ with curvature heatmap, antiperiodic seam indicators, active slice line, and antipodal twin marker.
4. **Bottom Resizable Analytical Console (`AnalysisConsole.tsx`, collapsible, resizable `180–520 px` on desktop)**:
   1. `Geometry`: Global differential invariants, Reference vs Active comparison table, and local point / preimage summary.
   2. `Curvature`: Sampled grid extrema and local fundamental forms / curvatures at the selected point.
   3. `Topology`: `MESH-03 Basic` quotient topology invariants ($c, \chi, \beta_1, b, \omega$).
   4. `Holonomy`: $2\pi$ vs $4\pi$ ($720^\circ$) holonomy determinants and Levi-Civita parallel transport rotation.
   5. `Sections`: Parametric cross-section SVG charts ($z$, $K$, $|H|$) along the active slice cursor.
   6. `Discrete Geometry`: Independent discrete triangle-mesh area, Gauss-Bonnet residual, curvature $L^2$ errors, and Mismatch $M_{\text{dist}}$.
   7. `Verification`: Interactive 14-test Golden Suite (`GT-01..GT-14`) with scope and epistemic badges.
   8. `Passport`: Four-tier identity readout, real SHA-256 content control digest, and full JSON Passport modal trigger.

## 2. Localization (`RU / EN / UK`)

- Dictionaries live in `src/locales/{ru,en,uk}.ts` enforced against `TranslationDictionary` (`src/locales/types.ts`).
- **Default language**: Russian (`ru`).
- **Persistence**: Saved in `localStorage` under `mobius-stand-lang` and synchronized to `document.documentElement.lang`.
- **Parity check**: Verified via `src/locales/i18n.test.ts` (key-tree equality, non-empty strings, all presets and `GT-01..GT-14` covered).
