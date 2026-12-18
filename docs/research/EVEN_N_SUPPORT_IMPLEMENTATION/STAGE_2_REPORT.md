# Stage 2 — TopologySpec Production Integration

**Дата:** 2026-12-18
**Статус:** Production-интеграция TopologySpec завершена; полноценная
поддержка чётных `n` в математическом ядре ещё не включена.

## 1. Исходное состояние Git

- Working directory:
  `/home/andrii/Общедоступные/mobius-geometry-stand-stage1`.
- Branch:
  `main`.
- Исходный commit:
  `40499de4934811c47b5932f0359c73accb1dc2ad`.
- До Stage 2 рабочее состояние содержало только Stage 1 artifacts:
  - `src/math/topologyMode.ts`;
  - `src/math/topologyMode.test.ts`;
  - `docs/research/EVEN_N_SUPPORT_IMPLEMENTATION/STAGE_1_REPORT.md`.
- Commit/push не выполнялись.
- Старая распакованная копия и GitHub не изменялись.

До Stage 2 выполнены:

- `npm test`: `101/101`;
- `npm run test:golden`: `14/14`;
- `npm run verify:baseline`: `28/28`;
- `npm run lint`: passed;
- `npm run build`: passed.

Отдельный prestate report сохранён в:

- `docs/research/EVEN_N_SUPPORT_IMPLEMENTATION/STAGE_2_PRESTATE_REPORT.md`.

## 2. Перечень изменённых файлов

### 2.1. TopologySpec и production-интеграция

- `src/math/topologyMode.ts`;
- `src/math/topologyMode.test.ts`;
- `src/math/topology.ts`;
- `src/math/inverseMap.ts`;
- `src/math/holonomy.ts`;
- `src/math/canonicalState.ts`;
- `src/math/mesh.ts`;
- `src/mmgv/representationBus.ts`;
- `src/mmgv/seamAudit.ts`;
- `src/mmgv/materialSpatialMetrics.ts`;
- `src/mmgv/visualGeometry.ts`;
- `src/cutting/chartAdapter.ts`;
- `src/cutting/materialIdentity.ts`.

### 2.2. R2.1 attestation и extended architecture

- `scripts/r2_1Baseline.ts`;
- `scripts/verifyBaselineManifest.ts`;
- `scripts/verifyExtendedArchitectureManifest.ts`;
- `docs/research/EXTENDED_ARCHITECTURE_MANIFEST.json`;
- `src/grvl/grvl.test.ts`;
- `package.json`.

### 2.3. Отчёты

- `docs/research/EVEN_N_SUPPORT_IMPLEMENTATION/STAGE_2_PRESTATE_REPORT.md`;
- `docs/research/EVEN_N_SUPPORT_IMPLEMENTATION/STAGE_2_REPORT.md`.

`src/cutting/seamGlue.ts` не изменялся: он уже является generic
seam-table и принимает `seamSign` извне.

## 3. Архитектура интеграции

`SurfaceTopologySpec` остаётся единым источником:

- математического режима;
- карты шва;
- знака производной карты;
- числа компонент границы;
- ориентируемости;
- semantic ID;
- комбинаторного kind.

Разделение понятий сохранено:

1. `mode`:
   - `mobius`;
   - `orientable-annulus`.
2. `combinatorialKind`:
   - `mobius`;
   - `cylinder`.
3. `semanticId`:
   - классическая Möbius-модель;
   - экспериментальная Möbius-модель;
   - `orientable-annulus`.

Annulus использует комбинаторный kind `cylinder`, но сохраняет
математический mode `orientable-annulus` и отдельный semantic ID.
Он не смешивается с control cylinder.

## 4. Схема прохождения TopologySpec через модули

### 4.1. Реально использующие контракт

- `src/math/topology.ts`
  - `buildGlueMapForTopology`;
  - `buildQuotientMeshForTopology`.
- `src/math/inverseMap.ts`
  - `wrapSurfaceDomain`;
  - `wrapMobiusDomain` остаётся compatibility alias;
  - deduplication прообразов использует `topology.mapV`.
- `src/math/holonomy.ts`
  - `createMobiusSurfaceEvaluator`;
  - для чётного `n` label:
    `OrientableAnnulus(n=...)`.
- `src/math/canonicalState.ts`
  - `buildSemanticId`;
  - выбор quotient topology;
  - `buildCanonicalState(n=2)` строит annulus topology,
    но сохраняет `INVALID_DOMAIN`.
- `src/math/mesh.ts`
  - `buildMobiusMeshGeometry` получает annulus glue map.
- `src/mmgv/representationBus.ts`
  - `wrapSurfaceDomain`;
  - jCanonical/jMapped;
  - node IDs;
  - model IDs;
  - spatial IDs.
- `src/mmgv/seamAudit.ts`
  - `buildGlueMapForTopology`;
  - `seamSign`;
  - `createMobiusSurfaceEvaluator`.
- `src/mmgv/materialSpatialMetrics.ts`
  - quotient mesh;
  - face IDs;
  - model ID.
- `src/mmgv/visualGeometry.ts`
  - seam material node detection по topology mode.
- `src/cutting/chartAdapter.ts`
  - `seamSign`;
  - label;
  - `wrapSurfaceDomain`.
- `src/cutting/materialIdentity.ts`
  - canonicalization через `wrapSurfaceDomain`.

### 4.2. Подготовлены, но ещё не подключены

- `src/math/mobius.ts`
  - `validateInputs` продолжает запрещать чётные `n`;
  - `classifyGeometryState` не изменён;
  - `computeGlobalStats` ещё не использует TopologySpec.
- `src/math/verification.ts`
  - Golden/verification logic продолжает жёстко использовать
    `r(2π,-v)` для R2.1.
- UI/presets
  - не включают полноценные `n=2,4`.
- `src/cutting/seamGlue.ts`
  - generic table уже принимает знак извне;
  - локального условия чётности нет.

## 5. Изменения обработки шва

### 5.1. Нечётные `n`

- `mapV(v) = -v`;
- `vGlueJacobianSign = -1`;
- `wrapSurfaceDomain` переворачивает `v`;
- `jMapped = nv - j`;
- normal sign remains orientation-reversing.

### 5.2. Чётные `n`

- `mapV(v) = +v`;
- `vGlueJacobianSign = +1`;
- `wrapSurfaceDomain` сохраняет `v`;
- `jMapped = j`;
- normal sign remains orientation-preserving.

Legacy `wrapMobiusDomain` сохранён как alias для
`wrapSurfaceDomain`. Это сохраняет совместимость с существующими
caller-модулями.

Deduplication `findPreimageSet` теперь вычисляет разницу
`existing.v - topology.mapV(res.v)` вместо жёстко зашитого
`existing.v + res.v`. Для чётного `n` периодическая карта
сохраняет `v`, а для нечётного — переворачивает.

## 6. Изменения дискретной топологии

`buildGlueMapForTopology`:

- получает общий `SurfaceTopologySpec`;
- использует `combinatorialKind`;
- сохраняет `surfaceTopologyMode`;
- сохраняет отдельный `surfaceSemanticId`;
- формирует mesh vertex IDs в соответствии с mathematical mode.

Для annulus:

- `kind='cylinder'` как комбинаторная карта;
- `surfaceTopologyMode='orientable-annulus'`;
- `surfaceSemanticId='mobius-stand::surface::orientable-annulus'`;
- `jMapped=j`.

Для Möbius:

- `kind='mobius'`;
- `surfaceTopologyMode='mobius'`;
- `jMapped=nv-j`.

Интеграционные тесты проверяют:

- `b=2`;
- `omega=0`;
- `chi=0`;
- manifold;
- отдельный semantic ID;
- annulus mesh geometry.

## 7. Стратегия сохранения R2.1

Исторический `docs/research/BASELINE_MANIFEST.json` не изменялся.

Для проверки исходного R2.1 создан `scripts/r2_1Baseline.ts`:

- фиксирует source commit:
  `40499de4934811c47b5932f0359c73accb1dc2ad`;
- читает 28 исторических файлов через `git show`;
- не читает текущие modified файлы.

`scripts/verifyBaselineManifest.ts` теперь проверяет:

- 28 manifest entries;
- точные SHA-256;
- исходный aggregate:
  `a9a454f5033598a46f0b45c56478baefd1bfbeb75ecfb3d7997f0c7053c97087`.

GRVL-11 сохранён как строгая проверка:

- 28 entries;
- exact per-file hashes;
- exact aggregate.

Изменён только способ чтения файлов: вместо текущего workspace
используется Git blob исходного commit. Это не ослабляет проверку
и позволяет изменять production-файлы.

Для новой архитектуры создан отдельный:

- `docs/research/EXTENDED_ARCHITECTURE_MANIFEST.json`;
- `scripts/verifyExtendedArchitectureManifest.ts`;
- npm script `verify:extended`.

Отдельный manifest проверяет текущие files и aggregate новой версии.
Он не подменяет исторический baseline.

## 8. Результаты тестов

### 8.1. Полный suite

- `npm test`: `105/105`, `0` failures.

### 8.2. Golden Tests

- `npm run test:golden`: `14/14`, `0` failures.

### 8.3. Исторический R2.1 baseline

- `npm run verify:baseline`: `28/28`, `0` mismatches.
- aggregate:
  `a9a454f5033598a46f0b45c56478baefd1bfbeb75ecfb3d7997f0c7053c97087`.

### 8.4. Extended architecture manifest

- `npm run verify:extended`: `22/22`, `0` mismatches.

### 8.5. GRVL

- `npm run test:grvl`: `14/14`, `0` failures.
- GRVL-11 подтверждает исходный R2.1 по Git commit.

### 8.6. Целевые TopologySpec-тесты

- `npx tsx --test src/math/topologyMode.test.ts`: `7/7`, `0` failures.

Проверены:

- `n=1,2,3,4,5`;
- invalid-domain;
- mapV;
- sign;
- boundary components;
- orientability;
- semantic IDs;
- glue map;
- quotient topology;
- seam wrapping;
- canonicalization;
- preimage dedup;
- holonomy;
- chart adapter;
- canonical state;
- representation bus;
- seam audit;
- material reference;
- visual geometry;
- mesh geometry.

### 8.7. Type-check и build

- `npm run lint`: passed.
- `npm run build`: passed.
- `git diff --check`: passed.

Build содержит только существующие Vite warnings:

- `configLoader: 'native'`;
- размер chunks > 500 KB.

## 9. Обнаруженные ошибки и ограничения

### 9.1. Найденная проблема

При первом интеграционном запуске `auditMobiusSeam(n=2)`
возвращал `INVALID_DOMAIN`. Это ожидаемо: Stage 2 не снимает
`validateInputs`.

Тест скорректирован:

- audit статус ожидается `INVALID_DOMAIN`;
- `buildMobiusSeamGlueTableFromBus(n=2)` проверяется на
  `seamSign=+1`.

### 9.2. Ограничения

- `validateInputs` продолжает запрещать чётные `n`.
- `classifyGeometryState` не изменён.
- `evaluateMobiusPosition` и derivatives не изменены.
- `computeGlobalStats` не подключён к TopologySpec.
- Полноценные `n=2,4` UI-конфигурации отсутствуют.
- Новый detector самопересечений не реализован.
- E-02B утверждения не изменялись.
- `buildCanonicalState(n=2)` может построить annulus topology,
  но возвращает `INVALID_DOMAIN`.
- `auditMobiusSeam(n=2)` также остаётся `INVALID_DOMAIN`.

## 10. Что ещё не подключено

На Stage 2 намеренно не подключены:

- `src/math/mobius.ts`
  - validation;
  - classification;
  - global stats seam residual.
- `src/math/verification.ts`
  - R2.1 Golden/verification logic.
- UI:
  - `ParameterRail`;
  - presets;
  - localization.
- новый detector самопересечений;
- curvature/metrics algorithms;
- coordinate/derivative formulas.

Осталось проверить на Stage 3:

- реальное вычислительное ядро для `n=2,4`;
- классификация состояний annulus;
- нормали и кривизна;
- general self-intersection;
- exact E-02B witnesses.

## 11. Готовность к Stage 3

Архитектура готова к подключению математического ядра:

- единый topology contract существует;
- production-модули используют согласованный mapV;
- annulus semantic ID отделён от control cylinder;
- glue map и quotient topology готовы;
- canonicalization/dedup используют contract;
- representation bus/seam audit/material/visual geometry согласованы;
- R2.1 исторический baseline проверяется по исходному commit;
- отдельный extended architecture manifest создаётся.

Stage 3 должен начать только после отдельного разрешения.

## 12. Нерешённые математические вопросы

1. Локальный характер касания вдоль оси Z:
   пересечение листов с переходом стороны или касательное отскакивание.
2. Полная регулярность чётной модели при `W/R=2` и `W/R>2`.
3. Знаки гауссовой кривизны во всех регулярных точках.
4. Анизотропия и `twistOffset` для нормалей/кривизны.
5. Нулевые и почти нулевые значения регулярности.
6. Общий 3D self-intersection detector.
7. Дискретная аппроксимация при высоких `W/R`.
8. Связность ветвей для нечётных `n>=5` — отдельная задача.
