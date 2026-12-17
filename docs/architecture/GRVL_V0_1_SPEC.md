# GRVL v0.1 — Geometry Result Validation Layer Specification

**Версия слоя:** `0.1.0` (MMG M1 — Phase 1)  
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
| `src/grvl/types.ts` | Контракты данных `GrvlCheckResult`, `GrvlMethodOrigin`, статусы достоверности, уровни независимости, отчёт `GrvlValidationReport` | — |
| `src/grvl/analyticalInvariants.ts` | Группа 1: знак $K<0$, регулярность/конечность полей, тождества I/II форм и линейчатой поверхности, замкнутые формулы центральной линии $v=0$ | `GRVL-AI-01` .. `GRVL-AI-04` |
| `src/grvl/dimensionlessValidation.ts` | Группа 2: безразмерное отношение $A/(RW)$ в доказанных границах Йенсена + кросс-проверка квадратур/сетки, контроль $W$ против $w=W/2$, regression-защита от ошибки удвоения Grok | `GRVL-DIM-01` .. `GRVL-DIM-03` |
| `src/grvl/scaleInvariance.ts` | Группа 3: закон масштабирования $A(\lambda R, \lambda W)=\lambda^2 A(R,W)$, инвариантность нормированной площади при постоянном $W/R$, согласование масштабирования по GL/Simpson/Discrete | `GRVL-SI-01` .. `GRVL-SI-03` |
| `src/grvl/criticalStateValidation.ts` | Группа 4: переходы режимов при $W/R=2$ и $W/R=4$ строго для $n=1,\text{twistOffset}=0$, геометрические свидетели контакта, изоляция экспериментальных параметров, явный `PENDING` для общего 3D-детектора самопересечений | `GRVL-CS-01` .. `GRVL-CS-04` |
| `src/grvl/provenanceValidator.ts` | Группа 5: мета-аудитор `auditGrvlResults()` и проверки полноты происхождения, разделения самосогласованности и независимого подтверждения, а также явный `PENDING` готовности к M2 | `GRVL-PI-01` .. `GRVL-PI-03` |
| `src/grvl/index.ts` | Оркестратор `runGrvlValidationSuite(params, options)` и сводная агрегация | Все 17 проверок |
| `src/grvl/grvl.test.ts` | Автоматический набор unit- и негативных/адверсарных тестов (`node:test`) | `GRVL-01` .. `GRVL-11` |

---

## 3. Контракт записи результата (`GrvlCheckResult`)

Каждая проверка обязана сохранять 10 базовых полей происхождения и верификации:

1. `checkId` — уникальный идентификатор (`GRVL-<GROUP>-<NN>`).
2. `inputParams` — зафиксированный снимок входных параметров проверки.
3. `computationMethod` — точное описание вычислительного метода.
4. `expected` — ожидаемое значение, аналитический интервал или структурное условие.
5. `actual` — фактически полученный результат.
6. `residual` — численный остаток (`number | null`).
7. `tolerance` — заданный допуск (`number | null`).
8. `status` — `'PASS' | 'FAIL' | 'PENDING'`.
9. `methodOrigin` — структурированное происхождение: `sourceModules`, `sourceSymbols`, `representationOrigins`, `referenceModules`, `referenceSymbols`, `sharedDependencies`, `isSelfConsistentOnly`.
10. `independenceLevel` — степень независимости подтверждения (`NONE_SELF_CONSISTENCY`, `PARTIAL_SHARED_ROOT`, `INDEPENDENT_EXTERNAL`, `NOT_APPLICABLE_PENDING`) + булев инвариант `isIndependentConfirmation`.

Дополнительно фиксируются `epistemicStatus` (`PROVEN`, `VERIFIED`, `VERIFIED-NUM`, `ENGINEERING-CHECK`, `PARTIAL`, `PENDING`), `evidenceCategory` (`MATHEMATICALLY_PROVEN`, `NUMERICALLY_VERIFIED`, `ENGINEERING_REGRESSION`, `PENDING_VERIFICATION`), `domainOfValidity` и `notes`.

---

## 4. Правила эпистемической дисциплины (`auditGrvlResults`)

Мета-аудитор `src/grvl/provenanceValidator.ts` автоматически перехватывает 6 классов нарушений:

| Код нарушения | Условие срабатывания |
|---|---|
| `MISSING_REQUIRED_FIELD` | Отсутствует или пусто любое из обязательных полей происхождения/описания |
| `SELF_CONSISTENCY_CLAIMED_INDEPENDENT` | Проверка с `NONE_SELF_CONSISTENCY` или `isSelfConsistentOnly = true` заявляет `isIndependentConfirmation = true` |
| `SELF_CONSISTENCY_CLAIMED_VERIFIED` | Самосогласованная проверка пытается присвоить статус `epistemicStatus = 'VERIFIED'` |
| `FAKE_EXTERNAL_INDEPENDENCE` | Заявлен `INDEPENDENT_EXTERNAL` при пересекающихся `sourceModules`/`referenceModules`, отсутствии эталона или наличии общих зависимостей кода/координат (кроме скалярных `MobiusParams`) |
| `PENDING_MISLABELED` | Проверка `PENDING` помечена как `PASS`/`FAIL`, либо несогласованы `epistemicStatus`/`evidenceCategory` |
| `RESIDUAL_EXCEEDS_TOLERANCE_ON_PASS` | Проверка со статусом `PASS` имеет `residual > tolerance` или не-конечный `residual` |

---

## 5. Ключевые математические контракты GRVL v0.1

1. **Строгая отрицательность гауссовой кривизны (`GRVL-AI-01`, `GRVL-AI-03`):**  
   Для линейчатой поверхности R2.1 $r_{vv} \equiv 0 \implies g \equiv 0$, а смешанное произведение $\langle r_{uv}, r_u \times r_v \rangle = \pm w^2 k R \, s_x s_y s_z \neq 0$ при $R>0, W>0, n\ge 1, s_x,s_y,s_z>0$, откуда на всей регулярной области:
   $$K(u,v) = -\frac{(w^2 k R \, s_x s_y s_z)^2}{(EG - F^2)^2} < 0.$$
2. **Двусторонняя безразмерная оценка площади (`GRVL-DIM-01`, `GRVL-DIM-03`):**  
   Для изотропного масштабирования при любых $R>0, W>0$ и нечётном $n=2k$:
   $$2\pi < \frac{A}{R_{\text{eff}}\cdot W_{\text{eff}}} \le 2\pi \sqrt{1 + \frac{1/2 + k^2}{12}\left(\frac{W}{R}\right)^2}.$$
   Ошибочная нормировка на полуширину $w = W/2$ даёт удвоенное значение $\approx 4\pi$, которое гарантированно выходит за верхнюю границу Йенсена и перехватывается `GRVL-DIM-03`.
3. **Границы применимости классификатора состояний (`GRVL-CS-01..04`):**  
   Пятиуровневый классификатор `classifyGeometryState` (`VALID`, `AXIS_TOUCH`, `AXIS_CROSSED_EMBEDDED`, `SELF_CONTACT`, `SELF_INTERSECTING`) валидирован **строго** для канонического случая $n=1, \text{twistOffset}=0$ и **не является** общим 3D-детектором самопересечений. Для $n \neq 1$ или $\text{twistOffset} \neq 0$ обязателен возврат `UNCLASSIFIED_EXPERIMENTAL`, а нереализованный общий геометрический детектор самопересечений фиксируется как `PENDING` (`GRVL-CS-04`).

---

## 6. Программный интерфейс (Headless API)

```ts
import { runGrvlValidationSuite, auditGrvlResults } from './src/grvl';
import { MOBIUS_PRESETS } from './src/math/presets';

const report = runGrvlValidationSuite(MOBIUS_PRESETS[0].params);
// report.summary -> { total: 17, passed: 15, failed: 0, pending: 2, ... }
// report.provenanceAudit.violationCount -> 0
```
