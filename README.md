# Möbius Geometry Stand (`mobius-geometry-stand`)

**Интерактивная вычислительная лаборатория и исследовательский стенд для дифференциальной геометрии, топологии и верификации результатов на примере ленты Мёбиуса.**

- **Версия приложения (`package.json`):** `2.4.0-r2.1`
- **Замороженное математическое ядро:** `R2.1` (28 файлов, агрегированный SHA-256 `a9a454f5033598a46f0b45c56478baefd1bfbeb75ecfb3d7997f0c7053c97087`)
- **Исследовательская контрольная точка:** `MMG 2.4.2 — Research Baseline` + `M1 Phase 1 (GRVL v0.1)` + `E-01` + `M1.0.1` + `Documentation & Research Onboarding v1.0`
- **Для ИИ-агентов и новых исследователей:** см. [Руководство для ИИ-агентов (`docs/AI_AGENT_GUIDE.md`)](docs/AI_AGENT_GUIDE.md) и [Порядок участия (`CONTRIBUTING.md`)](CONTRIBUTING.md).

---

## 1. Назначение проекта

**Möbius Geometry Stand (MMG)** — это интерактивная вычислительная и исследовательская лаборатория, предназначенная для:

- исследования дифференциальной геометрии (первой и второй квадратичных форм, гауссовой кривизны $K$, средней кривизны $H$ / $|H|$, главных кривизн $(k_1, k_2)$);
- синхронной 3D-визуализации поверхностей и 2D-атласа параметров;
- изучения топологии фактор-поверхностей (неориентируемость, число компонент края, эйлерова характеристика $\chi$, $\beta_1$, голономия репера и перенос Леви-Чивиты);
- численного вычисления интегральных геометрических величин (квадратуры Гаусса–Лежандра и 2D-метод Симпсона);
- дискретно-геометрической кросс-проверки на триангулированной сетке;
- исследования материальных деформаций, изометрического изгибания и разрезания шва с контролем материальной идентичности;
- проверки математических гипотез и верификации результатов вычислений (слой GRVL);
- проведения воспроизводимых вычислительных экспериментов с участием человека и ИИ.

> **Честные границы проекта:** MMG **не является** универсальной системой компьютерной алгебры (CAS) или автоматическим доказателем теорем. Все аналитические доказательства и области применимости задаются явно, а численные проверки, самосогласованность реализации и независимое подтверждение строго разделяются.

---

## 2. Ключевая концепция

В основе архитектуры стенда лежит принцип:

**`ONE GEOMETRY — ONE CANONICAL GEOMETRY STATE — MANY REPRESENTATIONS`**

Все визуализации, инспекторы, графики, паспорта и проверки строятся от единого неизменяемого канонического состояния `MobiusCanonicalState` (`src/math/canonicalState.ts`), связываемого через шину представлений `GeometryRepresentationBus` (`src/mmgv/representationBus.ts`) в четырёх представлениях:

| Представление | Основные модули | Реальные возможности | Ограничения |
|---|---|---|---|
| **Аналитическое** | `src/math/mobius.ts`, `quadrature.ts`, `holonomy.ts`, `inverseMap.ts` | Точные частные производные ($r_u, r_v, r_{uu}, r_{uv}, r_{vv}$), формы I/II, кривизны, квадратуры GL/Simpson, голономия $2\pi/4\pi$, локальная обратная проекция | Классификатор состояний валидирован строго для $n=1, \text{twistOffset}=0$; `inverseMap` локальный (не исчерпывающий детектор самопересечений) |
| **Материальное** | `src/cutting/materialIdentity.ts`, `chartAdapter.ts`, `seamGlue.ts`, `src/mmgv/materialSpatialMetrics.ts`, `seamAudit.ts` | Идентичность узлов/граней (`MaterialNodeID`, `MaterialFaceID`, `MaterialAddress`), разделение материальной деформации и пространственного движения, аудит шва и намеренного разреза (`intentional_cut`) | Разрез шва (`intentional_cut`) диагностирует остаточную деформацию переходной зоны (48 граничных треугольников); не является общим конечно-элементным солвером |
| **Пространственное ($\mathbb{R}^3$)** | `src/components/View3D.tsx`, `ParameterSpace2D.tsx`, `ElementInspectorPanel.tsx`, `src/mmgv/visualGeometry.ts` | Интерактивная WebGL-сцена Three.js, выбор треугольников с паспортом элемента, 2D-атлас $[0,2\pi]\times[-1,1]$, тестовые пространственные режимы (`normal_bend`, `radial_pull`, `shear_twist`, `intentional_cut`) | Визуальное совпадение не является доказательством геометрического равенства; режим `normal_bend` — приближённый изгиб (`APPROXIMATE_NORMAL_BEND`), а точный изометрический шарнирный изгиб выделен отдельно |
| **Дискретная сетка** | `src/math/mesh.ts`, `topology.ts`, `discreteGeometry.ts`, `crossVerification.ts` | Фактор-сетка `GlueMap` ($c, \chi, \beta_1, b, \omega$), смешанные площади Вороного, дискретная гауссова кривизна по дефекту угла, котангенсная $|H_{\text{disc}}|$, дискретная Гаусса–Бонне, Mismatch $M_{\text{dist}}$ | Разделяет координатный корень с R2.1 (`PARTIAL_SHARED_ROOT`, не внешняя независимость); точность зависит от разрешения сетки $(N_u, N_v)$ |

---

## 3. Архитектура и фактическая структура проекта

```text
mobius-geometry-stand/
├── src/
│   ├── math/                     # [FROZEN R2.1 — 15 файлов] Каноническая модель, производные,
│   │                             #   квадратуры, топология, голономия, дискретная геометрия,
│   │                             #   обратное отображение, 14 Golden Tests, 4 тестовых файла
│   ├── developable/              # [FROZEN R2.1 — 8 файлов] Развёртываемые полосы (пресеты D1–D6),
│   │                             #   интегратор репера Френе/Дарбу, верификация развёртываемости
│   ├── cutting/                  # [FROZEN R2.1 — 5 файлов] Материальная идентичность, симплициальные
│   │                             #   карты, склейка шва и сценарии верификации Stage C1.1 (testC1.ts)
│   ├── grvl/                     # [M1 / M1.0.1 — 10 файлов] Geometry Result Validation Layer:
│   │   ├── experiments/          #   E01ParityExperiment.ts + E01ParityExperiment.test.ts
│   │   └── *.ts                  #   5 групп проверок, Provenance Auditor, grvl.test.ts (14 тестов)
│   ├── mmgv/                     # [MMG 2.4.2 — 12 файлов] Шина представлений, материально-пространственные
│   │                             #   метрики, реестр происхождения, аудит шва, визуальный бандл (38 тестов)
│   ├── components/               # [UI — 9 компонентов] Navbar, ParameterRail, View3D, ParameterSpace2D,
│   │                             #   AnalysisConsole, ElementInspectorPanel, VerificationPanel,
│   │                             #   PassportModal, DocumentationModal
│   ├── locales/                  # [i18n — 7 файлов] Словари RU / EN / UK, I18nProvider, i18n.test.ts
│   ├── utils/                    # [Утилиты — 4 файла] geometryCompare, workspaceLayout + unit-тесты
│   ├── App.tsx, main.tsx, types.ts, index.css
├── scripts/                      # Headless CLI-скрипты воспроизводимости
│   ├── runGoldenTests.ts         #   Запуск 14 Golden Tests (npm run test:golden)
│   └── verifyBaselineManifest.ts #   Проверка SHA-256 всех 28 файлов R2.1 (npm run verify:baseline)
├── .github/workflows/ci.yml      # Минимальный CI (baseline, lint, test, grvl, e01, golden, build)
├── docs/
│   ├── AI_AGENT_GUIDE.md         # Руководство по работе с лабораторией для ИИ-агентов
│   ├── ROADMAP_RESEARCH.md       # Исследовательская дорожная карта M0–M5
│   ├── architecture/             # Архитектура, контракты, GRVL_V0_1_SPEC.md, концепции M2/AI
│   ├── mathematics/              # Математическая спецификация R2.1
│   ├── research/                 # BASELINE_MANIFEST.json, отчёты GRVL, E-01, Grok, M1.0.1, реестр
│   ├── verification/             # Навигация по верификации, SHA-256, Golden Tests, cleanup report
│   └── ui-design/                # Компоновка интерфейса и локализация
├── prototypes/                   # Будущие модули (только PLANNED-заглушки, не реализованы)
│   ├── local-deformation/
│   ├── geometric-scanner/
│   └── extended-analytical-tools/
├── CONTRIBUTING.md               # Правила внесения изменений, экспериментов и provenance
├── CHANGELOG.md                  # История этапов проекта (включая M0, M1, E-01, M1.0.1)
├── ROADMAP.md                    # Завершённые, требующие проверки, запланированные и PENDING этапы
└── MOBIUS_*.md                   # Исторические отчёты аудита фаз R1 / R1.2 / R2.1 / UI (сохранены)
```

---

## 4. Возможности лаборатории: `IMPLEMENTED` / `VERIFIED` / `PLANNED`

### `IMPLEMENTED` (реализовано в кодовой базе)
- Аналитическое ядро R2.1 (`src/math/`): параметризация $r(u,v)$, аналитические производные 1–2 порядка, формы I/II, $K$, $H$, $|H|$, $(k_1, k_2)$, $J$, $\kappa(I)$, квадратуры GL (16/32/64) и 2D Simpson, фактор-топология `GlueMap`, голономия $2\pi/4\pi$, дискретная геометрия, обратная проекция, паспорта с Web Crypto SHA-256.
- Модули развёртываемых полос (`src/developable/`) и материальной идентичности / разрезания (`src/cutting/`).
- Слой визуальной и материально-пространственной геометрии MMGV (`src/mmgv/`): `GeometryRepresentationBus`, разделение материальных и пространственных деформаций, аудит шва `MobiusSeam`, инспектор элемента.
- Слой валидации результатов GRVL v0.1.1 (`src/grvl/`): 5 групп проверок (17 проверок), раздельные попарные остатки, Provenance Auditor (`STRUCTURAL_INDEPENDENCE_AUDIT`), эксперимент E-01.
- Интерактивное рабочее пространство (`src/components/`) с 3D-сценой, 2D-атласом, режимом Focus 3D, паспортом треугольника, 8 вкладками аналитической консоли и локализацией `RU | EN | UK`.
- Headless-скрипты воспроизводимости (`scripts/`, `package.json`) и CI-конфигурация (`.github/workflows/ci.yml`).

### `VERIFIED` (подтверждено реальными тестами и экспериментами)
- **98/98 unit-тестов (`node:test`)** (`npm run test`): `19 math` + `10 developable` + `38 mmgv` + `9 utils` + `4 locales` + `14 grvl` + `4 E-01`.
- **4/4 сценария Stage C1.1** (`src/cutting/testC1.ts`, входят в `npm run test`).
- **14/14 Golden Tests (`GT-01..GT-14`)** (`npm run test:golden`).
- **15 PASS / 0 FAIL / 2 PENDING** в сводном прогоне `runGrvlValidationSuite` (0 нарушений Provenance Auditor; см. [`docs/research/GRVL_VALIDATION_REPORT.md`](docs/research/GRVL_VALIDATION_REPORT.md)).
- **28/28 файлов ядра R2.1** верифицированы по SHA-256 (`npm run verify:baseline`, агрегированный хеш `a9a454f5033598a46f0b45c56478baefd1bfbeb75ecfb3d7997f0c7053c97087`).
- **Эксперимент E-01** (`npm run test:e01`, `npm run run:e01`): подтверждена природа противоречия «нечётное $n=2k$» и замыкание для $n \in \{1..6, 1.5\}$.
- **TypeScript (`npm run lint`) и Production Build (`npm run build`)**: 0 ошибок.

### `PLANNED` (запланировано, НЕ реализовано)
- **M2 — Multi-Method Geometry Engine** (`docs/architecture/MULTI_METHOD_GEOMETRY_ENGINE.md`): полностью независимые внешние вычислительные методы (`INDEPENDENT_EXTERNAL` в GRVL сейчас `0`, статус `GRVL-PI-03 = PENDING`).
- **Общий 3D-детектор самопересечений и пороги для $n \neq 1, \text{twistOffset} \neq 0$** (`GRVL-CS-04 = PENDING`).
- **M3 — Agent Research Interface** и **M4 — Reproducible Geometry Experiments** (стандартизированный внешний JSON-протокол и автоматизированный цикл экспериментов).
- **M5 — New Geometry Objects** (подключение сферы, тора, цилиндра и других поверхностей).
- **Модули в `prototypes/`**: `local-deformation`, `geometric-scanner`, `extended-analytical-tools` (только документационные заглушки).

---

## 5. Исследовательские достижения и карта документации

| Направление | Суть зафиксированного результата | Первичный документ |
|---|---|---|
| **Каноническая модель R2.1** | Точная параметризация, производные, формы I/II, классификация 5 режимов для $n=1, \text{twistOffset}=0$ | [`docs/mathematics/README.md`](docs/mathematics/README.md) |
| **Топологический анализ и голономия** | `GlueMap` ($c, \chi, \beta_1, b, \omega$), смена нормали на $2\pi$ ($\det=-1$) и восстановление на $4\pi$ ($720^\circ$, $\det=+1$) | [`docs/mathematics/README.md`](docs/mathematics/README.md), [`docs/verification/README.md`](docs/verification/README.md) |
| **Кривизны, квадратуры и дискретная геометрия** | Строго $K < 0$ в регулярной области, GL-32 vs Simpson vs Discrete Mesh $\sum A_T$, Гаусса–Бонне, $M_{\text{dist}}$ | [`docs/research/GRVL_VALIDATION_REPORT.md`](docs/research/GRVL_VALIDATION_REPORT.md) |
| **Заморозка baseline (SHA-256)** | Фиксация 28 файлов `src/math/*`, `src/developable/*`, `src/cutting/*` с индивидуальными и агрегированным SHA-256 | [`docs/research/MMG_RESEARCH_BASELINE.md`](docs/research/MMG_RESEARCH_BASELINE.md), [`docs/research/BASELINE_MANIFEST.json`](docs/research/BASELINE_MANIFEST.json) |
| **Слой валидации GRVL v0.1.1** | 5 групп проверок (17 проверок), безразмерные границы Йенсена, закон масштабирования $\lambda^2$, раздельные попарные остатки | [`docs/architecture/GRVL_V0_1_SPEC.md`](docs/architecture/GRVL_V0_1_SPEC.md), [`docs/research/GRVL_VALIDATION_REPORT.md`](docs/research/GRVL_VALIDATION_REPORT.md) |
| **Provenance Auditor** | Структурный аудит метаданных (10 классов нарушений), запрет выдачи самосогласованности за независимость | [`docs/architecture/GRVL_V0_1_SPEC.md`](docs/architecture/GRVL_V0_1_SPEC.md), [`docs/research/M1_0_1_REFINEMENT_REPORT.md`](docs/research/M1_0_1_REFINEMENT_REPORT.md) |
| **Эксперимент E-01** | Расследование и разрешение коллизии «нечётное $n = 2k$», проверка замыкания $n = 1\dots 6$ и $n = 1.5$ | [`docs/research/E01_PARITY_EXPERIMENT_REPORT.md`](docs/research/E01_PARITY_EXPERIMENT_REPORT.md), [`docs/research/EXPERIMENT_REGISTRY.md`](docs/research/EXPERIMENT_REGISTRY.md) |
| **Независимые эксперименты Grok** | Две headless-сессии внешнего ИИ: обнаружение и самокоррекция ошибок по знаку $K$ и нормировке ширины $W$ vs $W/2$ | [`docs/research/INDEPENDENT_AI_EXPERIMENT_GROK.md`](docs/research/INDEPENDENT_AI_EXPERIMENT_GROK.md) |
| **Уточнение M1.0.1** | Полный аудит полей GRVL, раздельные остатки, терминология аннулюса для чётных $n$ | [`docs/research/M1_0_1_REFINEMENT_REPORT.md`](docs/research/M1_0_1_REFINEMENT_REPORT.md) |

---

## 6. E-01 как образцовый исследовательский эксперимент MMG

Эксперимент **E-01 — Parity and Geometric Closure of Parameter `n`** является не просто unit-тестом, а первым образцовым циклом исследовательской методологии MMG:

1. **Обнаружение противоречия:** в исходной редакции `GRVL_V0_1_SPEC.md` (строка 77) выявлена математически противоречивая формулировка «нечётное $n = 2k$».
2. **Формулирование проверяемой гипотезы:** предположение о коллизии обозначений между числом полуоборотов $n$ и переменной угловой скорости `k = n / 2` в коде при корректной работе самого ядра R2.1.
3. **Построение экспериментального сценария:** создан изолированный скрипт [`src/grvl/experiments/E01ParityExperiment.ts`](src/grvl/experiments/E01ParityExperiment.ts) с независимым вычислителем разрывов склейки, касательных и нормалей.
4. **Выполнение вычислительных проверок:** сопоставлены арифметика ($2k$ vs $2k+1$ vs полуцелое $k_{\text{rate}} = m + \tfrac{1}{2}$) и геометрия замыкания для $n \in \{1, 2, 3, 4, 5, 6\}$ и контрольного $n = 1.5$.
5. **Сопоставление результатов:** подтверждено антипериодическое замыкание ленты Мёбиуса для нечётных $n \in \{1, 3, 5\}$ ($\omega=1, b=1$) и периодическое замыкание ориентируемой полосы с топологией аннулюса для чётных $n \in \{2, 4, 6\}$ ($\omega=0, b=2$, скрученная линейчатая геометрия $K < 0$, не плоский цилиндр $K \equiv 0$; самопересечения в $\mathbb{R}^3$ не верифицированы).
6. **Разделение источников ошибки:** установлено, что дефект находился **только в документации**, тогда как доменная проверка `n % 2 === 0` и формулы ядра R2.1 работают корректно.
7. **Исправление без переписывания истории:** спецификация `GRVL_V0_1_SPEC.md` исправлена на этапе M1.0.1, а исходный отчёт E-01 сохранён неизменным с добавлением датированного терминологического дополнения.
8. **Регистрация и воспроизводимость:** эксперимент закреплён в [`docs/research/EXPERIMENT_REGISTRY.md`](docs/research/EXPERIMENT_REGISTRY.md) и покрыт regression-тестами `E01-01..E01-04` (`npm run test:e01`).

> **Методологический принцип:** *Исследовательская среда должна не только проверять заранее известные свойства, но и помогать обнаруживать противоречия, формулировать гипотезы и организовывать воспроизводимую проверку.*  
> E-01 **не доказывает** возможность автономного математического открытия — это первый ограниченный пример воспроизводимого исследовательского цикла с участием ИИ.

Подробности: [`E01_PARITY_EXPERIMENT_REPORT.md`](docs/research/E01_PARITY_EXPERIMENT_REPORT.md), [`EXPERIMENT_REGISTRY.md`](docs/research/EXPERIMENT_REGISTRY.md), [`M1_0_1_REFINEMENT_REPORT.md`](docs/research/M1_0_1_REFINEMENT_REPORT.md).

---

## 7. Слой валидации результатов — GRVL (`src/grvl/`)

**GRVL (Geometry Result Validation Layer)** создан как изолированный слой поверх замороженного ядра R2.1 для проверки не только численных значений, но и качества эпистемических оснований каждого вывода.

### Что и как проверяет GRVL
- **Аналитические инварианты (`GRVL-AI-01..04`):** строгий знак $K < 0$, регулярность/конечность полей, тождества I/II форм линейчатой поверхности ($g = 0$, тождество Лагранжа), замкнутые формулы средней линии $v = 0$.
- **Безразмерный контроль и защита от ошибок нормировки (`GRVL-DIM-01..03`):** проверка $A / (R \cdot W)$ в доказанных границах Йенсена, контроль полной ширины $W$ против полуширины $w = W/2$ и regression-защита от ошибки удвоения, обнаруженной в эксперименте Grok.
- **Масштабная инвариантность (`GRVL-SI-01..03`):** закон $A(\lambda R, \lambda W) = \lambda^2 A(R, W)$ и инвариантность нормированной площади при постоянном отношении $W / R$.
- **Критические состояния и границы применимости (`GRVL-CS-01..04`):** переходы при $W/R = 2$ и $W/R = 4$ (строго для $n=1, \text{twistOffset}=0$), геометрические свидетели контакта, изоляция экспериментальных режимов ($n \ge 3$, $\text{twistOffset} \neq 0$) и явный `PENDING` для отсутствующего общего 3D-детектора самопересечений.
- **Раздельные попарные остатки и индивидуальные допуски:** в `GRVL-DIM-01` и `GRVL-SI-03` сохраняются три отдельных сравнения (`GL_VS_SIMPSON`, `GL_VS_DISCRETE`, `SIMPSON_VS_DISCRETE`) с индивидуальными допусками и паспортами оценщиков — скрытие провала одного оценщика за агрегированным числом запрещено.

### Provenance Auditor и уровни независимости
Модуль `src/grvl/provenanceValidator.ts` (`auditGrvlResults`) проверяет 10 классов нарушений контракта и различает четыре уровня независимости:

- **`NONE_SELF_CONSISTENCY`** (`SELF_CONSISTENCY`): проверка использует тот же вычислительный маршрут/реализацию; **не является** независимым подтверждением (`isIndependentConfirmation = false`, запрещён статус `VERIFIED`).
- **`PARTIAL_SHARED_ROOT`** (`PARTIAL_CROSS_CHECK`): сравнение разных квадратур/представлений (GL-32, 2D Simpson, дискретная сетка), разделяющих общий координатный корень R2.1; также **не выдаётся** за полную внешнюю независимость.
- **`INDEPENDENT_EXTERNAL`**: полностью независимая внешняя реализация (в GRVL v0.1 равно **0**, зарезервировано за M2).
- **`NOT_APPLICABLE_PENDING`** (`PENDING`): проверка за пределами доказанной области или требующая нереализованного модуля (`GRVL-CS-04`, `GRVL-PI-03`).

> **Важное ограничение Provenance Auditor:** режим `STRUCTURAL_INDEPENDENCE_AUDIT` является **декларативным структурным аудитом метаданных происхождения**, а **не** доказательством математической или программной независимости (он не выполняет статический AST-анализ и не строит runtime call-graph).

### Актуальный результат GRVL (подробности в первичном отчёте)
По данным [`docs/research/GRVL_VALIDATION_REPORT.md`](docs/research/GRVL_VALIDATION_REPORT.md) на канонических конфигурациях (`DEFAULT_PARAMS` и `NT-05`):
- **Всего проверок:** `17` (`15 PASS`, `0 FAIL`, `2 PENDING`: `GRVL-CS-04`, `GRVL-PI-03`).
- **Нарушения Provenance Auditor:** `0`.
- **Оставшиеся ограничения:** `INDEPENDENT_EXTERNAL = 0` (ждёт M2), отсутствует общий 3D-детектор самопересечений, аудит происхождения носит декларативный структурный характер.

---

## 8. Каноническая параметризация и терминология

Для $u \in [0, 2\pi]$, $v \in [-1, 1]$, полной ширины $W > 0$, полуширины $w = W/2$, $q = w \cdot v$, положительных масштабов $(s_x, s_y, s_z) > 0$, положительного **нечётного** целого числа полуоборотов $n = 2m + 1$ ($m \in \mathbb{Z}_{\ge 0}$) и угловой частоты закручивания $k_{\text{rate}} = \frac{n}{2} = m + \frac{1}{2}$:

$$\theta(u) = k_{\text{rate}} (u + \text{twistOffset}), \qquad r(u, v) = \begin{pmatrix} s_x (R + q\cos\theta(u))\cos u \\ s_y (R + q\cos\theta(u))\sin u \\ s_z \, q\sin\theta(u) \end{pmatrix}.$$

- **Нечётные $n = 2m + 1$:** антипериодическая склейка $(0, v) \sim (2\pi, -v)$, неориентируемая **лента Мёбиуса** ($b=1, \omega=1, \chi=0$). Каноническая область MVP: $n = 1, \text{twistOffset} = 0$.
- **Чётные $n = 2m$ ($m \ge 1$):** периодическая склейка $(0, v) \sim (2\pi, +v)$ — **ориентируемая полоса с топологией аннулюса** ($S^1 \times [-1,1]$, $b=2, \omega=0, \chi=0$). Геометрически это скрученная линейчатая поверхность с $K < 0$, а **не** плоский цилиндр ($K \equiv 0$); наличие самопересечений в $\mathbb{R}^3$ не верифицировано. Домен R2.1 (`validateInputs`) отклоняет чётные и нецелые $n$ статусом `INVALID_DOMAIN`.

---

## 9. Быстрый старт и воспроизводимость

В репозитории используется lock-файл `bun.lock` (дополнительный `package-lock.json` не создаётся). Все проверки выполняются без браузера в headless-режиме:

```bash
# Установка зависимостей (воспроизводимо по bun.lock, либо npm install локально)
bun install --frozen-lockfile

# Запуск интерактивной лаборатории (http://localhost:3000)
npm run dev

# Проверка типов TypeScript (tsc --noEmit)
npm run lint

# Полный набор headless unit-тестов (98 node:test) + Stage C1.1 (4 сценария)
npm run test

# Отдельный запуск тестов GRVL (14 тестов)
npm run test:grvl

# Отдельный запуск тестов эксперимента E-01 (4 теста) и печать таблиц E-01
npm run test:e01
npm run run:e01

# Отдельный запуск 14 Golden Tests (GT-01..GT-14)
npm run test:golden

# Проверка SHA-256 всех 28 файлов замороженного ядра R2.1
npm run verify:baseline

# Производственная сборка (Vite)
npm run build
```

Автоматический запуск всех проверок при `push` и `pull_request` настроен в [`.github/workflows/ci.yml`](.github/workflows/ci.yml).

---

## 10. Лицензия

Выбор и публикация официальной лицензии (`LICENSE`) **ожидает решения владельца проекта**. Файл `LICENSE` намеренно не создавался автоматически. В отдельных файлах исходного кода присутствуют шаблонные заголовки `SPDX-License-Identifier: Apache-2.0`; финальный лицензионный статус определяется владельцем репозитория.
