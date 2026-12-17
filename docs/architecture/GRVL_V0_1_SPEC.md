# GRVL v0.1 — Geometry Result Validation Layer Specification

**Версия слоя:** `0.1.1` (MMG M1.0.1 — Documentation & Validation Refinement поверх M1 Phase 1 `GRVL v0.1.0`)  
**Версия приложения (`package.json`):** `2.4.0-r2.1`  
**Версия замороженного математического ядра:** `R2.1` (`a9a454f5033598a46f0b45c56478baefd1bfbeb75ecfb3d7997f0c7053c97087`)  
**Исследовательский baseline:** `MMG 2.4.2 — Research Baseline`  
**Дата фиксации:** 17 декабря 2026

---

## 1. Назначение и архитектурное размещение

**GRVL (Geometry Result Validation Layer)** — изолированный подсистемный слой в `src/grvl/`, предназначенный для автоматической проверки геометрических результатов и качества эпистемических оснований, на которых эти результаты получены.

### Жёсткие архитектурные границы
1. **Изоляция от математического ядра:** GRVL размещён в отдельном каталоге `src/grvl/` и обращается к `src/math/*` исключительно в режиме чтения. Файлы `src/math/*`, `src/developable/*`, `src/cutting/*` не модифицируются и контролируются манифестом `docs/research/BASELINE_MANIFEST.json`.
2. **Запрет фиктивной независимости:** GRVL v0.1 не создаёт псевдо-независимых дубликатов алгоритмов. Всякая проверка, использующая тот же вычислительный маршрут или корень параметризации, маркируется честно (`NONE_SELF_CONSISTENCY` или `PARTIAL_SHARED_ROOT`).
3. **Запрет ложного `PASS` для невыполненных проверок:** Проверки за пределами доказанной области применимости или требующие отсутствующих модулей (например, M2 Multi-Method Engine или общего 3D-детектора самопересечений) обязаны возвращать `status: 'PENDING'`.

---

## 2. Модульная структура `src/grvl/`

| Модуль | Ответственность | Идентификаторы проверок |
|---|---|---|
| `src/grvl/types.ts` | Контракты данных `GrvlCheckResult`, `GrvlMethodOrigin`, `GrvlPairwiseResidual`, `GrvlEstimatorDescriptor`, `GrvlEpistemicTaxonomyLevel`, статусы достоверности, уровни независимости, отчёт `GrvlValidationReport` | — |
| `src/grvl/analyticalInvariants.ts` | Группа 1: знак $K<0$, регулярность/конечность полей, тождества I/II форм и линейчатой поверхности, замкнутые формулы центральной линии $v=0$ | `GRVL-AI-01` .. `GRVL-AI-04` |
| `src/grvl/dimensionlessValidation.ts` | Группа 2: безразмерное отношение $A/(RW)$ в доказанных границах Йенсена + раздельные попарные остатки `GL_VS_SIMPSON`, `GL_VS_DISCRETE`, `SIMPSON_VS_DISCRETE`, контроль $W$ против $w=W/2$, regression-защита от ошибки удвоения Grok | `GRVL-DIM-01` .. `GRVL-DIM-03` |
| `src/grvl/scaleInvariance.ts` | Группа 3: закон масштабирования $A(\lambda R, \lambda W)=\lambda^2 A(R,W)$, инвариантность нормированной площади при постоянном $W/R$, согласование масштабирования с раздельными попарными остатками по GL/Simpson/Discrete | `GRVL-SI-01` .. `GRVL-SI-03` |
| `src/grvl/criticalStateValidation.ts` | Группа 4: переходы режимов при $W/R=2$ и $W/R=4$ строго для $n=1,\text{twistOffset}=0$, геометрические свидетели контакта, изоляция экспериментальных параметров, явный `PENDING` для общего 3D-детектора самопересечений | `GRVL-CS-01` .. `GRVL-CS-04` |
| `src/grvl/provenanceValidator.ts` | Группа 5: мета-аудитор `auditGrvlResults()` (режим `STRUCTURAL_INDEPENDENCE_AUDIT`), функция `mapIndependenceLevelToEpistemicTaxonomy()`, проверки полноты происхождения и явный `PENDING` готовности к M2 | `GRVL-PI-01` .. `GRVL-PI-03` |
| `src/grvl/index.ts` | Оркестратор `runGrvlValidationSuite(params, options)` и сводная агрегация | Все 17 проверок |
| `src/grvl/grvl.test.ts` | Автоматический набор unit-, раздельно-остаточных и негативных/адверсарных тестов (`node:test`) | `GRVL-01` .. `GRVL-14` |
| `src/grvl/experiments/E01ParityExperiment.ts` | Эксперимент E-01 (проверка чётности $n$ и замыкания поверхности) + `E01ParityExperiment.test.ts` | `E01-01` .. `E01-04` |

---

## 3. Контракт записи результата (`GrvlCheckResult`)

Каждая проверка обязана сохранять 10 базовых полей происхождения и верификации:

1. `checkId` — уникальный непустой идентификатор (`GRVL-<GROUP>-<NN>`).
2. `inputParams` — зафиксированный непустой объект входных параметров проверки.
3. `computationMethod` — непустое точное описание вычислительного метода.
4. `expected` — ожидаемое значение, аналитический интервал или структурное условие.
5. `actual` — фактически полученный результат.
6. `residual` — численный остаток (`number | null`).
7. `tolerance` — заданный неотрицательный конечный допуск (`number | null`).
8. `status` — строго `'PASS' | 'FAIL' | 'PENDING'`.
9. `methodOrigin` — структурированное происхождение: `sourceModules`, `sourceSymbols`, `representationOrigins`, `referenceModules`, `referenceSymbols`, `sharedDependencies`, `isSelfConsistentOnly`.
10. `independenceLevel` — степень независимости подтверждения (`NONE_SELF_CONSISTENCY`, `PARTIAL_SHARED_ROOT`, `INDEPENDENT_EXTERNAL`, `NOT_APPLICABLE_PENDING`) + булев инвариант `isIndependentConfirmation`.

Дополнительно фиксируются:
- `title`, `group`, `domainOfValidity`, `epistemicStatus` (`PROVEN`, `VERIFIED`, `VERIFIED-NUM`, `ENGINEERING-CHECK`, `PARTIAL`, `PENDING`), `evidenceCategory` (`MATHEMATICALLY_PROVEN`, `NUMERICALLY_VERIFIED`, `ENGINEERING_REGRESSION`, `PENDING_VERIFICATION`), `notes`;
- опциональный массив `pairwiseResiduals?: GrvlPairwiseResidual[]` для многометодных проверок (`GRVL-DIM-01`, `GRVL-SI-03`), сохраняющий **раздельные** численные остатки для каждой пары оценщиков (`comparisonId`: `GL_VS_SIMPSON`, `GL_VS_DISCRETE`, `SIMPSON_VS_DISCRETE`) с индивидуальными `leftValue`, `rightValue`, `residual`, `tolerance`, `passed`, `metricUnit` и полным происхождением обоих оценщиков (`leftEstimator`, `rightEstimator`: `estimatorId`, `label`, `sourceModule`, `sourceSymbol`, `representationOrigin`). Агрегация в одно «общее» число без сохранения раздельных остатков запрещена.

---

## 4. Правила эпистемической дисциплины и область действия `auditGrvlResults`

### 4.1. Честный статус аудита: `STRUCTURAL_INDEPENDENCE_AUDIT`
`auditGrvlResults()` в `src/grvl/provenanceValidator.ts` выполняет **декларативный структурный аудит** метаданных происхождения (`auditCapability: 'STRUCTURAL_INDEPENDENCE_AUDIT'`).
Он **не выполняет** статический AST-анализ исходного кода и **не строит** runtime call-graph вызовов. В отчёте аудитора явно фиксируется список ограничений `auditLimitations`:
- аудит опирается на корректность декларации `methodOrigin` и `pairwiseResiduals` в коде проверки;
- фактическая программная независимость алгоритмов в M2 потребует дополнительной изоляции модулей/импортов или внешнего верификационного контура.

### 4.2. Соответствие внутренних уровней независимости таксономии эпистемических статусов (M1.0.1)

Функция `mapIndependenceLevelToEpistemicTaxonomy(level)` задаёт явное соответствие:

| Внутренний enum `GrvlIndependenceLevel` | Таксономический уровень `GrvlEpistemicTaxonomyLevel` | Смысл |
|---|---|---|
| `NONE_SELF_CONSISTENCY` | `SELF_CONSISTENCY` | Проверка использует тот же вычислительный маршрут/реализацию; не является независимым подтверждением |
| `PARTIAL_SHARED_ROOT` | `PARTIAL_CROSS_CHECK` | Сравнение разных квадратур/представлений (например, GL-32, 2D Simpson, дискретная сетка), разделяющих общий координатный корень R2.1 |
| `INDEPENDENT_EXTERNAL` | `INDEPENDENT_EXTERNAL` | Полностью независимая внешняя реализация/представление (зарезервировано за M2; в GRVL v0.1 равно 0) |
| `NOT_APPLICABLE_PENDING` | `STRUCTURAL_INDEPENDENCE_AUDIT` | Проверка в статусе `PENDING`, валидируемая только структурным аудитом метаданных |

### 4.3. Полный перечень классов нарушений `auditGrvlResults()` (10 кодов)

Мета-аудитор проверяет **все** обязательные поля контракта и перехватывает 10 классов нарушений:

| Код нарушения | Условие срабатывания |
|---|---|
| `MISSING_REQUIRED_FIELD` | Отсутствует или пусто любое из обязательных полей (`checkId`, `title`, `group`, непустой объект `inputParams`, `computationMethod`, `expected`, `actual`, `domainOfValidity`, `methodOrigin` и его массивы `sourceModules`/`sourceSymbols`/`representationOrigins`/`referenceModules`/`referenceSymbols`/`sharedDependencies`, `notes`) |
| `INVALID_FIELD_VALUE` | Невалидное значение enum (`status`, `epistemicStatus`, `evidenceCategory`, `independenceLevel`, `group`), не-булевы `isIndependentConfirmation` / `isSelfConsistentOnly`, не-числовой или отрицательный `tolerance`, не-конечный `residual` |
| `SELF_CONSISTENCY_CLAIMED_INDEPENDENT` | Проверка с `NONE_SELF_CONSISTENCY` или `isSelfConsistentOnly = true` заявляет `isIndependentConfirmation = true` |
| `SELF_CONSISTENCY_CLAIMED_VERIFIED` | Самосогласованная проверка пытается присвоить статус `epistemicStatus = 'VERIFIED'` |
| `PARTIAL_CLAIMED_INDEPENDENT` | Проверка с `PARTIAL_SHARED_ROOT` (общим корнем параметризации) пытается заявить `isIndependentConfirmation = true` или `epistemicStatus = 'VERIFIED'` |
| `FAKE_EXTERNAL_INDEPENDENCE` | Заявлен `INDEPENDENT_EXTERNAL` при пересекающихся `sourceModules`/`referenceModules` или `sourceSymbols`/`referenceSymbols`, отсутствии эталона или наличии общих зависимостей кода/координат (кроме скалярных `MobiusParams`) |
| `VERIFIED_ON_PENDING` | Проверка со статусом `PENDING` пытается получить `epistemicStatus = 'VERIFIED'` или `PROVEN` или `isIndependentConfirmation = true` |
| `PENDING_MISLABELED` | Проверка `PENDING` помечена как `PASS`/`FAIL`, либо несогласованы `epistemicStatus`/`evidenceCategory`/`independenceLevel` |
| `RESIDUAL_EXCEEDS_TOLERANCE_ON_PASS` | Проверка со статусом `PASS` имеет `residual > tolerance`, не-конечный `residual` или невалидный `tolerance` |
| `PAIRWISE_RESIDUAL_VIOLATION` | Невалидная структура `pairwiseResiduals`, несоответствие `passed` сравнению `residual <= tolerance`, либо скрытое превышение допуска в одной из пар на проверке со статусом `PASS` |

---

## 5. Ключевые математические контракты и уточнённая терминология (M1.0.1)

### 5.1. Разделение арифметической чётности и геометрического смысла параметра $n$ (по результатам E-01)

В документации и спецификациях MMG строго разделяются **арифметическая чётность целого числа** и **угловая скорость закручивания в коде**:

1. **Арифметическая чётность (стандартная конвенция $k \in \mathbb{Z}$):**
   - **чётные** целые числа имеют вид $n = 2k$, $k \in \mathbb{Z}$;
   - **нечётные** целые числа имеют вид $n = 2k + 1$, $k \in \mathbb{Z}$.
   Запись вида «нечётное $n = 2k$» при $k \in \mathbb{Z}$ математически противоречива и запрещена.

2. **Геометрический смысл параметра $n$ и переменная `k` в коде MMG:**
   - Параметр $n \in \mathbb{Z}_{\ge 1}$ — целое **число полуоборотов** ($\Delta\theta = n\pi$ при обходе $u \mapsto u + 2\pi$).
   - В исполняемом коде (`src/math/mobius.ts:78`, `src/grvl/analyticalInvariants.ts:89`, `src/grvl/dimensionlessValidation.ts:39`) локальная вещественная переменная `k = n / 2` (в формулах обозначаемая $k_{\text{rate}} := n / 2$) означает **угловую частоту закручивания** (число полных оборотов на $2\pi$).
   - Для **нечётного** $n = 2m + 1$ ($m \in \mathbb{Z}_{\ge 0}$): $k_{\text{rate}} = \frac{n}{2} = m + \frac{1}{2} \in \mathbb{Z}_{\ge 0} + \frac{1}{2}$, $(-1)^n = -1 \implies$ антипериодическая склейка $r(2\pi, -v) = r(0, v)$, смена знака нормали $\mathbf{n}(2\pi, -v) = -\mathbf{n}(0, v)$, **неориентируемая лента Мёбиуса** ($\omega = 1$, $b = 1$, $\chi = 0$). Домен `validateInputs` в R2.1 допускает строго нечётные $n \ge 1$.
   - Для **чётного** $n = 2m$ ($m \in \mathbb{Z}_{\ge 1}$): $k_{\text{rate}} = \frac{n}{2} = m \in \mathbb{Z}_{\ge 1}$, $(-1)^n = +1 \implies$ периодическая склейка $r(2\pi, +v) = r(0, v)$, сохранение знака нормали $\mathbf{n}(2\pi, +v) = +\mathbf{n}(0, v)$. Поверхность корректно называть **«ориентируемая полоса с топологией аннулюса»** (или *ориентируемая скрученная линейчатая полоса с топологией аннулюса*).

### 5.2. Разделение топологии, геометрии и вложения для чётных $n = 2m$ ($m \ge 1$)

Для чётного $n = 2m$ ($m \ge 1$) недопустимо называть получаемый объект просто «цилиндром» без уточнения уровня описания:

- **Топологический тип (подтверждено):** ориентируемая поверхность с двумя компонентами края ($b = 2$), эйлеровой характеристикой $\chi = 0$, $\beta_1 = 1$, $\omega = 0$ — гомеоморфна **аннулюсу** $S^1 \times [-1, 1]$ (в замороженном ядре `src/math/topology.ts` этот топологический класс исторически носит программный идентификатор `CYLINDER_TOPOLOGY` / `'cylinder'`, относящийся строго к топологическому типу склейки, но не к плоской цилиндрической геометрии).
- **Геометрическая форма (подтверждено формулой R2.1):** это **скрученная линейчатая поверхность со строго отрицательной гауссовой кривизной** $K < 0$ (так как $r_{vv} \equiv 0$, а $\langle r_{uv}, r_u \times r_v \rangle = \pm w^2 m R\,s_x s_y s_z \neq 0$), то есть **не** обычный прямой круговой плоский цилиндр ($K \equiv 0$).
- **Пространственное вложение и самопересечения (не верифицировано):** наличие или отсутствие самопересечений в $\mathbb{R}^3$ для чётных $n \ge 2$ в зависимости от $W/R$ и $\text{twistOffset}$ **не доказано и не проверено** (общий 3D-детектор самопересечений в R2.1 и GRVL v0.1 отсутствует, статус `PENDING`).

### 5.3. Три аналитических и классификационных контракта GRVL v0.1

1. **Строгая отрицательность гауссовой кривизны (`GRVL-AI-01`, `GRVL-AI-03`):**  
   Для линейчатой поверхности R2.1 $r_{vv} \equiv 0 \implies g \equiv 0$, а при угловой частоте $k_{\text{rate}} = n / 2$ смешанное произведение $\langle r_{uv}, r_u \times r_v \rangle = \pm w^2 k_{\text{rate}} R \, s_x s_y s_z \neq 0$ при $R>0, W>0, n\ge 1, s_x,s_y,s_z>0$, откуда на всей регулярной области:
   $$K(u,v) = -\frac{(w^2 k_{\text{rate}} R \, s_x s_y s_z)^2}{(EG - F^2)^2} < 0.$$
2. **Двусторонняя безразмерная оценка площади (`GRVL-DIM-01`, `GRVL-DIM-03`):**  
   Для изотропного масштабирования при любых $R>0, W>0$, любом положительном **нечётном** целом числе полуоборотов $n = 2m + 1$ ($m \in \mathbb{Z}_{\ge 0}$) и угловой частоте закручивания $k_{\text{rate}} = \frac{n}{2} = m + \frac{1}{2}$:
   $$2\pi < \frac{A}{R_{\text{eff}}\cdot W_{\text{eff}}} \le 2\pi \sqrt{1 + \frac{1/2 + k_{\text{rate}}^2}{12}\left(\frac{W}{R}\right)^2}.$$
   Ошибочная нормировка на полуширину $w = W/2$ даёт удвоенное значение $\approx 4\pi$, которое гарантированно выходит за верхнюю границу Йенсена и перехватывается `GRVL-DIM-03`.
3. **Границы применимости классификатора состояний (`GRVL-CS-01..04`):**  
   Пятиуровневый классификатор `classifyGeometryState` (`VALID`, `AXIS_TOUCH`, `AXIS_CROSSED_EMBEDDED`, `SELF_CONTACT`, `SELF_INTERSECTING`) валидирован **строго** для канонического случая $n=1, \text{twistOffset}=0$ и **не является** общим 3D-детектором самопересечений. Для нечётных $n \ge 3$ или $\text{twistOffset} \neq 0$ обязателен возврат `UNCLASSIFIED_EXPERIMENTAL`, для чётных/нецелых/неположительных $n$ — `NOT_EVALUATED`, а нереализованный общий геометрический детектор самопересечений фиксируется как `PENDING` (`GRVL-CS-04`).

---

## 6. Программный интерфейс (Headless API)

```ts
import {
  runGrvlValidationSuite,
  auditGrvlResults,
  mapIndependenceLevelToEpistemicTaxonomy,
} from './src/grvl';
import { MOBIUS_PRESETS } from './src/math/presets';

const report = runGrvlValidationSuite(MOBIUS_PRESETS[0].params);
// report.summary -> { total: 17, passed: 15, failed: 0, pending: 2, ... }
// report.provenanceAudit.auditCapability -> 'STRUCTURAL_INDEPENDENCE_AUDIT'
// report.provenanceAudit.violationCount -> 0
```
