# Research Artifacts, Baseline & Experiments (`docs/research/`)

Этот каталог содержит первичные исследовательские документы, замороженный манифест ядра R2.1, реестр и отчёты экспериментов, а также навигацию к планируемым направлениям.

---

## 1. Действующие исследовательские документы (`IMPLEMENTED` / `VERIFIED`)

| Документ | Назначение | Статус |
|---|---|---|
| [`MMG_RESEARCH_BASELINE.md`](MMG_RESEARCH_BASELINE.md) | Фиксация контрольной исследовательской точки **MMG 2.4.2**, разделение версий (`2.4.0-r2.1` / `R2.1` / `MMG 2.4.2`) | `FROZEN` (M0) |
| [`BASELINE_MANIFEST.json`](BASELINE_MANIFEST.json) | Манифест SHA-256 строго для **28 файлов** замороженного ядра (`src/math/*`, `src/developable/*`, `src/cutting/*`), агрегированный SHA-256 `a9a454f5033598a46f0b45c56478baefd1bfbeb75ecfb3d7997f0c7053c97087` | `VERIFIED` (`npm run verify:baseline`) |
| [`INDEPENDENT_AI_EXPERIMENT_GROK.md`](INDEPENDENT_AI_EXPERIMENT_GROK.md) | Два независимых headless-эксперимента внешнего ИИ Grok (включая обнаружение и самокоррекцию ошибок по знаку $K$ и нормировке $W$ против $W/2$) | `DOCUMENTED` (M0) |
| [`GRVL_VALIDATION_REPORT.md`](GRVL_VALIDATION_REPORT.md) | Фактический отчёт прогона `GRVL v0.1.1` (15 PASS / 0 FAIL / 2 PENDING, раздельные попарные остатки `GRVL-DIM-01` и `GRVL-SI-03`, `STRUCTURAL_INDEPENDENCE_AUDIT`) | `VERIFIED` (M1 / M1.0.1) |
| [`E01_PARITY_EXPERIMENT_REPORT.md`](E01_PARITY_EXPERIMENT_REPORT.md) | Полный отчёт эксперимента **E-01** (проверка чётности $n$ и формулировки «нечётное $n=2k$» для $n \in \{1..6, 1.5\}$) + датированное терминологическое дополнение M1.0.1 | `COMPLETED` (исходные результаты неизменны) |
| [`EXPERIMENT_REGISTRY.md`](EXPERIMENT_REGISTRY.md) | Центральный реестр исследовательских экспериментов MMG (включая регистрацию **E-01** по 11 обязательным разделам) | `ACTIVE` (M1.0.1) |
| [`M1_0_1_REFINEMENT_REPORT.md`](M1_0_1_REFINEMENT_REPORT.md) | Итоговый отчёт уточнений M1.0.1 (полный Provenance Auditor, таксономия независимости, раздельные остатки, терминология аннулюса для чётных $n$) | `COMPLETED` (M1.0.1) |
| [`DOCUMENTATION_ONBOARDING_V1_REPORT.md`](DOCUMENTATION_ONBOARDING_V1_REPORT.md) | Отчёт этапа **Documentation & Research Onboarding v1.0** (навигация, `AI_AGENT_GUIDE.md`, скрипты, CI, аудит ссылок и baseline) | `COMPLETED` |

---

## 2. Связанные документы архитектуры и онбординга

- [`docs/AI_AGENT_GUIDE.md`](../AI_AGENT_GUIDE.md) — руководство для ИИ-агентов (архитектура, команды, протокол новых экспериментов `E-02+`, эпистемические правила).
- [`docs/architecture/GRVL_V0_1_SPEC.md`](../architecture/GRVL_V0_1_SPEC.md) — полная спецификация слоя валидации `GRVL v0.1.1`.
- [`docs/ROADMAP_RESEARCH.md`](../ROADMAP_RESEARCH.md) — исследовательская дорожная карта M0–M5 (`M2` не начат).

---

## 3. Запланированные направления (`prototypes/` — `PLANNED`, НЕ реализованы)

- **Local Geometric Deformation** (`prototypes/local-deformation/` — `PLANNED`): визуально управляемая локальная модификация формы/ширины полосы с записью математических коэффициентов и проверкой непрерывности шва.
- **Geometric Scanner** (`prototypes/geometric-scanner/` — `PLANNED`): виртуальный инструмент пошагового обхода поверхности и накопления локальных геометрических измерений.
- **Extended Analytical Tools** (`prototypes/extended-analytical-tools/` — `PLANNED`): расширенное построение зависимостей, сравнение конфигураций и поиск экстремумов.

---

## 4. Исторические отчёты аудита (сохранены в корне репозитория)

Исходные отчёты ранних фаз R1 / R1.2 / R2.1 / UI не удалялись и сохранены в корне репозитория:
- `MOBIUS_IMPLEMENTATION_AUDIT_R1.md`, `MOBIUS_IMPLEMENTATION_STATUS_R1.md`, `MOBIUS_MATHEMATICAL_VERIFICATION_R1.md`, `MOBIUS_REMEDIATION_LOG_R1.md`
- `MOBIUS_R1_2_CONSISTENCY_PATCH.md`, `MOBIUS_R1_2_VERIFICATION_REPORT.md`, `MOBIUS_R1_2_REMAINING_QUESTIONS.md`
- `MOBIUS_R2_1_IMPLEMENTATION_REPORT.md`, `MOBIUS_R2_1_VERIFICATION_REPORT.md`, `MOBIUS_R2_1_B1_AREA_INVESTIGATION.md`, `MOBIUS_R2_1_REMAINING_QUESTIONS.md`
- `MOBIUS_UI_ATLAS_IMPLEMENTATION_REPORT.md`
