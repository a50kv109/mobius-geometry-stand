# Stage 3A — Pre-implementation Audit

**Дата:** 2026-12-18
**Цель:** фиксировать текущее состояние перед подключением `n=2`
к вычислительному ядру.

## 1. Git и рабочая копия

- Working directory:
  `/home/andrii/Общедоступные/mobius-geometry-stand-stage1`.
- Branch:
  `main`.
- HEAD:
  `40499de4934811c47b5932f0359c73accb1dc2ad`.
- Исходный commit Stage 1 доступен.
- Remote:
  `https://github.com/a50kv109/mobius-geometry-stand.git`.
- До Stage 3A рабочее состояние содержит Stage 2 modifications и
  untracked Stage 2 files.
- Commit/push не выполнялись.

## 2. Stage 2 artifacts

Найдены:

- `src/math/topologyMode.ts`;
- `src/math/topologyMode.test.ts`;
- `docs/research/EVEN_N_SUPPORT_IMPLEMENTATION/STAGE_1_REPORT.md`;
- `docs/research/EVEN_N_SUPPORT_IMPLEMENTATION/STAGE_2_PRESTATE_REPORT.md`;
- `docs/research/EVEN_N_SUPPORT_IMPLEMENTATION/STAGE_2_REPORT.md`;
- `docs/research/EXTENDED_ARCHITECTURE_MANIFEST.json`.

## 3. Проверки до изменений

- `npm run verify:baseline`: `28/28`, passed.
- `npm run verify:extended`: `22/22`, passed.
- `npm test`: `105/105`, passed.
- `npm run test:golden`: `14/14`, passed.

## 4. Текущее состояние ядра

### 4.1. `validateInputs`

`src/math/mobius.ts` явно запрещает чётные `n`:

```ts
!Number.isInteger(params.n) || params.n < 1 || params.n % 2 === 0
```

Текущий `MobiusParams` не содержит явного topology mode.

### 4.2. `evaluateMobiusPosition`

Формула уже использует `k = n / 2` и для `n=2` даёт
`theta = u + twistOffset`. Координатная формула не содержит явного
запрета чётности.

### 4.3. `evaluateMobiusDerivatives`

Аналитические производные также используют `k = n / 2`.
Для `n=2` формула имеет правильный общий вид, но требуется
независимая проверка конечными разностями.

### 4.4. `classifyGeometryState`

Для чётных `n` функция возвращает `NOT_EVALUATED`.
Классические пороги `W/R=2` и `W/R=4` применяются только к
`n=1`.

### 4.5. `computeGlobalStats`

Шовная проверка жёстко использует:

```ts
evaluateMobiusPosition(2 * Math.PI, -v, params)
```

Поэтому `n=2` получает старый Möbius seam residual.

### 4.6. TopologySpec

Stage 2 подключил общий контракт к:

- topology glue map;
- inverse wrapping;
- holonomy;
- canonical state;
- mesh;
- MMGV representation/seam audit/material/visual geometry;
- cutting chart adapter/material identity.

Stage 2 не снимает `validateInputs`.

## 5. Точки, где чётные n пока запрещены

- `validateInputs`;
- `classifyGeometryState`;
- `buildCanonicalState` возвращает `INVALID_DOMAIN` для `n=2`;
- `computeGlobalStats` использует старый seam;
- UI не включает `n=2`.

## 6. Предполагаемый перечень изменений

- добавить минимальный explicit topology mode в `MobiusParams`;
- разрешить только `n=2` с explicit `orientable-annulus`;
- сохранить `n=1` и нечётные experimental режимы;
- оставить `n=4` недопустимым;
- подключить `SurfaceTopologySpec` к `computeGlobalStats`;
- добавить отдельную ветку классификации `n=2`;
- сохранить старые state labels без UI изменений;
- добавить тесты параметризации, производных, seam, stats,
  classification и E-02B witnesses;
- обновить extended manifest только после успешных тестов.

## 7. Риски обратной совместимости

- Изменение `validateInputs` может затронуть R2.1 Golden Tests.
- Изменение `classifyGeometryState` может затронуть GRVL.
- Изменение `computeGlobalStats` может изменить `n=1` seam residual.
- Добавление optional topology mode должно не менять существующие
  вызовы без этого поля.
- Неправильная карта шва в stats даст ложный `SEAM_DISCONTINUITY_WARN`.
- Неправильная классификация `n=2` может перенести пороги `n=1`.

## 8. Предварительный probe `n=2`

Для `R=2, W=1, n=2`:

- `validateInputs` возвращает `INVALID_DOMAIN`;
- позиция на шве равна `r(0,v)` и `r(2π,v)` в пределах
  floating-point noise;
- производные конечны;
- локальные metrics регулярны;
- GL area finite;
- bending energy converges;
- `computeGlobalStats` возвращает `seamMaxResidual=1`
  из-за старой `-v` карты;
- state = `NOT_EVALUATED`.

Этот probe подтверждает необходимость изменения
`computeGlobalStats` и validation.
