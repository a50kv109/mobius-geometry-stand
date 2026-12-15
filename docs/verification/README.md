# Verification, Checksums & Golden Tests (`docs/verification/`)

## 1. Complete SHA-256 Manifest (`src/math/` — Phase R2.1 Baseline)

All 15 files inside `src/math/` (11 production modules and 4 test files) are protected and unchanged:

| File | Category | SHA-256 |
|---|---|---|
| `src/math/canonicalState.ts` | Production | `1fc7b2cc389a927bd2c94de5941bf53b7a5211d29da244f16eff80cfbfaef1c7` |
| `src/math/crossVerification.ts` | Production | `e0c4e70d6a680a2c84acc5763d866239866821799889336ebf4e25831d9d4890` |
| `src/math/discreteGeometry.ts` | Production | `67d4330b9e7ea63be27bcd8e6e51131ef380108c78e4027f09f29d890b1a5260` |
| `src/math/holonomy.ts` | Production | `df8d5fc9406184b751a15f4dc7d1d248437baa6e95f12f5c737d7b677c84daad` |
| `src/math/inverseMap.ts` | Production | `4f2ebafe3125f55ce21977685e544de2ff6e528f4e5ddc9cc1f0eea3824624bc` |
| `src/math/mesh.ts` | Production | `bca8dd02e0ad7b9734e75623c9e6e2eda119a302f5e5d338e9fd3a73e1b29ae8` |
| `src/math/mobius.ts` | Production | `a54d869c345801a8273cbadbb363b85c1f7506d4fae552c9252d325d941f3e64` |
| `src/math/presets.ts` | Production | `e43e3db3764de9cb9f0c2547b626d89e4d53bd6510f23957357e6a96c67e10ce` |
| `src/math/quadrature.ts` | Production | `adc6a1604276082d9f1a35426928e86402df713f32afd84341c215c3687a736a` |
| `src/math/topology.ts` | Production | `6063e540fcd105aeb5d05f1204f57c4e7debe323e63ed451f46ca862ada5471d` |
| `src/math/verification.ts` | Production | `f6a8553175886722a9166e9483b22324a401d5d44c14d952d14f7aacca11ac1b` |
| `src/math/mobius.test.ts` | Unit Tests | `41d3f3304302d9827d508085ba6c50741bfa1c4732784524852b285dd439d7ad` |
| `src/math/mutation.test.ts` | Mutation Tests | `6cada157671fc4b7283c5a7583946fc491eba9bfe5709b2b85c2d7ade95fceec` |
| `src/math/r2_1.test.ts` | R2.1 Tests | `2f94cb8ddd6dfab53f89bacef2e6d4c3efea135efd8f284d442704e10896f8a0` |
| `src/math/topology.test.ts` | Topology Tests | `d5cf5eb1f76a617db8f89062cb062d718fc00d45c0c2d5366f9ecfad560e6ac3` |

## 2. Golden Tests (`GT-01` .. `GT-14`)

Defined in `src/math/verification.ts`, categorized by scope (`ACTIVE_CONFIG`, `HYBRID`, `STAND_INVARIANT`):

- `GT-01`: Parametric Domain & Input Validation (`ACTIVE_CONFIG`)
- `GT-02`: Surface Regularity ($J > \varepsilon$) (`ACTIVE_CONFIG`)
- `GT-03`: Analytical Derivatives vs Central Finite Differences (`ACTIVE_CONFIG`)
- `GT-04`: Fundamental Forms & Principal Relations (`ACTIVE_CONFIG`)
- `GT-05`: Gauss-Legendre Area Reference NT-05 & Convergence (`HYBRID`)
- `GT-06`: Centerline Curvatures $K(u,0)$ & $H(u,0)$ (`ACTIVE_CONFIG`, `PENDING` when $n \neq 1$ or anisotropic)
- `GT-07`: Seam Glue Continuity & State Thresholds (`HYBRID`)
- `GT-08`: Quotient Topology & Non-Orientability (`HYBRID`)
- `GT-09`: Inverse Map & 9-Parameter Identity Integrity (`HYBRID`)
- `GT-10`: Bending Energy GL Quadrature Convergence (`ACTIVE_CONFIG`)
- `GT-11`: Twist Isolation, `NOT_EVALUATED` & Disconnected $\beta_1$ Guard (`STAND_INVARIANT`)
- `GT-12`: Frame Holonomy, Parallel Transport & 720° Test (`HYBRID`)
- `GT-13`: Independent Discrete Geometry & Mismatch Cross-Check (`HYBRID`)
- `GT-14`: Surface Area Cross-Check (Discrete vs GL vs Simpson) (`HYBRID`)

## 3. Automated Test Execution

```bash
npx --yes tsx --test src/math/*.test.ts src/locales/i18n.test.ts src/utils/geometryCompare.test.ts
```

Covers 26 automated assertions across mathematical invariants, mutation guards, R2.1 holonomy/discrete/area checks, `RU/EN/UK` dictionary parity, and `geometryCompare` helpers.

## 4. Known Limitations

- **Experimental twist modes ($n \neq 1$, $\text{twistOffset} \neq 0$)**: Self-intersection thresholds and centerline analytical formulas are unverified outside MVP ($n = 1, \text{twistOffset} = 0$); `GT-06` reports `PENDING` and `geometryState` reports `UNCLASSIFIED_EXPERIMENTAL`.
- **Inverse projection (`inverseMap.ts`)**: Uses multi-start local Newton-Gauss refinement and is explicitly marked non-exhaustive for general global self-intersections.
- **Cross-section profiles (`Sections` tab)**: Evaluated via 65 discrete analytical `computeLocalMetrics` samples (`VERIFIED-NUM`) rather than symbolic algebra.
- **Latest cleanup audit**: See `docs/verification/REPOSITORY_CLEANUP_REPORT.md`.
