# Отчёт этапа MMG Documentation & Research Onboarding v1.0 (`DOCUMENTATION_ONBOARDING_V1_REPORT`)

**Дата:** 17 декабря 2026  
**Этап:** `Documentation & Research Onboarding v1.0`  
**Версия приложения (`package.json`):** `2.4.0-r2.1`  
**Замороженное математическое ядро:** `R2.1` — **не изменялось** (`28/28` файлов совпали, агрегированный SHA-256 `a9a454f5033598a46f0b45c56478baefd1bfbeb75ecfb3d7997f0c7053c97087`)  
**Переход к M2:** **НЕ НАЧИНАЛСЯ** (соблюдены все ограничения этапа).

---

## Сводная таблица изменений

| Область | Было | Стало | Статус |
|---|---|---|---|
| **Главный `README.md`** | Описывал стенд на уровне Phase 2.4 R2.1; в дереве отсутствовали `src/grvl/`, `src/developable/`, `src/cutting/`, `src/mmgv/`; старая команда тестов | Полная точка входа: актуальная структура, разделение `IMPLEMENTED`/`VERIFIED`/`PLANNED`, разделы E-01 и GRVL, единая терминология, все воспроизводимые команды | **DONE** |
| **Онбординг ИИ-агентов** | Отсутствовал единый документ для нового агента | Создан `docs/AI_AGENT_GUIDE.md` (архитектура, карта модулей, команды, 11-шаговый протокол, шаблон `E-02`, 8 эпистемических правил) | **DONE** |
| **Навигация `docs/`** | `docs/research/README.md` не индексировал M0/M1/E-01/M1.0.1; `docs/verification/README.md` делал акцент на 15 файлах; `docs/architecture/README.md` и `VERIFICATION_STATUS.md` устарели | Все навигационные документы синхронизированы с 28-файловым `BASELINE_MANIFEST.json`, GRVL v0.1.1, E-01, M1.0.1 и актуальными счётчиками | **DONE** |
| **`CHANGELOG.md` и `ROADMAP.md`** | Отставали на уровне Repository Cleanup; M0, M1, E-01, M1.0.1 не отражены | Добавлены этапы MMG 2.4/2.4.1, M0, M1 Phase 1, E-01, M1.0.1 и Onboarding v1.0; сохранена вся история; M2 явно помечен как `NOT STARTED` | **DONE** |
| **Воспроизводимые команды** | Только прямые вызовы `npx tsx ...`, без скриптов `test`/`test:golden`/`verify:baseline` | Добавлены `test`, `test:grvl`, `test:e01`, `test:golden`, `run:e01`, `verify:baseline` в `package.json` + раннеры `scripts/` (без нового lock-файла) | **DONE** |
| **GitHub Actions CI** | `.github/workflows/` отсутствовал | Создан `.github/workflows/ci.yml` (`bun install --frozen-lockfile`, baseline, lint, test, grvl, e01, golden, build); все шаги проверены локально | **DONE** *(удалённый прогон — при `push` на GitHub)* |
| **Участие и лицензия** | Отсутствовали `CONTRIBUTING.md` и `LICENSE` | Создан краткий `CONTRIBUTING.md`; `LICENSE` намеренно не создавался (ожидает решения владельца) | **DONE / OWNER DECISION** |
| **Математическая терминология** | В `docs/mathematics/README.md` требовалось уточнение `CYLINDER_TOPOLOGY` | Синхронизировано по всем основным документам: чётные $n$ — «ориентируемая полоса с топологией аннулюса» ($K<0$, не плоский цилиндр $K\equiv 0$, самопересечения `PENDING`) | **DONE** |

---

## 1. Обновлённые документы и конфигурации

1. [`README.md`](../../README.md) — переработан в полную исследовательскую точку входа с актуальной архитектурой, разделением `IMPLEMENTED` / `VERIFIED` / `PLANNED`, развёрнутыми разделами по E-01 (8-шаговый цикл) и GRVL / Provenance Auditor (`STRUCTURAL_INDEPENDENCE_AUDIT`), картой достижений и воспроизводимыми командами.
2. [`CHANGELOG.md`](../../CHANGELOG.md) — дополнен этапами `MMG 2.4 / 2.4.1`, `M0`, `M1 Phase 1`, `E-01`, `M1.0.1` и `Documentation & Research Onboarding v1.0` с сохранением всех исторических записей.
3. [`ROADMAP.md`](../../ROADMAP.md) и [`docs/ROADMAP_RESEARCH.md`](../ROADMAP_RESEARCH.md) — разграничены текущая контрольная точка, завершённые этапы, открытые `PENDING`-позиции и запланированные этапы M2–M5 (`M2` явно отмечен как не начатый).
4. [`docs/research/README.md`](README.md) — проиндексированы все действующие исследовательские артефакты (`MMG_RESEARCH_BASELINE.md`, `BASELINE_MANIFEST.json`, `INDEPENDENT_AI_EXPERIMENT_GROK.md`, `GRVL_VALIDATION_REPORT.md`, `E01_PARITY_EXPERIMENT_REPORT.md`, `EXPERIMENT_REGISTRY.md`, `M1_0_1_REFINEMENT_REPORT.md`, текущий отчёт).
5. [`docs/verification/README.md`](../verification/README.md) — переведён на главный 28-файловый манифест `docs/research/BASELINE_MANIFEST.json` (с сохранением таблицы 15 файлов `src/math/` как его подмножества), добавлены GRVL v0.1.1, E-01, Golden Tests CLI и CI.
6. [`docs/architecture/README.md`](../architecture/README.md) и [`docs/architecture/VERIFICATION_STATUS.md`](../architecture/VERIFICATION_STATUS.md) — синхронизированы со всеми каталогами `src/` (`math`, `developable`, `cutting`, `grvl`, `mmgv`, `components`, `locales`, `utils`), `scripts/` и полным набором тестов (`98 node:test + 4 Stage C1.1 + 14 Golden Tests`).
7. [`docs/mathematics/README.md`](../mathematics/README.md) — добавлено терминологическое уточнение по программному идентификатору `CYLINDER_TOPOLOGY` и геометрии чётных $n$ ($K < 0$, не плоский цилиндр $K \equiv 0$).
8. [`package.json`](../../package.json) — добавлены воспроизводимые headless-скрипты (без добавления новых зависимостей и без создания второго lock-файла).

---

## 2. Созданные документы, скрипты и конфигурации

1. [`docs/AI_AGENT_GUIDE.md`](../AI_AGENT_GUIDE.md) — комплексное руководство для ИИ-агентов (архитектура, карта модулей ядра и GRVL, проверенные команды, 11-шаговый протокол эксперимента, шаблон `E-02`, 8 обязательных эпистемических правил).
2. [`CONTRIBUTING.md`](../../CONTRIBUTING.md) — краткие правила внесения изменений, неприкосновенности ядра R2.1, требований к тестам, экспериментам, provenance и фиксации отрицательных/`PENDING` результатов.
3. [`scripts/runGoldenTests.ts`](../../scripts/runGoldenTests.ts) — headless CLI-раннер для всех 14 Golden Tests (`GT-01..GT-14`).
4. [`scripts/verifyBaselineManifest.ts`](../../scripts/verifyBaselineManifest.ts) — headless CLI-верификатор всех 28 файлов `docs/research/BASELINE_MANIFEST.json` и агрегированного SHA-256.
5. [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml) — минимальный workflow GitHub Actions для `push` в `main` и `pull_request`.
6. `docs/research/DOCUMENTATION_ONBOARDING_V1_REPORT.md` — настоящий итоговый отчёт.

---

## 3. Устранённые навигационные проблемы

- Устранено расхождение между фактической структурой `src/` (74 файла в 8 подкаталогах) и устаревшим деревом в `README.md` и `docs/architecture/README.md`.
- Устранён разрыв навигации в `docs/research/README.md`, где ранее отсутствовали ссылки на `BASELINE_MANIFEST.json`, `GRVL_VALIDATION_REPORT.md`, `E01_PARITY_EXPERIMENT_REPORT.md`, `EXPERIMENT_REGISTRY.md` и `M1_0_1_REFINEMENT_REPORT.md`.
- Устранено смещение акцента в `docs/verification/README.md` с устаревшего 15-файлового манифеста на действующий 28-файловый `docs/research/BASELINE_MANIFEST.json`.
- Сохранены все исторические отчёты `MOBIUS_*.md` в корне репозитория и исходные результаты эксперимента E-01 без ретроактивных переписываний.

---

## 4. Новые инструкции для ИИ-агентов (`docs/AI_AGENT_GUIDE.md`)

Новый ИИ-агент получает без чтения истории переписки:
- полную карту модулей (`src/math/`, `src/developable/`, `src/cutting/`, `src/grvl/`, `src/mmgv/`, `scripts/`, `docs/`, `prototypes/`) с явной пометкой замороженных каталогов;
- таблицу точек входа в функции параметризации, производных, квадратур, топологии, голономии, дискретной геометрии и GRVL;
- проверенный список headless-команд;
- 11-шаговый протокол проведения нового эксперимента и готовый 13-полевой шаблон `E-02`;
- 8 обязательных эпистемических правил (запрет подмены доказательства численной выборкой, запрет выдачи самосогласованности и `PARTIAL_SHARED_ROOT` за внешнюю независимость, запрет переноса свойств $n=1$ на экспериментальные режимы, сохранение отрицательных результатов и `PENDING`).

---

## 5. Доступные воспроизводимые команды (`package.json`)

| Команда | Назначение | Проверено локально |
|---|---|---|
| `npm run verify:baseline` | Сверка SHA-256 всех 28 файлов замороженного ядра R2.1 + агрегированный хеш | **PASS** (`28/28`) |
| `npm run lint` | Проверка типов TypeScript (`tsc --noEmit`) | **PASS** (`0` ошибок) |
| `npm run test` | Полный набор headless `node:test` (`98`) + Stage C1.1 (`4`) | **PASS** (`98/98` + `4/4`) |
| `npm run test:grvl` | Набор unit-, раздельно-остаточных и негативных тестов GRVL v0.1.1 | **PASS** (`14/14`) |
| `npm run test:e01` | Набор тестов эксперимента E-01 | **PASS** (`4/4`) |
| `npm run run:e01` | Воспроизведение таблиц эксперимента E-01 в консоли | **PASS** |
| `npm run test:golden` | Headless-прогон всех 14 Golden Tests (`GT-01..GT-14`) | **PASS** (`14/14`) |
| `npm run build` | Производственная сборка приложения (`vite build`) | **PASS** |

---

## 6. Реализованные CI-проверки (`.github/workflows/ci.yml`)

При каждом `push` в `main` и `pull_request` workflow выполняет на `ubuntu-latest` (Node.js 22 + Bun):
1. `bun install --frozen-lockfile` (воспроизводимая установка строго по `bun.lock`);
2. `npm run verify:baseline` (28 файлов ядра R2.1);
3. `npm run lint` (`tsc --noEmit`);
4. `npm run test` (98 `node:test` + 4 Stage C1.1);
5. `npm run test:grvl` (14 тестов GRVL);
6. `npm run test:e01` (4 теста E-01);
7. `npm run test:golden` (14 Golden Tests);
8. `npm run build` (`vite build`).

Браузерные/WebGL-тесты в headless CI не включались.

---

## 7. Фактически выполненные проверки (реальные результаты)

| Проверка | Команда / инструмент | Результат |
|---|---|---|
| Baseline Manifest R2.1 | `npm run verify:baseline` | **28/28 MATCH**, агрегированный SHA-256 `a9a454f5033598a46f0b45c56478baefd1bfbeb75ecfb3d7997f0c7053c97087` |
| TypeScript check | `npm run lint` + `lint_applet` | **PASS** (`0` ошибок) |
| Полный набор unit-тестов + C1.1 | `npm run test` | **98/98 `node:test` PASS** + **4/4 Stage C1.1 PASS** |
| Тесты GRVL v0.1.1 | `npm run test:grvl` | **14/14 PASS** |
| Тесты и скрипт E-01 | `npm run test:e01` и `npm run run:e01` | **4/4 PASS** и чистый вывод сводных таблиц |
| Golden Tests (`GT-01..GT-14`) | `npm run test:golden` | **14/14 PASSED** (`0 FAILED`, `0 PENDING`) |
| GRVL Suite (по первичным отчётам и `GRVL-01`/`GRVL-02`) | `runGrvlValidationSuite` | **15 PASS / 0 FAIL / 2 PENDING** (`GRVL-CS-04`, `GRVL-PI-03`), `0` нарушений аудита |
| Production build | `npm run build` + `compile_applet` | **PASS** (`dist/` собран за `~1.0 s`) |
| Аудит Markdown-ссылок | Автоматическая проверка всех локальных ссылок в `README.md`, `CHANGELOG.md`, `ROADMAP.md`, `CONTRIBUTING.md` и `docs/**/*.md` | **0 битых ссылок** после создания настоящего отчёта |

---

## 8. Проверки, которые не удалось выполнить в текущей среде

1. **Удалённый запуск GitHub Actions (`.github/workflows/ci.yml`) на серверах GitHub:** среда AI Studio не имеет прямого доступа к выполнению GitHub Actions runner и настройкам удалённого репозитория GitHub. Все команды workflow верифицированы локально; первый удалённый запуск произойдёт автоматически после синхронизации изменений с GitHub (`push` / `PR`).
2. **Установка GitHub topics и защита ветки `main` / подпись коммитов:** требуют действий владельца в настройках репозитория GitHub.

---

## 9. Результаты проверки 28 файлов ядра R2.1

- **Проверено файлов:** `28` (`15 src/math/*`, `8 src/developable/*`, `5 src/cutting/*`).
- **Совпадений:** `28/28` (`0` расхождений).
- **Ожидаемый агрегированный SHA-256:** `a9a454f5033598a46f0b45c56478baefd1bfbeb75ecfb3d7997f0c7053c97087`.
- **Фактический агрегированный SHA-256:** `a9a454f5033598a46f0b45c56478baefd1bfbeb75ecfb3d7997f0c7053c97087`.
- **Вывод:** замороженное математическое ядро R2.1 не затронуто.

---

## 10. Оставшиеся ограничения

1. **`LICENSE` не выбран:** требуется явное решение владельца проекта по выбору лицензии и созданию файла `LICENSE`.
2. **`GRVL-PI-03 = PENDING` (`INDEPENDENT_EXTERNAL = 0`):** внешняя независимая реализация отложена до этапа **M2**.
3. **`GRVL-CS-04 = PENDING`:** отсутствует общий 3D-детектор самопересечений и аналитические пороги для $n \neq 1, \text{twistOffset} \neq 0$.
4. **`STRUCTURAL_INDEPENDENCE_AUDIT`:** декларативный структурный аудит метаданных происхождения без AST- и runtime call-graph-анализа.
5. **Исторические отчёты `MOBIUS_*.md` в корне репозитория:** сохранены на прежних местах для сохранности ссылок (перенос в `docs/archive/` возможен отдельным шагом по решению владельца).

---

## 11. Рекомендации для владельца репозитория (настройки GitHub и дальнейшие шаги)

1. **GitHub Topics (настроить в репозитории):**
   `computational-geometry`, `differential-geometry`, `topology`, `mathematical-research`, `geometry-visualization`, `scientific-computing`, `ai-assisted-research`.
2. **Лицензирование:** выбрать лицензию (например, согласовать с существующими заголовками `SPDX-License-Identifier: Apache-2.0` или сменить на выбранную владельцем) и добавить файл `LICENSE`.
3. **Защита ветки `main` и Releases:** включить branch protection с обязательным прохождением workflow `MMG Verification CI` и при желании оформить первый GitHub Release для контрольной точки `MMG M1.0.1 + Onboarding v1.0`.
4. **Следующий исследовательский шаг:** после синхронизации и прохождения CI на GitHub принять отдельное решение о старте этапа **M2 (Multi-Method Geometry Engine)** или проведении эксперимента **E-02**.
