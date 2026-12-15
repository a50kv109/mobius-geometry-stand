# Möbius Geometry Stand (`mobius-geometry-stand`)

A professional interactive research and verification stand for differential geometry of the Möbius Strip and non-orientable surfaces. Built for mathematicians, researchers, and engineers exploring differential invariants, Gauss-Bonnet topology, dual-turn factor grids, and analytical parameterizations.

---

## Key Features

1. **Analytical Mathematical Core (`src/math/`)**
   - Exact parametric surface definition $X(u, v)$ for the Möbius strip with adjustable radius $R$, width $W$, and twist parameter $n$.
   - First, second, and third fundamental forms ($I, II, III$).
   - Gaussian curvature ($K$), mean curvature ($H$), principal curvatures ($\kappa_1, \kappa_2$).
   - Exact analytical normal vector fields and orientation tracking over double-turn ($[0, 4\pi]$) domains ($Z_2$ fiber inspection).
   - Topological invariant checker (Euler characteristic $\chi = 0$, orientability defect detection).
   - Golden Test suite with SHA-256 checksum verification.

2. **Three-Zone Split Console Layout**
   - **Left Panel**: Parameter controller ($R, W, n$), discretization density ($N_u \times N_v$), analytical vs numerical derivative verification, and preset manager (Classic $n=1$, Half-twist, Triple-twist $n=3$, Klein Bottle cross-section).
   - **Center Panel**: 3D interactive Three.js explorer with wireframe, normal vectors, curvature color maps (Gaussian/Mean), and real-time cursor probe.
   - **Right Panel**: 8-tab analytical workbench (Differential Invariants, Gauss-Bonnet Check, Cross-Section Slices, Factor Grid, Topological Inspector, Back-Projection Solver, Golden Tests & Passport, Export Center).

3. **Multilingual Architecture**
   - Fully localized in Russian (`ru`), English (`en`), and Ukrainian (`uk`).
   - Persistent language selection in `localStorage` with typography optimized for mathematical notation (`IBM Plex Sans` and `IBM Plex Mono` with tabular numbers).

4. **Dual Comparison Workspace**
   - Side-by-side reference vs experimental configuration comparison for parameter sensitivity studies.

---

## Mathematical Specification (Summary)

- **Parametrization**:
  $$\begin{aligned}
  x(u, v) &= \left( R + v \cos\left(\frac{n u}{2}\right) \right) \cos(u) \\
  y(u, v) &= \left( R + v \cos\left(\frac{n u}{2}\right) \right) \sin(u) \\
  z(u, v) &= v \sin\left(\frac{n u}{2}\right)
  \end{aligned}$$
  where $u \in [0, 2\pi]$ (or $4\pi$ for double-turn $Z_2$ tracking), $v \in [-W/2, W/2]$, $R \geq 1.0$, $W \in [0.1, 2.0]$, $n \in \{1, 2, 3, \dots\}$.

---

## Project Structure

```text
mobius-geometry-stand/
├── src/
│   ├── math/            # Rigorous analytical geometry core (R2.1)
│   ├── components/      # UI components (3D Explorer, Atlas, Consoles)
│   ├── locales/         # ru, en, uk translations
│   └── utils/           # Comparison and export utilities
├── docs/                # Architecture, mathematics, verification, UI design
├── prototypes/          # Planned experimental modules (Local deformation, Scanner)
├── tests/               # Unit and integration tests
└── package.json
```

---

## Getting Started

1. Install dependencies:
   ```bash
   npm install
   ```
2. Run development server:
   ```bash
   npm run dev
   ```
3. Run test suite:
   ```bash
   npx --yes tsx --test src/math/*.test.ts src/locales/i18n.test.ts src/utils/geometryCompare.test.ts
   ```

---

## License

MIT License. See LICENSE for details.
