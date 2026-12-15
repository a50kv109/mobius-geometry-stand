# `MOBIUS_MATHEMATICAL_VERIFICATION_R1.md`
**Independent Mathematical, Numerical & Topological Verification Report (Revision R1.1)**

> **Verification Policy:** All figures below were measured directly from live headless `node:test` runs (`npx --yes tsx --test src/math/mobius.test.ts src/math/topology.test.ts`), direct script evaluation of `src/math/*`, and live Chromium (`playwright-cli`) inspection against `http://localhost:3000`.

---

## 1. Automated Unit Test Suite (`node:test`)

Executed command:
`npx --yes tsx --test src/math/mobius.test.ts src/math/topology.test.ts`

Result: **9 / 9 tests passed (`exit code 0`)**

1. `analytical derivatives match central finite differences accurately` — **PASS**
2. `centerline curvatures K(u,0) and H(u,0) match exact analytical formulas for n=1` — **PASS**
3. `NT-05 reference area matches 10.070029830996873 within 1e-12` — **PASS**
4. `5 achievable geometry states and orthogonal domain validation work cleanly` — **PASS**
5. `inverse projection solver handles seam crossing and finds 2 preimages at W=4R self-contact` — **PASS**
6. `MESH-03 Basic verifies Mobius invariants (c=1, chi=0, beta1=1, b=1, omega=1)` — **PASS**
7. `MESH-03 Basic distinguishes control Cylinder (b=2, omega=0)` — **PASS**
8. `MESH-03 Basic rejects odd nv and pinched non-manifold vertices` — **PASS**
9. `4-tier identity, real SHA-256 passport digest, and Golden Tests suite` — **PASS**

---

## 2. Analytical & Differential Geometry Verification (`Canonical: R = 2.0, W = 1.0, n = 1, Nu = 120, Nv = 24`)

### Point Evaluation at `(u, v) = (pi, 0)`
Observed from `computeLocalMetrics(Math.PI, 0, P)` and live UI `sidebar-point-readout`:
- First fundamental form: `E = 4.0`, `F = 0.0`, `G = 0.25`
- Gaussian curvature: `K = -0.0625` (exact analytical `K(u, 0) = -1 / (4 R^2) = -1/16 = -0.0625`)
- Mean curvature: `H = -0.25`, `|H| = 0.25` (exact analytical `H(pi, 0) = -sin(pi/2) / (2R) = -1/4 = -0.25`)
- Principal curvatures: `k1 = 0.10355339059327379`, `k2 = -0.6035533905932737` (`k1 + k2 = -0.5 = 2H`, `k1 * k2 = -0.0625 = K`)

### Global Integral Metrics (`Canonical: R = 2.0, W = 1.0, n = 1`)
Observed from `buildCanonicalState(P).stats`:
- Surface area (`quadratureArea`, 32-pt Gauss-Legendre): `12.599643167717728`
- Discrete mesh area (`surfaceArea`): `12.599583120248274`
- Total Willmore bending energy (`totalBendingEnergy`): `3.252092877847652`
- `minJacobian`: `0.7698147614296978` (`> 1e-14 * L_char^2 = 4e-14`)
- `maxConditionNumber` (`kappa(I)`): `24.813855960109123` (`NumericalCondition = WELL_CONDITIONED`)
- `seamMaxResidual`: `6.153774005617358e-16`

### Benchmark `NT-05` Quadrature (`R = 2.0, W = 0.8, n = 1`)
Reference target: `A_ref = 10.070029830996873` (tolerance `<= 1e-5`):
- 16-point Gauss-Legendre (`computeGaussLegendreArea(nt05, 16)`): `10.070029830996837` (error `~3.55e-14`)
- 32-point Gauss-Legendre (`computeGaussLegendreArea(nt05, 32)`): `10.070029830996859` (error `1.42e-14`)

---

## 3. Golden Tests Suite (`GT-01 .. GT-09`) Observed Residuals

### Canonical Mode (`R = 2.0, W = 1.0, n = 1`) — `9 PASSED • 0 FAILED • 0 PENDING`
| Test ID | Legacy ID | Epistemic Tag | Status | Observed Residual | Tolerance |
|---|---|---|---|---|---|
| `GT-01` | `MT-01/MT-03` | `PROVEN` | `PASSED` | `0` | `0` |
| `GT-02` | `MT-02` | `PROVEN` | `PASSED` | `0` | `4.00e-14` |
| `GT-03` | `MT-02/MT-04` | `VERIFIED-NUM` | `PASSED` | `1.6655875742630873e-8` | `1.00e-6` |
| `GT-04` | `MT-04` | `PROVEN` | `PASSED` | `2.220446049250313e-16` | `1.00e-11` |
| `GT-05` | `NT-05` | `VERIFIED-NUM` | `PASSED` | `1.4210854715202004e-14` | `1.00e-5` |
| `GT-06` | `MT-04` | `PROVEN` | `PASSED` | `4.163336342344337e-17` | `1.00e-12` |
| `GT-07` | `MT-01/MT-03` | `PROVEN` | `PASSED` | `3.076887002808679e-16` | `1.00e-13` |
| `GT-08` | `NT-01a/b` | `PROVEN` | `PASSED` | `0` | `0` |
| `GT-09` | `NT-04/IT-05` | `VERIFIED-NUM` | `PASSED` | `9.71445146547012e-17` | `1.00e-11` |

### Experimental Mode (`R = 2.0, W = 1.0, n = 3`) — `8 PASSED • 0 FAILED • 1 PENDING`
- `GT-06` transitions cleanly to `PENDING` (`OPEN-QUESTION`) because the analytical centerline theorem `K(u,0) = -1/(4R^2), H(u,0) = -sin(u/2)/(2R)` applies only to the isotropic `n = 1` classical strip.

---

## 4. Topological Invariants (`MESH-03 Basic`)

- **Canonical Möbius Quotient (`Nu = 120, Nv = 24`)**:
  - `verticesCount = 3000`, `edgesCount = 8760`, `facesCount = 5760`, `boundaryEdgesCount = 240`
  - `c = 1`, `chi = 3000 - 8760 + 5760 = 0`, `beta1 = 1`, `b = 1` (single continuous boundary loop), `omega = 1` (non-orientable via signed dual-graph BFS)
  - `isManifold = true`, `meshValidation = 'OK'`, `topologyConformance = 'CONFORMS_MOBIUS'`
- **Control Cylinder Quotient (`Nu = 24, Nv = 6`)**:
  - `verticesCount = 168`, `edgesCount = 456`, `facesCount = 288`, `boundaryEdgesCount = 48`
  - `c = 1`, `chi = 0`, `beta1 = 1`, `b = 2` (two disjoint boundary loops), `omega = 0` (orientable)
  - `isManifold = true`, `meshValidation = 'OK'`, `topologyConformance = 'CYLINDER_TOPOLOGY'`

---

## 5. Identity & Live Browser Integration Verification

- **4-Tier Identity (Canonical)**:
  - `semanticId`: `mobius-stand::surface::classical-mobius-n1` (verified invariant across `R` and `W` changes)
  - `configurationId`: `cfg|R=2|W=1|n=1|sx=1|sy=1|sz=1|tw=0|nu=120|nv=24` (injective across all 9 parameters)
  - `cacheKey`: `fnv1a-4609ddb1`
  - `contentDigest` (Web Crypto SHA-256 over canonical payload): `sha256-e2998f4db1084e6c5b02edcf17c0e3ac23e438b1b6e34d533cbbff5333f51cf6` (`digestStatus = COMPUTED`)
- **Live Browser Verification (`playwright-cli` on `http://localhost:3000`)**:
  - **Build & Type Check**: `compile_applet` (`vite build`) and `lint_applet` (`tsc --noEmit`) passed with 0 errors.
  - **3D -> 2D Raycast + Newton-Gauss Sync**: Clicking the 3D surface at two distinct locations updated `(u, v)` and differential metrics immediately (`(0.347, -0.771)` with `K=-0.14106, |H|=0.05360`, and `(1.746, -0.506)` with `K=-0.08690, |H|=0.20898`) and moved both 3D and 2D markers in lockstep.
  - **2D -> 3D Click Sync**: Clicking `[data-testid=mobius-2d-canvas-compact]` updated `(u, v)` to `(3.022, -0.065)` (`K=-0.06273, |H|=0.24980`).
  - **Preset State Transitions**: `3. Axis Crossed Embedded` verified `Geometry: AXIS_CROSSED_EMBEDDED`; `Triple Twist (n = 3)` verified `EXPERIMENTAL n=3` and `GT-06 = PENDING`.
  - **Viewport Coverage & Console**: Inspected at `1440x900` and `390x844` (`scrollWidth === 390`, 0 console errors, 0 console warnings).
