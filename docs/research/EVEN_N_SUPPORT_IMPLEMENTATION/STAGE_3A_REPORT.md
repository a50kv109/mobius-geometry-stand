# Stage 3A — n=2 Computational Core

**Дата:** 2026-12-18
**Статус:** `n=2` подключён к доступному вычислительному контуру;
`n=4` ещё не включён.

## 1. Исходное состояние Git

- Working directory:
  `/home/andrii/Общедоступные/mobius-geometry-stand-stage1`.
- Branch:
  `main`.
- Исходный commit:
  `40499de4934811c47b5932f0359c73accb1dc2ad`.
- Stage 2 report и extended manifest присутствовали.
- До Stage 3A:
  - historical R2.1 baseline: `28/28`;
  - extended architecture manifest: `22/22`;
  - `npm test`: `105/105`;
  - Golden Tests: `14/14`.
- Commit/push не выполнялись.
- Старая распакованная копия и GitHub не изменялись.

## 2. Что изменено

### 2.1. Типизация

- В `MobiusParams` добавлен optional:
  `topologyMode?: SurfaceTopologyMode`.
- Для production runtime `n=2` требуется явное:
  `topologyMode='orientable-annulus'`.
- Существующие вызовы `n=1` без topology mode сохраняют
  классический Möbius behaviour.

### 2.2. Validation

`validateInputs` теперь:

- разрешает `n=2` только с explicit
  `topologyMode='orientable-annulus'`;
- не разрешает `n=2` с `topologyMode='mobius'`;
- не разрешает `n=2` без topology mode;
- продолжает разрешать нечётные положительные `n`;
- сохраняет `n=4` и другие чётные `n` в недопустимом домене;
- сохраняет строгую проверку R, W, scales и finite fields.

### 2.3. TopologySpec

`resolveTopologyMode` и `createSurfaceTopologySpec` получили
optional `requestedMode`:

- проверяют согласованность requested mode и parity;
- сохраняют inference для Stage 2 callers;
- бросают `RangeError` при противоречии.

### 2.4. Classification

В `classifyGeometryState` добавлена отдельная ветка `n=2`:

- `W/R < 2` -> `VALID`;
- `W/R = 2` -> `AXIS_TOUCH`;
- `W/R > 2` -> `SELF_INTERSECTING`;
- `W/R=4` -> `SELF_INTERSECTING`, а не `SELF_CONTACT`;
- `twistOffset != 0` не меняет порог;
- regularity loss -> `DEGENERATE`;
- `n=2` без explicit annulus mode -> `NOT_EVALUATED`;
- `n=4` -> `NOT_EVALUATED`.

Для сохранения UI/API без изменения пользовательского интерфейса
используются существующие GeometryState labels. Отдельная ветка
логики для annulus сохранена.

### 2.5. Global statistics

`computeGlobalStats` теперь:

- получает `SurfaceTopologySpec`;
- использует `topology.mapV(v)` для seam residual;
- для `n=2` проверяет `(2π,v) ~ (0,+v)`;
- сохраняет старую `-v` seam для `n=1`.

Площадь, bending energy и discrete stats остаются общими
параметрическими вычислениями. Отдельного volume invariant в
текущем API нет.

### 2.6. Canonical state и cross-verification

- `buildSemanticId(n=2)` требует explicit annulus mode;
- `buildCanonicalState(n=2)` строит annulus quotient;
- `crossVerifyDiscreteVsAnalytical(n=2)` использует
  `buildQuotientMeshForTopology`;
- `n=2` получает `b=2`, `omega=0`, `chi=0`, manifold.

### 2.7. Position и derivatives

Формулы `evaluateMobiusPosition` и
`evaluateMobiusDerivatives` не изменялись.

Для `n=2` они проверены:

- аналитическими производными;
- центральными конечными разностями;
- seam continuity;
- normal orientation;
- regularity;
- negative Gaussian curvature.

## 3. Затронутые файлы

### 3.1. Изменённые production-файлы

- `src/types.ts`;
- `src/math/mobius.ts`;
- `src/math/topologyMode.ts`;
- `src/math/canonicalState.ts`;
- `src/math/crossVerification.ts`.

### 3.2. Изменённые Stage 2 test-файлы

- `src/math/topologyMode.test.ts`.

### 3.3. Добавленный набор тестов

- `src/math/n2.test.ts`.

### 3.4. Отчёты

- `docs/research/EVEN_N_SUPPORT_IMPLEMENTATION/STAGE_3A_PRESTATE_REPORT.md`;
- `docs/research/EVEN_N_SUPPORT_IMPLEMENTATION/STAGE_3A_REPORT.md`.

`evaluateMobiusPosition`, `evaluateMobiusDerivatives`,
`validateInputs` изменены в рамках Stage 3A?
`evaluateMobiusPosition` и derivatives не изменялись;
`validateInputs` изменялся.

## 4. Математическая модель n=2

Для `n=2`:

```text
theta = u + twistOffset
q = (W/2) * v
A = R + q * cos(theta)
r(u,v) = (sx*A*cos(u), sy*A*sin(u), sz*q*sin(theta))
```

Периодический шов:

```text
(2π,v) ~ (0,v)
mapV(v) = v
vGlueJacobianSign = +1
```

Ожидаемая топология:

- orientable annulus;
- две компоненты границы;
- `chi=0`;
- `omega=0`.

## 5. Проверка E-02B witnesses

### 5.1. W/R < 2

Программа проверяет:

- validation;
- regularity;
- one preimage candidate for a representative target;
- finite seam residual;
- `VALID` state.

Это тестовый контроль, а не доказательство глобальной
инъективности. Полное доказательство остаётся источником E-02B.

### 5.2. W/R = 2

Проверен осевой контакт:

- `u0=-phi mod 2π`, `v=-1`;
- `u1=π-phi`, `v=+1`;
- оба образа дают `(0,0,0)`;
- anisotropic scales не меняют результат;
- metrics regular.

### 5.3. W/R > 2

Проверены:

- осевой отрезок для `z=0.75`;
- две осевые preimage точки;
- горизонтальная ветвь `z=0`;
- strict transverse normal cross;
- phase `phi=0.37`;
- anisotropic scales `(1.7,0.6,2.3)`.

### 5.4. W/R = 4

Проверено отсутствие новой ветви:

- endpoint horizontal witness;
- `v1=1`, `v2=0`;
- совпадение двух листов;
- classification остаётся `SELF_INTERSECTING`.

### 5.5. z != 0

Для представительного target при `W/R=2.5` `findPreimageSet`
возвращает один candidate.

Это численная проверка, а не доказательство отсутствия всех
внеосевых совпадений с `z != 0`.

## 6. Таблица статусов

| Результат | Статус | Обоснование |
|---|---|---|
| Полная классификация чётных n в E-02B | PROVED | Аналитическое доказательство в E-02B |
| `n=2` coordinate model | TESTED | Прямые position/derivative tests |
| `n=2` periodic seam | TESTED | position, derivatives, normals, canonicalization |
| `n=2` W/R<2 state | TESTED | classification and global stats |
| `n=2` W/R=2 axis contact | TESTED | witness at origin |
| `n=2` W/R>2 axis/horizontal witnesses | TESTED | direct E-02B witness tests |
| `n=2` phase and anisotropy | TESTED | witness with `phi=.37`, scales |
| `n=2` normal transverse | TESTED | nonzero normal cross |
| `n=2` W/R=4 no new branch | TESTED | endpoint witness |
| `n=2` global stats seam | TESTED | seam residual < 1e-12 |
| `n=2` grid convergence | TESTED | coarse/fine discrete area |
| `n=2` no z != 0 collisions | VERIFIED_NUMERICALLY | representative preimage search only |
| Universal 3D self-intersection detector | PENDING | current detector is discrete/limited |
| Local second/third-order axis contact | PENDING | E-02B limitation E02B-C11 |
| Full `n=2` self-intersection proof in program | PENDING | numerical tests do not replace proof |

## 7. Результаты тестов

### 7.1. Целевые n=2 тесты

- `npx tsx --test src/math/n2.test.ts src/math/topologyMode.test.ts`;
- `14/14` passed.

Покрыто:

- validation;
- explicit topology mode;
- n=4 unsupported;
- position;
- derivatives;
- normals;
- regularity;
- seam;
- classification;
- global stats;
- grid convergence;
- E-02B axis/horizontal witnesses;
- phase;
- anisotropy;
- inverse mapping;
- deduplication;
- canonicalization;
- holonomy;
- canonical state;
- quotient topology;
- mesh;
- cross-verification;
- representation bus;
- seam audit;
- material identity.

### 7.2. Полный suite

- `npm test`: `112/112`, `0` failures.

### 7.3. Golden Tests

- `npm run test:golden`: `14/14`, `0` failures.

### 7.4. Historical R2.1

- `npm run verify:baseline`: `28/28`, `0` mismatches.
- aggregate:
  `a9a454f5033598a46f0b45c56478baefd1bfbeb75ecfb3d7997f0c7053c97087`.

### 7.5. Extended architecture manifest

- `npm run verify:extended`: `27/27`, `0` mismatches.
- `STAGE_3A_REPORT.md` исключён из manifest, потому что его текст
  содержит aggregate manifest и создаёт циклическую зависимость hash.
- aggregate:
  `a354cf5b5fe705ace8c010a810ee8437f046325ef655fe301d34ad00dfb800b1`.

### 7.6. Type-check и build

- `npm run lint`: passed.
- `npm run build`: passed.
- `git diff --check`: passed.

Build имеет только существующие Vite warnings:

- `configLoader: 'native'`;
- chunk size.

## 8. Результаты регрессионной защиты R2.1

Сохранено:

- historical manifest не изменялся;
- `n=1` validation без explicit mode работает;
- `n=1` Golden Tests прошли;
- прежняя Möbius seam `-v` сохранена;
- прежняя parameterization не изменялась;
- прежние численные R2.1 результаты не изменялись;
- `npm run verify:baseline` проходит по исходному commit.

## 9. Ограничения и известные дефекты

1. `n=2` входит в production runtime только при explicit
   `topologyMode='orientable-annulus'`.
2. `n=4` остаётся недопустимым.
3. UI не изменялся; `n=2` не включён в пользовательский интерфейс.
4. `validateInputs` — единственная точка, которая разрешает `n=2`.
5. `computeGlobalStats` использует TopologySpec, но
   `computeGaussLegendreArea` и bending energy остаются общими
   parametric integrations.
6. Universal 3D self-intersection detector отсутствует.
7. `findPreimageSet` остаётся heuristic и не является proof.
8. E-02B-C11 (локальный second/third-order axis contact) остаётся
   PENDING.
9. `n=2` classification использует existing GeometryState labels,
   но отдельный annulus branch есть в `classifyGeometryState`.
10. Full `n=2` support не означает автоматическую поддержку `n=4`.

## 10. Что ещё необходимо сделать для полноценной поддержки n=2

До полного production release требуется:

- независимый universal self-intersection detector;
- отдельные annulus labels в UI, если UI будет включён;
- расширенная проверка `n=2` при всех `W/R` и grid densities;
- отдельный mathematical proof audit для implementation;
- уточнение second/third-order axis contact;
- обновление provenance registry и verification metadata;
- отдельный post-Stage-3A extended manifest.

## 11. Готовность к Stage 3B (n=4)

Stage 3B не начинался.

Архитектура готова к отдельному рассмотрению `n=4`, но
`validateInputs` намеренно оставляет `n=4` недопустимым.

Перед Stage 3B требуется отдельное разрешение пользователя.

## 12. Итог Stage 3A

Stage 3A завершён:

- `n=2` — явная production-конфигурация;
- periodic seam и annulus topology используются;
- `n=2` проходит доступный computational contour;
- E-02B witnesses проверены;
- R2.1 regressions сохранены;
- universal self-intersection proof остаётся PENDING;
- `n=4` не включён;
- commit/push не выполнялись.

## 13. Фактический Git status и diff

### 13.1. Git status

```text
## main...origin/main
 M package.json
 M scripts/verifyBaselineManifest.ts
 M src/cutting/chartAdapter.ts
 M src/cutting/materialIdentity.ts
 M src/grvl/grvl.test.ts
 M src/math/canonicalState.ts
 M src/math/crossVerification.ts
 M src/math/holonomy.ts
 M src/math/inverseMap.ts
 M src/math/mesh.ts
 M src/math/mobius.ts
 M src/math/topology.ts
 M src/mmgv/materialSpatialMetrics.ts
 M src/mmgv/representationBus.ts
 M src/mmgv/seamAudit.ts
 M src/mmgv/visualGeometry.ts
 M src/types.ts
?? docs/research/EVEN_N_SUPPORT_IMPLEMENTATION/
?? docs/research/EXTENDED_ARCHITECTURE_MANIFEST.json
?? scripts/r2_1Baseline.ts
?? scripts/verifyExtendedArchitectureManifest.ts
?? src/math/n2.test.ts
?? src/math/topologyMode.test.ts
?? src/math/topologyMode.ts
```

### 13.2. Diff stat

```text
17 files changed, 223 insertions(+), 71 deletions(-)
```

Untracked files не входят в `git diff --stat`.

### 13.3. Изменённые tracked-файлы

- `package.json`;
- `scripts/verifyBaselineManifest.ts`;
- `src/cutting/chartAdapter.ts`;
- `src/cutting/materialIdentity.ts`;
- `src/grvl/grvl.test.ts`;
- `src/math/canonicalState.ts`;
- `src/math/crossVerification.ts`;
- `src/math/holonomy.ts`;
- `src/math/inverseMap.ts`;
- `src/math/mesh.ts`;
- `src/math/mobius.ts`;
- `src/math/topology.ts`;
- `src/mmgv/materialSpatialMetrics.ts`;
- `src/mmgv/representationBus.ts`;
- `src/mmgv/seamAudit.ts`;
- `src/mmgv/visualGeometry.ts`;
- `src/types.ts`.

### 13.4. Новые файлы

- `docs/research/EVEN_N_SUPPORT_IMPLEMENTATION/STAGE_1_REPORT.md`;
- `docs/research/EVEN_N_SUPPORT_IMPLEMENTATION/STAGE_2_PRESTATE_REPORT.md`;
- `docs/research/EVEN_N_SUPPORT_IMPLEMENTATION/STAGE_2_REPORT.md`;
- `docs/research/EVEN_N_SUPPORT_IMPLEMENTATION/STAGE_3A_PRESTATE_REPORT.md`;
- `docs/research/EVEN_N_SUPPORT_IMPLEMENTATION/STAGE_3A_REPORT.md`;
- `docs/research/EXTENDED_ARCHITECTURE_MANIFEST.json`;
- `scripts/r2_1Baseline.ts`;
- `scripts/verifyExtendedArchitectureManifest.ts`;
- `src/math/n2.test.ts`;
- `src/math/topologyMode.test.ts`;
- `src/math/topologyMode.ts`.

### 13.5. Commit/push

- Commit не выполнялся.
- Push не выполнялся.
