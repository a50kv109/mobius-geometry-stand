# Дорожная карта исследований MMG (`ROADMAP_RESEARCH`)

**Дата фиксации:** 17 декабря 2026  
**Назначение:** Последовательность этапов развития Möbius Geometry Stand от эталонной лаборатории одной модели к расширяемой исследовательской среде для человека и ИИ.

---

## План этапов (M0 — M5)

- **M0 — Research Baseline Freeze** (Завершён и заморожен)  
  Закрепление MMG 2.4.2, манифест `BASELINE_MANIFEST.json` (28 файлов, `a9a454f5...`), фиксация результатов независимого исследования Grok и создание исследовательской хартии.
- **M1 — Geometry Result Validation Layer (GRVL)** (Phase 1, E-01, M1.0.1 и Onboarding v1.0 завершены: `GRVL v0.1.1`)  
  Реализован изолированный слой валидации `src/grvl/` (5 групп проверок, 17 проверок, раздельные попарные остатки, Provenance Auditor в режиме `STRUCTURAL_INDEPENDENCE_AUDIT`, 14 unit-тестов GRVL + 4 теста E-01), зарегистрирован эксперимент E-01 (`EXPERIMENT_REGISTRY.md`), подготовлены `docs/AI_AGENT_GUIDE.md`, `CONTRIBUTING.md`, воспроизводимые команды `package.json` и CI `.github/workflows/ci.yml`.
- **M2 — Multi-Method Geometry Engine** (`PLANNED`, **НЕ НАЧАТ** — ожидает отдельного решения)  
  Подключение альтернативных независимых вычислительных методов и сопоставление их результатов (`INDEPENDENT_EXTERNAL` для закрытия `GRVL-PI-03`).
- **M3 — Agent Research Interface** (`PLANNED`)  
  Создание стабильного headless API и JSON-протокола для внешних ИИ-агентов.
- **M4 — Reproducible Geometry Experiments** (`PLANNED`)  
  Стандартизированные паспорта экспериментов, архивы воспроизводимости и история исследований.
- **M5 — New Geometry Objects** (`PLANNED`)  
  Подключение новых геометрических объектов (сфера, тор, цилиндр и др.) через общие архитектурные интерфейсы.
