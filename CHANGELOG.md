# Changelog

All notable changes to the **Möbius Geometry Stand** project will be documented in this file.

## [1.0.0] - 2026-12-15 (R2.1 Final Stable)

### Added
- **Mathematical Core (R2.1)**:
  - Exact parametric equations $X(u,v)$ for generalized Möbius strips with twist parameter $n$.
  - Analytical first ($E, F, G$), second ($L, M, N$), and third fundamental forms.
  - Gaussian ($K$) and Mean ($H$) curvatures with exact derivative verification.
  - $Z_2$ double-turn orientation tracking ($[0, 4\pi]$ domain traversal).
  - Topological Inspector verifying Euler characteristic $\chi = 0$ and orientability inversion.
  - Golden Test suite with cryptographic SHA-256 state hashing and Passport generation.
- **UI & Atlas Architecture**:
  - Three-zone split console layout with resizable workspaces.
  - Three.js 3D interactive explorer with curvature color maps and normal vectors.
  - 8-tab analytical workbench (Differential Analysis, Gauss-Bonnet, Slices, Factor Grid, Topological Inspector, Back-Projection, Passport, Export).
  - Reference vs Experimental dual-workspace comparison mode.
  - Multilingual support (`ru`, `en`, `uk`) with `IBM Plex Sans` / `IBM Plex Mono` typography.
- **Testing & Verification**:
  - 26/26 unit tests covering mathematical invariants, localization keys, and geometry comparison utilities.
  - Full Playwright visual verification across desktop ($1440 \times 900$) and mobile ($390 \times 844$) viewports.

---

## [0.9.0] - 2026-12-10 (R1.2 Phase)
- Resolved back-projection boundary checks and normal orientation inversion inspection.
- Fixed numerical derivative step sizes to eliminate finite difference artifacts.

---

## [0.5.0] - 2026-12-01 (R1.0 Initial Prototype)
- Initial 3D mesh generator and basic parameter sliders for radius $R$ and width $W$.
