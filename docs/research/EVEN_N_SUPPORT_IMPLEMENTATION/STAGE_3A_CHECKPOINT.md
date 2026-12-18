# Stage 3A — Local Checkpoint

**Дата:** 2026-12-18
**Назначение:** контрольная точка перед отдельным решением о локальном commit
и последующим Stage 3B.

## Git

- Working directory:
  `/home/andrii/Общедоступные/mobius-geometry-stand-stage1`.
- Branch:
  `main`.
- Исходный commit Stage 1:
  `40499de4934811c47b5932f0359c73accb1dc2ad`.
- Текущий HEAD:
  `40499de4934811c47b5932f0359c73accb1dc2ad`.
- Upstream:
  `origin/main`.
- `origin/main`:
  `40499de4934811c47b5932f0359c73accb1dc2ad`.
- `HEAD...origin/main`:
  `0 0`.
- Local HEAD и `origin/main` совпадают.
- Commit не выполнялся.
- Push не выполнялся.
- Fetch/pull не выполнялись.

## Актуальный Extended Architecture Manifest

- Файл:
  `docs/research/EXTENDED_ARCHITECTURE_MANIFEST.json`.
- Architecture version:
  `stage-3a-n2-computational-core`.
- File count:
  `27/27`.
- Aggregate SHA-256:
  `a354cf5b5fe705ace8c010a810ee8437f046325ef655fe301d34ad00dfb800b1`.
- `STAGE_3A_REPORT.md` намеренно исключён из manifest:
  его текст содержит aggregate manifest, поэтому включение отчёта
  создаёт циклическую зависимость hash.

## Результаты проверки

- `npm run verify:extended`: `27/27`, passed.
- `npm run verify:baseline`: `28/28`, passed.
- `npm run test:golden`: `14/14`, passed.
- `npm test`: `112/112`, passed.
- `npm run lint`: passed.
- `npm run build`: passed.
- `git diff --check`: passed.

## Проверка n=1, n=2 и n=4

- `n=1` без explicit topology mode:
  `validateInputs` -> `OK`.
- `n=2` с
  `topologyMode='orientable-annulus'`:
  `validateInputs` -> `OK`.
- `n=2` без explicit topology mode:
  `INVALID_DOMAIN`.
- `n=4` с annulus mode:
  `INVALID_DOMAIN`.

`n=4` не реализовывался.

## Изменённые tracked-файлы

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

## Новые файлы

- `docs/research/EVEN_N_SUPPORT_IMPLEMENTATION/STAGE_1_REPORT.md`;
- `docs/research/EVEN_N_SUPPORT_IMPLEMENTATION/STAGE_2_PRESTATE_REPORT.md`;
- `docs/research/EVEN_N_SUPPORT_IMPLEMENTATION/STAGE_2_REPORT.md`;
- `docs/research/EVEN_N_SUPPORT_IMPLEMENTATION/STAGE_3A_PRESTATE_REPORT.md`;
- `docs/research/EVEN_N_SUPPORT_IMPLEMENTATION/STAGE_3A_REPORT.md`;
- `docs/research/EVEN_N_SUPPORT_IMPLEMENTATION/STAGE_3A_CHECKPOINT.md`;
- `docs/research/EVEN_N_SUPPORT_IMPLEMENTATION/STAGE_3A_FINAL_RECONCILIATION_REPORT.md`;
- `docs/research/EXTENDED_ARCHITECTURE_MANIFEST.json`;
- `scripts/r2_1Baseline.ts`;
- `scripts/verifyExtendedArchitectureManifest.ts`;
- `src/math/n2.test.ts`;
- `src/math/topologyMode.test.ts`;
- `src/math/topologyMode.ts`.

## Ограничения текущего состояния

- `n=2` поддерживается только с explicit annulus mode.
- `n=4` остаётся недопустимым.
- UI не изменялся.
- Universal 3D self-intersection detector не реализован.
- `findPreimageSet` остаётся heuristic.
- E-02B-C11 остаётся PENDING.
- Stage 3B не начинался.

## Рекомендуемый порядок локального commit

1. После отдельного согласования пользователя проверить список
   changed/untracked файлов.
2. Проверить, что в commit нет посторонних или секретных файлов.
3. Создать локальный commit Stage 3A.
4. Проверить `git status`, HEAD и diff commit.
5. До Stage 3B сохранить commit как контрольную точку.

## Рекомендуемый порядок будущего push

1. Завершить Stage 3B и общую проверку Stage 3.
2. Согласовать локальный commit.
3. Проверить расхождения с `origin/main`.
4. При отсутствии конфликтов выполнить push только после отдельного
   разрешения пользователя.
5. После публикации сверить опубликованный commit и контрольные суммы.

Никакого commit/push сейчас не выполнялось.
