# Verification, Checksums, GRVL & Golden Tests (`docs/verification/`)

Навигационный документ по всем уровням верификации **Möbius Geometry Stand (MMG)**.

---

## 1. Главный исследовательский манифест (28 файлов замороженного ядра R2.1)

Начиная с контрольной точки **M0 (`MMG 2.4.2 — Research Baseline`)**, главным каноническим манифестом неизменности является:

- **Файл манифеста:** [`docs/research/BASELINE_MANIFEST.json`](../research/BASELINE_MANIFEST.json)
- **Охват:** строго **28 файлов** в трёх каталогах замороженного ядра:
  - `src/math/*` — 15 файлов (11 модулей + 4 тестовых файла);
  - `src/developable/*` — 8 файлов (7 модулей + `developable.test.ts`);
  - `src/cutting/*` — 5 файлов (4 модуля + `testC1.ts`).
- **Агрегированный SHA-256 (28 файлов):** `a9a454f5033598a46f0b45c56478baefd1bfbeb75ecfb3d7997f0c7053c97087`
- **Команда воспроизводимой проверки:**
  ```bash
  npm run verify:baseline
  ```
  *(Эквивалент в shell: `sha256sum src/math/* src/developable/* src/cutting/* | sha256sum`)*

### Исторический срез 15 файлов `src/math/` (подмножество главного 28-файлового манифеста)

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

*(Индивидуальные SHA-256 оставшихся 13 файлов из `src/developable/*` и `src/cutting/*` зафиксированы в [`docs/research/BASELINE_MANIFEST.json`](../research/BASELINE_MANIFEST.json).)*

---

## 2. Golden Tests (`GT-01` .. `GT-14`)

Определены в `src/math/verification.ts` и запускаются в headless-режиме командой `npm run test:golden` (`scripts/runGoldenTests.ts`):

- `GT-01`: Parametric Domain & Input Validation (`ACTIVE_CONFIG`)
- `GT-02`: Surface Regularity ($J > \varepsilon$) (`ACTIVE_CONFIG`)
- `GT-03`: Analytical Derivatives vs Central Finite Differences (`ACTIVE_CONFIG`)
- `GT-04`: Fundamental Forms & Principal Relations (`ACTIVE_CONFIG`)
- `GT-05`: Gauss-Legendre Area Reference NT-05 & Convergence (`HYBRID`)
- `GT-06`: Centerline Curvatures $K(u,0)$ & $H(u,0)$ (`ACTIVE_CONFIG`, `PENDING` при $n \neq 1$ или анизотропии)
- `GT-07`: Seam Glue Continuity & State Thresholds (`HYBRID`)
- `GT-08`: Quotient Topology & Non-Orientability (`HYBRID`)
- `GT-09`: Inverse Map & 9-Parameter Identity Integrity (`HYBRID`)
- `GT-10`: Bending Energy GL Quadrature Convergence (`ACTIVE_CONFIG`)
- `GT-11`: Twist Isolation, `NOT_EVALUATED` & Disconnected $\beta_1$ Guard (`STAND_INVARIANT`)
- `GT-12`: Frame Holonomy, Parallel Transport & 720° Test (`HYBRID`)
- `GT-13`: Independent Discrete Geometry & Mismatch Cross-Check (`HYBRID`)
- `GT-14`: Surface Area Cross-Check (Discrete vs GL vs Simpson) (`HYBRID`)

---

## 3. Слой валидации GRVL v0.1.1 и эксперимент E-01

- **Спецификация GRVL:** [`docs/architecture/GRVL_V0_1_SPEC.md`](../architecture/GRVL_V0_1_SPEC.md)
- **Отчёт прогона GRVL (15 PASS / 0 FAIL / 2 PENDING, раздельные попарные остатки, 0 нарушений Provenance Auditor):** [`docs/research/GRVL_VALIDATION_REPORT.md`](../research/GRVL_VALIDATION_REPORT.md)
- **Отчёт и реестр E-01:** [`docs/research/E01_PARITY_EXPERIMENT_REPORT.md`](../research/E01_PARITY_EXPERIMENT_REPORT.md), [`docs/research/EXPERIMENT_REGISTRY.md`](../research/EXPERIMENT_REGISTRY.md)

---

## 4. Полный воспроизводимый набор команд верификации

```bash
npm run verify:baseline   # 28/28 файлов ядра R2.1 (SHA-256)
npm run lint              # TypeScript typecheck (tsc --noEmit)
npm run test              # 98 node:test (math, developable, mmgv, utils, locales, grvl, E-01) + 4 Stage C1.1
npm run test:grvl         # 14 тестов GRVL (включая раздельные остатки и 10 негативных кейсов Provenance Auditor)
npm run test:e01          # 4 теста эксперимента E-01
npm run test:golden       # 14 Golden Tests (GT-01..GT-14)
npm run build             # Производственная сборка Vite
```

Автоматизация при `push` и `pull_request` настроена в [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml).

---

## 5. Известные ограничения и открытые `PENDING`-позиции

- **Внешняя независимость (`GRVL-PI-03 = PENDING`, `INDEPENDENT_EXTERNAL = 0`):** текущие кросс-проверки опираются на общий координатный корень R2.1 (`PARTIAL_SHARED_ROOT`); внешние независимые методы отложены до M2.
- **Общий 3D-детектор самопересечений (`GRVL-CS-04 = PENDING`):** классификатор `classifyGeometryState` доказан строго для $n = 1, \text{twistOffset} = 0$. Пороги для $n \neq 1$ (включая нечётные $n \ge 3$ и чётные $n \ge 2$ — ориентируемые полосы с топологией аннулюса) и $\text{twistOffset} \neq 0$ не верифицированы.
- **Структурный характер Provenance Auditor (`STRUCTURAL_INDEPENDENCE_AUDIT`):** проверяет декларативные метаданные происхождения, но не выполняет AST- или runtime call-graph-анализ.
- **Локальный характер `inverseMap.ts`:** мультистартовый локальный Ньютон–Гаусс не является глобальным исчерпывающим детектором самопересечений.
- **Исторический отчёт очистки:** [`docs/verification/REPOSITORY_CLEANUP_REPORT.md`](REPOSITORY_CLEANUP_REPORT.md).
