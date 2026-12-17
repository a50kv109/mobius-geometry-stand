# Отчёт о валидации GRVL v0.1 (`GRVL_VALIDATION_REPORT`)

**Дата формирования:** 17 декабря 2026  
**Этап:** MMG M1.0.1 — Documentation & Validation Refinement (`GRVL v0.1.1` поверх M1 Phase 1 `GRVL v0.1.0`)  
**Версия приложения (`package.json`):** `2.4.0-r2.1`  
**Версия математического ядра:** `R2.1` (заморожено)  
**Исследовательский baseline:** `MMG 2.4.2 — Research Baseline`

---

## 1. Контроль целостности замороженного ядра R2.1 (`BASELINE_MANIFEST.json`)

- **Фактическое наличие манифеста:** `docs/research/BASELINE_MANIFEST.json` существует и повторно верифицирован в M1.0.1.
- **Состав манифеста:** строго **28 файлов** замороженного математического ядра:
  - `src/math/*` — 15 файлов;
  - `src/developable/*` — 8 файлов;
  - `src/cutting/*` — 5 файлов.
- **Проверка хешей на диске:** `28/28` индивидуальных SHA-256 совпали (`0` расхождений).
- **Агрегированный SHA-256:** `a9a454f5033598a46f0b45c56478baefd1bfbeb75ecfb3d7997f0c7053c97087` (строго для 28 файлов ядра, не для всего репозитория).
- **Алгоритм формирования агрегированного хеша:**  
  `sha256sum src/math/* src/developable/* src/cutting/* | sha256sum` — SHA-256 от канонического списка строк `<sha256>  <path>\n` в порядке перечисления массива `files`.
- **Актуальный состав тестов (M1.0.1):** 80 существующих `node:test` (76 базовых: `19 math + 10 developable + 38 mmgv + 9 utils` + `4 locales`) + **14** тестов GRVL (`src/grvl/grvl.test.ts`, включая `GRVL-12..GRVL-14`) + **4** теста эксперимента E-01 (`src/grvl/experiments/E01ParityExperiment.test.ts`) = **98 тестов `node:test`**, а также **4** сценария Stage C1.1 (`src/cutting/testC1.ts`) и **14** Golden Tests (`GT-01..GT-14`).

---

## 2. Сводка прогона GRVL v0.1.1

Прогон выполнен на канонической конфигурации `DEFAULT_PARAMS` ($R=2.0, W=1.0, n=1, N_u=120, N_v=24, s=(1,1,1), \text{twistOffset}=0$) и эталонной конфигурации `NT-05` ($R=2.0, W=0.8$).

| Показатель (`DEFAULT_PARAMS` / `NT-05`) | Значение |
|---|---|
| Всего проверок GRVL | **17** |
| **PASS** | **15** |
| **FAIL** | **0** |
| **PENDING** | **2** (`GRVL-CS-04`, `GRVL-PI-03`) |
| Режим аудита происхождения (`auditGrvlResults`) | `STRUCTURAL_INDEPENDENCE_AUDIT` (декларативный структурный аудит метаданных, без AST/call-graph) |
| Нарушения протокола происхождения (`auditGrvlResults`, 10 классов) | **0** |
| Самосогласованные проверки (`NONE_SELF_CONSISTENCY` → `SELF_CONSISTENCY`) | **12** (`isIndependentConfirmation = false`) |
| Частичная кросс-проверка с общим корнем (`PARTIAL_SHARED_ROOT` → `PARTIAL_CROSS_CHECK`) | **3** (`GRVL-AI-04`, `GRVL-DIM-01`, `GRVL-SI-03`) |
| Внешние полностью независимые подтверждения (`INDEPENDENT_EXTERNAL`) | **0** (зарезервировано за M2) |

---

## 3. Разделение проверок по типу основания

### 3.1. Математически доказанные свойства (`MATHEMATICALLY_PROVEN` — 7 проверок, 7 PASS)

| ID | Проверка | Остаток | Допуск | Независимость | Фактический результат (`DEFAULT_PARAMS`) |
|---|---|---|---|---|---|
| `GRVL-AI-01` | Строгая отрицательность $K < 0$ в регулярной области R2.1 | `0` | `0` | `NONE_SELF_CONSISTENCY` | $K \in [-1.8700\cdot 10^{-1}, -2.5096\cdot 10^{-2}]$ по 612 точкам, 0 нарушений |
| `GRVL-AI-02` | Регулярность, конечность и отсутствие вырождений ($J, D, E, G, f, K, \|n\|$) | `0` | `1e-11` | `NONE_SELF_CONSISTENCY` | `irregular=0`, `invalidFields=0`, $\min J = 0.7603$, $\max|\|n\|-1|=3.33\cdot 10^{-16}$ |
| `GRVL-AI-03` | Тождества I/II форм ($g=0$, $J^2=EG-F^2$, Виета, $K=-(w^2 k_{\text{rate}} R \det S / D)^2$) | `1.093e-15` | `1e-11` | `NONE_SELF_CONSISTENCY` | $g=0$, Lagrange $7.08\cdot 10^{-16}$, ruled $K$ $1.09\cdot 10^{-15}$ |
| `GRVL-AI-04` | Замкнутые формулы средней линии $K(u,0)=-\frac{1}{4R^2}$, $H(u,0)=-\frac{\sin(u/2)}{2R}$ | `1.665e-16` | `1e-11` | `PARTIAL_SHARED_ROOT` | $K_{\text{expected}} = -0.062500$, макс. нормированная ошибка $1.665\cdot 10^{-16}$ (вне изотропного $n=1,\phi=0$ переходит в `PENDING`) |
| `GRVL-DIM-02` | Контроль полной ширины $W$ против полуширины $w = W/2$ на отрезке $v \in [-1,1]$ | `1.665e-16` | `1e-12` | `NONE_SELF_CONSISTENCY` | Подтверждено $\|r(u,+1)-r(u,-1)\|=W$, $\|r(u,\pm 1)-r(u,0)\|=W/2$, $\|r_v\|=W/2$ |
| `GRVL-CS-01` | Канонические переходы состояний на порогах $W/R=2$ и $W/R=4$ (строго $n=1,\phi=0$) | `0` | `0` | `NONE_SELF_CONSISTENCY` | `9/9` переходов совпали (`VALID`→`AXIS_TOUCH`→`AXIS_CROSSED_EMBEDDED`→`SELF_CONTACT`→`SELF_INTERSECTING`) |
| `GRVL-CS-02` | Геометрические свидетели касания оси ($W=2R$) и самокасания ($W=4R$) | `3.062e-17` | `1e-13` | `NONE_SELF_CONSISTENCY` | Касание оси `0.00e+0`, самокасание $r(0,-1)=r(\pi,0)$ с остатком $3.06\cdot 10^{-17}$, при $W=3R$ разделение $0.125$ |

> **Примечание об эпистемике:** Сами формулы доказаны аналитически для параметризации R2.1, но их численная проверка на `src/math/mobius.ts` остаётся самосогласованностью реализации (`isIndependentConfirmation = false`).

---

### 3.2. Численно проверенные свойства (`NUMERICALLY_VERIFIED` — 4 проверки, 4 PASS)

| ID | Проверка | Основной остаток | Допуск | Независимость | Фактический результат (`DEFAULT_PARAMS` / `NT-05`) |
|---|---|---|---|---|---|
| `GRVL-DIM-01` | Безразмерное отношение $A/(R\cdot W)$ в границах Йенсена + 3 раздельных попарных остатка | `4.941e-10` (GL–Simp) | `1e-5` (GL–Simp) / `5.21e-3` (дискр.) | `PARTIAL_SHARED_ROOT` | См. раздельную таблицу 3.2.1 ниже (`DEFAULT_PARAMS` и `NT-05`) |
| `GRVL-SI-01` | Квадратичный закон масштабирования $A(\lambda R, \lambda W) = \lambda^2 A(R,W)$ для $\lambda \in \{0.25, 0.5, 2, 5, 10\}$ | `7.218e-16` | `1e-12` | `NONE_SELF_CONSISTENCY` | $A_{\text{base}} = 12.599643168$, макс. относительный остаток $7.218\cdot 10^{-16}$ |
| `GRVL-SI-02` | Инвариантность нормированной площади $A(R_k, \rho R_k)/(R_k \cdot \rho R_k)$ при постоянном $W/R=\rho$ | `1.269e-15` | `1e-12` | `NONE_SELF_CONSISTENCY` | Базовая нормированная площадь $6.299821584$, макс. относительный остаток $1.269\cdot 10^{-15}$ |
| `GRVL-SI-03` | Согласование закона $\lambda^2$ по трём оценщикам (GL-32, 2D Simpson, Discrete Mesh $\sum A_T$) + 3 раздельных попарных остатка | `3.109e-15` (max err) | `1e-11` | `PARTIAL_SHARED_ROOT` | См. раздельную таблицу 3.2.2 ниже (`DEFAULT_PARAMS` и `NT-05`) |

#### 3.2.1. Раздельные попарные остатки `GRVL-DIM-01` (`pairwiseResiduals`, M1.0.1)

| Конфигурация | Пара оценщиков (`comparisonId`) | `leftValue` | `rightValue` | Численный остаток (`residual`) | Индивидуальный допуск (`tolerance`) | Статус (`passed`) | Происхождение оценщиков (`representationOrigin`) |
|---|---|---:|---:|---:|---:|---|---|
| `DEFAULT_PARAMS` ($R=2, W=1$) | `GL_VS_SIMPSON` | `6.299821584` | `6.299821587` | `4.941e-10` | `1.000e-5` | `true` | `ANALYTICAL` vs `ANALYTICAL` |
| `DEFAULT_PARAMS` ($R=2, W=1$) | `GL_VS_DISCRETE` | `6.299821584` | `6.298082785` | `2.760e-4` | `5.208e-3` | `true` | `ANALYTICAL` vs `DISCRETE_MESH` |
| `DEFAULT_PARAMS` ($R=2, W=1$) | `SIMPSON_VS_DISCRETE` | `6.299821587` | `6.298082785` | `2.760e-4` | `5.208e-3` | `true` | `ANALYTICAL` vs `DISCRETE_MESH` |
| `NT-05` ($R=2, W=0.8$) | `GL_VS_SIMPSON` | `6.293768644` | `6.293768646` | `1.936e-10` | `1.000e-5` | `true` | `ANALYTICAL` vs `ANALYTICAL` |
| `NT-05` ($R=2, W=0.8$) | `GL_VS_DISCRETE` | `6.293768644` | `6.292009231` | `2.795e-4` | `5.208e-3` | `true` | `ANALYTICAL` vs `DISCRETE_MESH` |
| `NT-05` ($R=2, W=0.8$) | `SIMPSON_VS_DISCRETE` | `6.293768646` | `6.292009231` | `2.795e-4` | `5.208e-3` | `true` | `ANALYTICAL` vs `DISCRETE_MESH` |

#### 3.2.2. Раздельные попарные остатки `GRVL-SI-03` (`pairwiseResiduals`, M1.0.1)

| Конфигурация | Пара оценщиков (`comparisonId`) | `leftValue` ($A(\lambda R,\lambda W)/(\lambda^2 A)$) | `rightValue` | Численный остаток (`residual`) | Индивидуальный допуск (`tolerance`) | Статус (`passed`) | Происхождение оценщиков (`representationOrigin`) |
|---|---|---:|---:|---:|---:|---|---|
| `DEFAULT_PARAMS` ($R=2, W=1$) | `GL_VS_SIMPSON` | `0.9999999999999997` | `0.9999999999999969` | `2.776e-15` | `1.000e-11` | `true` | `ANALYTICAL` vs `ANALYTICAL` |
| `DEFAULT_PARAMS` ($R=2, W=1$) | `GL_VS_DISCRETE` | `0.9999999999999997` | `0.9999999999999969` | `2.776e-15` | `1.000e-11` | `true` | `ANALYTICAL` vs `DISCRETE_MESH` |
| `DEFAULT_PARAMS` ($R=2, W=1$) | `SIMPSON_VS_DISCRETE` | `0.9999999999999969` | `0.9999999999999969` | `0.000e+0` | `1.000e-11` | `true` | `ANALYTICAL` vs `DISCRETE_MESH` |
| `NT-05` ($R=2, W=0.8$) | `GL_VS_SIMPSON` | `0.9999999999999993` | `0.9999999999999951` | `4.219e-15` | `1.000e-11` | `true` | `ANALYTICAL` vs `ANALYTICAL` |
| `NT-05` ($R=2, W=0.8$) | `GL_VS_DISCRETE` | `0.9999999999999993` | `0.9999999999999964` | `2.887e-15` | `1.000e-11` | `true` | `ANALYTICAL` vs `DISCRETE_MESH` |
| `NT-05` ($R=2, W=0.8$) | `SIMPSON_VS_DISCRETE` | `0.9999999999999951` | `0.9999999999999964` | `1.332e-15` | `1.000e-11` | `true` | `ANALYTICAL` vs `DISCRETE_MESH` |

---

### 3.3. Инженерные regression-проверки (`ENGINEERING_REGRESSION` — 4 проверки, 4 PASS)

| ID | Проверка | Остаток | Допуск | Независимость | Фактический результат |
|---|---|---|---|---|---|
| `GRVL-DIM-03` | Regression-защита от ошибки удвоения Grok ($W$ против полуширины $w=W/2$) | `6.545e-8` | `1e-5` | `NONE_SELF_CONSISTENCY` | Тонкая лента ($W/R=10^{-3}$): $A/(RW)=6.283185373 \approx 2\pi$; NT-05: $A/(RW)=6.293768644$, ошибочное $A/(Rw)=12.587537$ отклонено границей Йенсена |
| `GRVL-CS-03` | Изоляция экспериментальных параметров ($n\in\{3,5\}$, $\text{twistOffset}\neq 0$) и невалидных доменов | `0` | `0` | `NONE_SELF_CONSISTENCY` | `10/10` защитных сценариев: экспериментальные режимы возвращают `UNCLASSIFIED_EXPERIMENTAL`, невалидные (включая чётное $n=2$) — `NOT_EVALUATED` |
| `GRVL-PI-01` | Полный структурный аудит обязательных полей, `pairwiseResiduals` и согласованности `residual <= tolerance` | `0` | `0` | `NONE_SELF_CONSISTENCY` | `14/14` первичных проверок прошли аудит (`STRUCTURAL_INDEPENDENCE_AUDIT`, 0 нарушений из 10 классов) |
| `GRVL-PI-02` | Защита от псевдо-независимости (запрет приравнивания самосогласованности и `PARTIAL_SHARED_ROOT` к независимому подтверждению) | `0` | `0` | `NONE_SELF_CONSISTENCY` | 0 нарушений: `selfConsistent=10`, `partialCrossCheck=3`, `externalIndependent=0`, `pending=1` |

---

### 3.4. Проверки, остающиеся `PENDING` (`PENDING_VERIFICATION` — 2 проверки, 2 PENDING)

| ID | Проверка | Статус | Причина сохранения статуса `PENDING` |
|---|---|---|---|
| `GRVL-CS-04` | Пороги самоконтакта для $n \neq 1$, $\text{twistOffset} \neq 0$ и общий 3D-детектор самопересечений | `PENDING` | В R2.1 отсутствуют аналитические пороги для $n>1$ / $\text{twistOffset}\neq 0$, а также не реализован общий геометрический тест расстояний между несмежными элементами сетки. Параметрический классификатор `classifyGeometryState` **не является** общим детектором самопересечений. |
| `GRVL-PI-03` | Полностью независимое внешнее подтверждение (`INDEPENDENT_EXTERNAL`) | `PENDING` | GRVL v0.1 опирается на замороженное ядро R2.1 и дискретную сетку с общим корнем координат (`PARTIAL_SHARED_ROOT`). Настоящая внешняя независимость отложена до этапа **M2 (Multi-Method Geometry Engine)**; фиктивные независимые методы не создавались. |

*(Динамическое правило: `GRVL-AI-04`, `GRVL-DIM-01` и `GRVL-DIM-02` также автоматически переходят в `PENDING` при вызове на анизотропных или экспериментальных конфигурациях за пределами их доказанной области применимости.)*

---

## 4. Фактические результаты полного тестового прогона (M1.0.1)

| Проверка | Команда | Пройдено | Провалено | PENDING |
|---|---|---:|---:|---:|
| TypeScript check | `npm run lint` (`tsc --noEmit`) | PASS (0 ошибок) | 0 | 0 |
| Полный набор `node:test` (`math`, `developable`, `mmgv`, `utils`, `locales`, `grvl`, `experiments`) | `npx --yes tsx --test src/math/*.test.ts src/developable/*.test.ts src/mmgv/*.test.ts src/utils/*.test.ts src/locales/*.test.ts src/grvl/*.test.ts src/grvl/experiments/*.test.ts` | **98** (80 базовых + 14 GRVL + 4 E-01) | **0** | 0 |
| Stage C1.1 verification | `npx --yes tsx src/cutting/testC1.ts` | **4** | **0** | 0 |
| Golden Tests (`GT-01..GT-14`) | `runGoldenTests(MOBIUS_PRESETS[0].params)` | **14** | **0** | 0 |
| Сводный прогон проверок GRVL (`DEFAULT_PARAMS` и `NT-05`) | `runGrvlValidationSuite(params)` | **15** | **0** | **2** |
| Production build | `npm run build` (`vite build`) | PASS | 0 | 0 |
| Контроль целостности ядра R2.1 | `BASELINE_MANIFEST.json` (`GRVL-11` + `sha256sum`) | **28/28 файлов** | **0** | 0 |

---

## 5. Заключение по M1.0.1

В рамках этапа M1.0.1 устранены документационные и методологические замечания к M1 Phase 1 при строгом сохранении неизменности ядра R2.1 (`28/28` файлов). Многометодные проверки (`GRVL-DIM-01`, `GRVL-SI-03`) сохраняют раздельные попарные остатки с индивидуальными допусками и происхождением каждого оценщика, Provenance Auditor проверяет полный набор обязательных полей (10 классов нарушений) и явно декларирует границы режима `STRUCTURAL_INDEPENDENCE_AUDIT`, а эксперимент E-01 закреплён в `docs/research/EXPERIMENT_REGISTRY.md`. Переход к этапу M2 остановлен до отдельного решения.
