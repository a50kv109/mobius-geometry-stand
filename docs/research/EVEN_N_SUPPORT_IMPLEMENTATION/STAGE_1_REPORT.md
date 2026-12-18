# Stage 1 — TopologySpec Foundation

**Дата:** 2026-12-18
**Статус:** Foundation готов; расширение чётных `n` в существующем
функциональном ядре ещё не включено.

## 1. Рабочая копия и Git baseline

- Точная рабочая папка:
  `/home/andrii/Общедоступные/mobius-geometry-stand-stage1`.
- Это отдельный Git-клон; старая пользовательская копия не изменялась.
- Remote:
  `https://github.com/a50kv109/mobius-geometry-stand.git`.
- Branch:
  `main`.
- Исходный commit:
  `40499de4934811c47b5932f0359c73accb1dc2ad`.
- Commit message:
  `docs(research): add E-02B research results for even $n = 2m$ Möbius continuation`.
- До изменений `git status` был чистым.
- Commit и push не выполнялись.

Прикрепленный ZIP и fresh clone совпадают по содержимому, кроме `.git`.

## 2. Исходные проверки до изменений

До изменений выполнены:

- `npm test`:
  - `98/98` тестов прошли;
  - `0` ошибок.
- `npm run test:golden`:
  - `14/14` Golden Tests прошли;
  - `0` ошибок.
- `npm run verify:baseline`:
  - `28/28` файлов R2.1 matched;
  - aggregate SHA-256:
    `a9a454f5033598a46f0b45c56478baefd1bfbeb75ecfb3d7997f0c7053c97087`.

Зависимости были восстановлены через `bun install --frozen-lockfile`,
после первого запуска `npm test`, который завершился с
`tsx: not found`.

## 3. Изменённые файлы

Добавлены только два файла:

- `src/math/topologyMode.ts`;
- `src/math/topologyMode.test.ts`.

Существующие baseline-файлы не изменены:

- `src/math/topology.ts`;
- `src/math/inverseMap.ts`;
- `src/math/holonomy.ts`.

Это намеренно сохранено из-за жёсткого R2.1-baseline-теста:
`GRVL-11` проверяет ровно `28` файлов и жёстко зашитый aggregate
SHA-256. Любая модификация этих baseline-файлов приводила бы к
неуспешному исходному тесту без ослабления проверки.

## 4. Архитектура TopologySpec

### 4.1. Типы

В `src/math/topologyMode.ts` определены:

- `SurfaceTopologyMode`:
  - `'mobius'`;
  - `'orientable-annulus'`.
- `SeamCombinatorialKind`:
  - `'mobius'`;
  - `'cylinder'`.
- `SurfaceTopologySpec`.

### 4.2. Контракт

`SurfaceTopologySpec` содержит:

- `n`;
- `mode`;
- `mapV`;
- `vGlueJacobianSign`;
- `boundaryComponents`;
- `orientable`;
- `semanticId`;
- `combinatorialKind`.

### 4.3. Правила разрешения

`resolveTopologyMode(n)`:

- принимает только положительные целые `n`;
- для нечётного `n` возвращает `'mobius'`;
- для чётного `n` возвращает `'orientable-annulus'`;
- для `0`, отрицательных, дробных, `NaN` и `Infinity` бросает
  `RangeError`.

`createSurfaceTopologySpec(n)` создаёт полный контракт:

#### Нечётные `n`

- `mapV(v) = -v`;
- `vGlueJacobianSign = -1`;
- `boundaryComponents = 1`;
- `orientable = false`;
- `combinatorialKind = 'mobius'`;
- `n=1`:
  `mobius-stand::surface::classical-mobius-n1`;
- `n=3,5,...`:
  `mobius-stand::surface::experimental-mobius-nN`.

#### Чётные `n`

- `mapV(v) = +v`;
- `vGlueJacobianSign = +1`;
- `boundaryComponents = 2`;
- `orientable = true`;
- `combinatorialKind = 'cylinder'`;
- semantic ID:
  `mobius-stand::surface::orientable-annulus`.

### 4.4. Разделение понятий

Контракт явно разделяет:

1. **Математический класс поверхности**:
   `mode`.
2. **Комбинаторную карту склейки**:
   `combinatorialKind`.
3. **Семантическую идентичность**:
   `semanticId`.

Таким образом, annulus и control cylinder могут использовать одинаковую
комбинаторную карту `'cylinder'`, но не получают одинаковую
математическую идентичность или semantic ID.

Чётный режим не называется Möbius.

## 5. Тесты Stage 1

Добавлен `src/math/topologyMode.test.ts`.

Проверены:

- `n=1`;
- `n=2`;
- `n=3`;
- `n=4`;
- `n=5`;
- недопустимые значения `n`.

Проверяемые свойства:

- режим;
- карта шва;
- знак производной карты;
- число компонент границы;
- ориентируемость;
- semantic ID;
- комбинаторный kind;
- glue map для Möbius;
- glue map для orientable annulus;
- топологические инварианты annulus:
  `b=2`, `omega=0`, manifold.

Целевой запуск:

- `npx tsx --test src/math/topologyMode.test.ts`;
- `3/3` теста прошли;
- `0` ошибок.

## 6. Финальные проверки после изменений

- `npm test`:
  - `101/101` тестов прошли;
  - `0` ошибок.
- `npm run test:golden`:
  - `14/14` Golden Tests прошли;
  - `0` ошибок.
- `npm run verify:baseline`:
  - `28/28` R2.1-файлов matched;
  - `0` mismatches;
  - aggregate SHA-256 остался:
    `a9a454f5033598a46f0b45c56478baefd1bfbeb75ecfb3d7997f0c7053c97087`.
- `npm run lint`:
  - прошёл.
- `npm run build`:
  - прошёл;
  - присутствует только существующее Vite warning о
    `configLoader: 'native'` и размере chunks.
- `git diff --check`:
  - ошибок нет.

## 7. Проверка обратной совместимости

R2.1 сохранён:

- исходные `src/math/topology.ts`, `src/math/inverseMap.ts`,
  `src/math/holonomy.ts` не изменены;
- исходный frozen baseline остался неизменным;
- прежние Golden Tests прошли без ослабления;
- прежние `n=1`-поведения и численные эталонные значения не изменились;
- `validateInputs`, `classifyGeometryState`,
  `evaluateMobiusPosition`, `evaluateMobiusDerivatives`,
  `computeGlobalStats`, UI и classification самопересечений не изменялись.

## 8. Зависимости от чётности, которые остались

На Stage 1 production-интеграция ещё не выполнена. Следующие
зависимости остаются в существующих модулях:

- `src/math/inverseMap.ts`:
  - локальная проверка `n % 2 !== 0`;
  - переворот `v` для нечётных `n`.
- `src/math/holonomy.ts`:
  - локальная проверка `Math.abs(params.n % 2) === 1`;
  - локальная генерация `mapV`.
- `src/math/topology.ts`:
  - комбинаторный `kind` `'mobius' | 'cylinder'`;
  - `jMapped = nv - j` или `j`.
- `src/math/mobius.ts`:
  - `validateInputs` запрещает чётные `n`;
  - `classifyGeometryState` не поддерживает чётный режим;
  - `computeGlobalStats` жёстко использует антипериодический шов.
- `src/math/canonicalState.ts`:
  - жёстко строит Möbius quotient.
- `src/mmgv/*`:
  - локальные условия чётности и `jMapped`.

Эти зависимости намеренно не изменялись на Stage 1.

## 9. Компоненты для следующего этапа

Следующий Stage 2 должен подключить `SurfaceTopologySpec` к:

1. `src/math/topology.ts`
   - `buildGlueMap`;
   - `buildQuotientMesh`;
   - semantic ID;
   - явное отделение annulus от control cylinder.
2. `src/math/inverseMap.ts`
   - единый `wrapSurfaceDomain`;
   - сохранение legacy alias для обратной совместимости.
3. `src/math/holonomy.ts`
   - `createMobiusSurfaceEvaluator`;
   - единый `mapV`;
   - явная метка `OrientableAnnulus` для чётных `n`.
4. Связанные типы и callers:
   - `canonicalState`;
   - representation bus;
   - seam audit;
   - material spatial metrics.

Перед подключением этих модулей нужно согласовать стратегию
обновления frozen R2.1 baseline, потому что исходные тесты жёстко
проверяют 28 SHA-256 и aggregate.

## 10. Известные ограничения

- `TopologySpec` пока не используется существующим runtime-кодом.
- Полная поддержка чётных `n` отсутствует.
- `validateInputs` продолжает запрещать чётные `n`.
- `classifyGeometryState` продолжает возвращать
  `NOT_EVALUATED` для чётных `n`.
- `computeGlobalStats` продолжает использовать антипериодический шов.
- UI продолжает работать только с прежним набором `n`.
- `n=2,4` пока не являются полноценными runtime-конфигурациями.
- Топологический контракт не доказует корректность
  `evaluateMobiusPosition`/derivatives для чётных `n`;
  это отдельная проверка на последующих этапах.

## 11. Итог Stage 1

Stage 1 завершён в безопасной форме:

- единый контракт двух топологических классов создан;
- `n=1..5` и invalid-domain протестированы;
- комбинаторная карта разделена от математического класса и semantic ID;
- R2.1 frozen baseline и прежние тесты сохранены;
- существующее ядро не расширено;
- production-подключение отложено до отдельного Stage 2.
