# Отчёт по этапу MMG M1.0.1 — Documentation & Validation Refinement

**Дата:** 17 декабря 2026  
**Этап:** `MMG M1.0.1` (поверх `M0 Research Baseline`, `M1 Phase 1 GRVL v0.1` и эксперимента `E-01`)  
**Версия приложения (`package.json`):** `2.4.0-r2.1`  
**Замороженное математическое ядро:** `R2.1` — **не изменялось** (`28/28` SHA-256 совпали, агрегированный SHA-256 `a9a454f5033598a46f0b45c56478baefd1bfbeb75ecfb3d7997f0c7053c97087`)

---

## 1. Обнаруженные несоответствия и выполненные исправления

| Задача | Обнаруженное несоответствие | Выполненное исправление | Затронутые файлы |
|---|---|---|---|
| **Задача A (Чётность $n$ по E-01)** | В `docs/architecture/GRVL_V0_1_SPEC.md:77` использовалась противоречивая запись «нечётном $n = 2k$» (коллизия с локальной полуцелой переменной кода `k = n / 2`). | Арифметическая чётность ($2k$ чётно, $2k+1$ нечётно при $k \in \mathbb{Z}$) отделена от геометрического смысла ($n$ — число полуоборотов, угловая частота $k_{\text{rate}} = n / 2 = m + \frac{1}{2}$ для нечётных $n = 2m+1$). | `docs/architecture/GRVL_V0_1_SPEC.md` |
| **Задача B (Терминология для чётных $n$)** | Чётные $n$ в ранних формулировках назывались «цилиндром» без разделения топологии, геометрии ($K < 0$) и вложения. | Закреплён канонический термин **«ориентируемая полоса с топологией аннулюса»** ($S^1\times[-1,1], b=2, \omega=0, \chi=0$), отдельно от скрученной линейчатой геометрии ($K < 0$, не плоский цилиндр $K\equiv 0$) и неверифицированных самопересечений (`PENDING`). Исходные результаты E-01 не переписывались — добавлено датированное дополнение M1.0.1. | `docs/architecture/GRVL_V0_1_SPEC.md`, `docs/research/E01_PARITY_EXPERIMENT_REPORT.md` (дополнение), `docs/research/EXPERIMENT_REGISTRY.md` |
| **Задача C1 (Полнота Provenance Auditor)** | `auditGrvlResults()` проверял не все обязательные поля контракта и не перехватывал часть негативных сценариев (пустой `inputParams`, невалидные enum, `VERIFIED` на `PENDING`, `PARTIAL` как независимость, скрытые провалы в `pairwiseResiduals`). | Аудитор расширен до полной проверки всех обязательных полей и 10 классов нарушений (`MISSING_REQUIRED_FIELD`, `INVALID_FIELD_VALUE`, `SELF_CONSISTENCY_CLAIMED_INDEPENDENT`, `SELF_CONSISTENCY_CLAIMED_VERIFIED`, `PARTIAL_CLAIMED_INDEPENDENT`, `FAKE_EXTERNAL_INDEPENDENCE`, `VERIFIED_ON_PENDING`, `PENDING_MISLABELED`, `RESIDUAL_EXCEEDS_TOLERANCE_ON_PASS`, `PAIRWISE_RESIDUAL_VIOLATION`). Добавлен негативный тест `GRVL-13` (10 сценариев). | `src/grvl/types.ts`, `src/grvl/provenanceValidator.ts`, `src/grvl/grvl.test.ts` |
| **Задача C2 (Честный статус аудита и таксономия)** | Требовалось явно зафиксировать, что аудит происхождения декларативен и не является AST/call-graph доказательством. | В `GrvlProvenanceAuditSummary` добавлены `auditCapability: 'STRUCTURAL_INDEPENDENCE_AUDIT'` и `auditLimitations`; добавлена и экспортирована функция `mapIndependenceLevelToEpistemicTaxonomy()` с явным отображением в `SELF_CONSISTENCY`, `PARTIAL_CROSS_CHECK`, `STRUCTURAL_INDEPENDENCE_AUDIT`, `INDEPENDENT_EXTERNAL`. Покрыто тестом `GRVL-14`. | `src/grvl/types.ts`, `src/grvl/provenanceValidator.ts`, `src/grvl/index.ts`, `src/grvl/grvl.test.ts`, `docs/architecture/GRVL_V0_1_SPEC.md` |
| **Задача C3 (Раздельные попарные остатки)** | В `GRVL-DIM-01` и `GRVL-SI-03` требовалось хранить раздельные остатки по каждой паре оценщиков, не схлопывая их в одно агрегированное число. | В `GRVL-DIM-01` и `GRVL-SI-03` добавлен массив `pairwiseResiduals` с 3 раздельными парами (`GL_VS_SIMPSON`, `GL_VS_DISCRETE`, `SIMPSON_VS_DISCRETE`), индивидуальными `tolerance`, `passed` и паспортами `leftEstimator`/`rightEstimator`. Покрыто тестом `GRVL-12` и зафиксировано в таблицах отчёта. | `src/grvl/types.ts`, `src/grvl/dimensionlessValidation.ts`, `src/grvl/scaleInvariance.ts`, `src/grvl/grvl.test.ts`, `docs/research/GRVL_VALIDATION_REPORT.md` |
| **Задача D (Регистрация E-01)** | Отсутствовал централизованный реестр исследовательских экспериментов проекта. | Создан `docs/research/EXPERIMENT_REGISTRY.md` с регистрацией **E-01 — Parity and Geometric Closure of Parameter `n`** по всем 11 обязательным разделам со строгим разделением математического доказательства, конечной численной проверки и regression-тестов. | `docs/research/EXPERIMENT_REGISTRY.md` |

---

## 2. Новые автоматические проверки M1.0.1

В `src/grvl/grvl.test.ts` добавлены 3 новых набора тестов (`GRVL-12`, `GRVL-13`, `GRVL-14`; всего в `grvl.test.ts` стало **14** тестов):

1. **`GRVL-12`** — проверяет наличие и непротиворечивость 3 раздельных попарных остатков (`GL_VS_SIMPSON`, `GL_VS_DISCRETE`, `SIMPSON_VS_DISCRETE`) с индивидуальными допусками и происхождением оценщиков в `GRVL-DIM-01` и `GRVL-SI-03`.
2. **`GRVL-13`** — негативное тестирование `auditGrvlResults()` по 10 адверсарным кейсам: пустой `checkId`, пустой `inputParams`, отсутствующий `methodOrigin`, невалидный `status`, `epistemicStatus: 'VERIFIED'` на `PENDING`, попытка выдать `PARTIAL_SHARED_ROOT` за `isIndependentConfirmation: true` / `VERIFIED`, отрицательный `tolerance`, `PASS` при `residual > tolerance`, несовпадение `passed` в `pairwiseResiduals`, скрытый провальный попарный остаток на проверке со статусом `PASS`.
3. **`GRVL-14`** — проверяет декларацию `auditCapability: 'STRUCTURAL_INDEPENDENCE_AUDIT'`, наличие явных `auditLimitations` (отсутствие AST/call-graph анализа) и корректность `mapIndependenceLevelToEpistemicTaxonomy()`.

---

## 3. Полная верификация после финальных правок (Задачи E и F)

### 3.1. Контроль неизменности замороженного ядра R2.1 (Задача E)
- **Команда 1 (агрегированный хеш):** `sha256sum src/math/* src/developable/* src/cutting/* | sha256sum`  
  **Результат:** `a9a454f5033598a46f0b45c56478baefd1bfbeb75ecfb3d7997f0c7053c97087` (точное совпадение).
- **Команда 2 (пофайловая сверка с `docs/research/BASELINE_MANIFEST.json` + тест `GRVL-11`):**  
  **Результат:** `28/28` файлов совпали, `0` расхождений. Файлы `src/math/*`, `src/developable/*`, `src/cutting/*` не изменялись.

### 3.2. Фактические команды и результаты прогона (Задача F)

| Проверка | Выполненная команда | PASS | FAIL | PENDING |
|---|---|---:|---:|---:|
| TypeScript (`tsc --noEmit`) | `npm run lint` | **PASS** (0 ошибок) | **0** | **0** |
| Production build (`vite build`) | `npm run build` | **PASS** | **0** | **0** |
| Полный набор `node:test` | `npx --yes tsx --test src/math/*.test.ts src/developable/*.test.ts src/mmgv/*.test.ts src/utils/*.test.ts src/locales/*.test.ts src/grvl/*.test.ts src/grvl/experiments/*.test.ts` | **98** (`19 math + 10 developable + 38 mmgv + 9 utils + 4 locales + 14 grvl + 4 E-01`) | **0** | **0** |
| Stage C1.1 | `npx --yes tsx src/cutting/testC1.ts` | **4** | **0** | **0** |
| Golden Tests (`GT-01..GT-14`) | `runGoldenTests(MOBIUS_PRESETS[0].params)` | **14** | **0** | **0** |
| GRVL Suite (`DEFAULT_PARAMS` и `NT-05`) | `runGrvlValidationSuite(params)` | **15** | **0** | **2** (`GRVL-CS-04`, `GRVL-PI-03`) |
| Provenance Auditor (`auditGrvlResults`) | Внутри `runGrvlValidationSuite` (`STRUCTURAL_INDEPENDENCE_AUDIT`) | **17/17 проверено** (`0` нарушений) | **0** | **0** |

---

## 4. Оставшиеся ограничения (честная фиксация)

1. **Нет внешней независимости (`INDEPENDENT_EXTERNAL = 0`, `GRVL-PI-03 = PENDING`):** все текущие проверки либо самосогласованы с ядром R2.1 (`NONE_SELF_CONSISTENCY`), либо выполняют частичную кросс-проверку с общим координатным корнем (`PARTIAL_SHARED_ROOT`). Полная независимость перенесена на этап **M2 (Multi-Method Geometry Engine)**.
2. **Нет общего 3D-детектора самопересечений (`GRVL-CS-04 = PENDING`):** классификатор `classifyGeometryState` доказан строго для $n=1, \text{twistOffset}=0$. Пороги самоконтакта/самопересечений для нечётных $n \ge 3$, чётных $n \ge 2$ и $\text{twistOffset} \neq 0$ не верифицированы.
3. **Структурный характер аудитора происхождения:** `auditGrvlResults()` проверяет полноту и логическую непротиворечивость декларативных метаданных (`STRUCTURAL_INDEPENDENCE_AUDIT`), но не выполняет статический AST- или runtime call-graph-анализ импортов.
4. **Исторический программный идентификатор `CYLINDER_TOPOLOGY` / `'cylinder'`:** сохранён без переименования в замороженном ядре `src/math/topology.ts` и трактуется в документации строго как топологический класс аннулюса $S^1 \times [-1, 1]$.

Этап **MMG M1.0.1** полностью завершён. Переход к этапу M2 не начинался.
