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

---

## 12. Дополнение Reconciliation v1.1 — Сверка цепочки доставки (Google AI Studio → GitHub → ZIP)

**Дата сверки:** 17 декабря 2026 (`10:09 UTC` / `02:09 PST`)

### 12.1. Установленная причина расхождения между рабочим деревом и скачанным ZIP

Повторная инвентаризация рабочего дерева Google AI Studio (`/app/applet`) подтвердила:

1. **Все файлы Onboarding v1.0 реально существуют на диске в рабочем дереве Google AI Studio** (созданы/обновлены в `09:40–09:45 UTC`):
   - `docs/AI_AGENT_GUIDE.md` (`18 808` байт);
   - `CONTRIBUTING.md` (`5 799` байт);
   - `docs/research/DOCUMENTATION_ONBOARDING_V1_REPORT.md`;
   - `.github/workflows/ci.yml` (`1 190` байт);
   - `scripts/runGoldenTests.ts` (`1 200` байт) и `scripts/verifyBaselineManifest.ts` (`2 166` байт);
   - `package.json` (`1 482` байт — содержит все 6 новых команд `test`, `test:grvl`, `test:e01`, `run:e01`, `test:golden`, `verify:baseline`);
   - согласованные `README.md`, `CHANGELOG.md`, `ROADMAP.md`, `docs/ROADMAP_RESEARCH.md`, `docs/research/README.md`, `docs/verification/README.md`, `docs/architecture/README.md`, `docs/architecture/VERIFICATION_STATUS.md`, `docs/mathematics/README.md`;
   - единственный lock-файл — `bun.lock` (`package-lock.json` отсутствует).
2. **Почему их не было в скачанном с GitHub ZIP:**
   - Контейнер рабочего пространства Google AI Studio Build **не является Git-репозиторием** (`git status` → `fatal: not a git repository: .git`), и агент не имеет прямого доступа для выполнения `git commit` / `git push` в удалённый репозиторий GitHub.
   - Последний коммит в ветке `main` на GitHub — `7d70a0c94dc07815e93c3ea0cf6198d48d88f206` (`feat(grvl): add M1.0.1 epistemic taxonomy and pairwise residuals`) — был опубликован в **`09:25 UTC`**, то есть **за 15–20 минут до создания файлов Onboarding v1.0** (`09:40–09:45 UTC`).
   - Соответственно, изменения Onboarding v1.0 находились только в локальном рабочем дереве Google AI Studio и **ещё не были отправлены (push/sync) на GitHub** на момент скачивания ZIP.

### 12.2. Статус Git commit SHA и ветки

- **Текущая ветка / коммит в контейнере AI Studio:** локального `.git` в контейнере нет (`NO_GIT_REPO`), поэтому агент **не может** сгенерировать или сообщить новый commit SHA до фактической публикации через панель GitHub в Google AI Studio.
- **Ожидаемое действие владельца:** выполнить синхронизацию/отправку текущего рабочего дерева в ветку `main` через встроенную кнопку **GitHub** в Google AI Studio, после чего зафиксировать присвоенный GitHub новый commit SHA и проверить, что в новом ZIP присутствуют все 16 файлов из таблицы ниже (включая скрытый каталог `.github/workflows/ci.yml`).

### 12.3. Контрольный реестр SHA-256 файлов этапа Onboarding v1.0 / Reconciliation v1.1

После публикации на GitHub и скачивания нового ZIP каждый из 15 файлов ниже может быть сверен побайтно по SHA-256 (16-й файл — сам настоящий отчёт `docs/research/DOCUMENTATION_ONBOARDING_V1_REPORT.md`):

| Файл | Тип | SHA-256 (в рабочем дереве AI Studio) |
|---|---|---|
| `README.md` | Обновлён | `0500a670032dbe4f85152e5fac6eca4f2fb10d22789a0b7dbda965770d74a019` |
| `CHANGELOG.md` | Обновлён | `71d1c172fb3d24fe915a34884463dcaa2706cf63c83ea4d3fe7b1d4a132592f0` |
| `ROADMAP.md` | Обновлён | `68c61f6a4e30160d3e45a6660d0747eb3901db26c36881f11e0d77b385dba05a` |
| `CONTRIBUTING.md` | Создан | `0cfc3dd82290029b6beed14f8606862d4a6acf5c4603b537351de584079cf828` |
| `package.json` | Обновлён | `632f42b9ec9d8b6c6c5960278df9714cfd6302eb15f62c9eace0682fda476a94` |
| `.github/workflows/ci.yml` | Создан | `7f22f386d49eb88eb9fe3612e4e066684aa50b93e7bf8c7b72fc8ed29b20664b` |
| `scripts/runGoldenTests.ts` | Создан | `fcee004416790b9d786822f9287482afe26f8c64ca2dab9afe48d8e7f8f5694c` |
| `scripts/verifyBaselineManifest.ts` | Создан | `eb0fd2ef43f841bbc1c6f8f1a368af6538ed2296cfbce0a8f1193b8ece9616aa` |
| `docs/AI_AGENT_GUIDE.md` | Создан | `c7d71637da8d713a6ae4b5bc6d4d7c04e79c7d4fbfe2280c1271c38bcd751c9b` |
| `docs/ROADMAP_RESEARCH.md` | Обновлён | `768012d067dfa2e22a87e282bddcc01efc91403b49802ab2a608c4c2e2f2a230` |
| `docs/architecture/README.md` | Обновлён | `ac8f9b00b2f4de4aeebd4faa0cd62a60f1f5b0aa1ea4ad3dd9a340192c33377b` |
| `docs/architecture/VERIFICATION_STATUS.md` | Обновлён | `4ff0b1fc42c064461aabe141af633e0ea6003250e57570116af0052b39b100c8` |
| `docs/mathematics/README.md` | Обновлён | `eaebe45df5a8e23d94068d41c624d00809651f522459cefa177dacf432125c25` |
| `docs/research/README.md` | Обновлён | `b2be6bbc2a9e46c2bc42976a7b29238de6a5c03c66a0c7452659cc57e16d331e` |
| `docs/verification/README.md` | Обновлён | `9090dc4a78b827b2cbc320a9457960a67d5a446ebe90b67a77b7ea615a935688` |

### 12.4. Повторная верификация в ходе Reconciliation v1.1

Все проверки повторно выполнены `17 декабря 2026` после аудита:
- `npm run verify:baseline` → **28/28 MATCH**, агрегированный SHA-256 `a9a454f5033598a46f0b45c56478baefd1bfbeb75ecfb3d7997f0c7053c97087` (ядро R2.1 не изменено);
- `npm run lint` (`tsc --noEmit`) → **PASS** (`0` ошибок);
- `npm run test` → **98/98 `node:test` PASS** + **4/4 Stage C1.1 PASS**;
- `npm run test:grvl` → **14/14 PASS**;
- `npm run test:e01` → **4/4 PASS**;
- `npm run test:golden` → **14/14 PASSED**;
- `npm run build` (`vite build`) → **PASS** (`943 ms`);
- проверка локальных Markdown-ссылок → **29 файлов, 73 локальные ссылки, 0 битых**.

