# Статус верификации и проверок (`VERIFICATION_STATUS`)

**Дата актуализации:** 17 декабря 2026 (M1.0.1 + Documentation & Research Onboarding v1.0)  
**Базовая контрольная сумма замороженного ядра (28 файлов `src/math/*`, `src/developable/*`, `src/cutting/*`):**  
`a9a454f5033598a46f0b45c56478baefd1bfbeb75ecfb3d7997f0c7053c97087`

---

## 1. Сводка автоматических тестовых наборов

| Набор проверок | Команда запуска | Кол-во | Результат | Что покрывает |
|---|---|---:|---|---|
| **Контроль ядра R2.1 (SHA-256)** | `npm run verify:baseline` | **28 файлов** | **28/28 MATCH** | Все файлы `src/math/*`, `src/developable/*`, `src/cutting/*` (`BASELINE_MANIFEST.json`) |
| **TypeScript Check** | `npm run lint` (`tsc --noEmit`) | — | **PASS (0 ошибок)** | Строгая типизация, брендированные ID |
| **Production Build** | `npm run build` (`vite build`) | — | **PASS** | Бандл React + Three.js + Tailwind v4 |
| **Юнит-тесты ядра (`src/math`)** | `npx tsx --test src/math/*.test.ts` | **19** | **19/19 PASS** | R2.1 параметризация, пороги `2R`/`4R`, мутации, топология склейки |
| **Развёртываемые полосы (`src/developable`)** | `npx tsx --test src/developable/*.test.ts` | **10** | **10/10 PASS** | Пресеты D1–D6, интегратор репера, проверка развёртываемости |
| **Stage C1.1 (`src/cutting`)** | `npx tsx src/cutting/testC1.ts` | **4 сценария** | **4/4 PASS** | `MaterialAddress`, квантизация, симплициальные карты, оракул `inverseMap` |
| **MMGV (`src/mmgv`)** | `npx tsx --test src/mmgv/*.test.ts` | **38** | **38/38 PASS** | Provenance, Material/Spatial каналы, Bus, SeamAudit, VisualBundle |
| **UI-утилиты (`src/utils`)** | `npx tsx --test src/utils/*.test.ts` | **9** | **9/9 PASS** | Профили сечений, сравнение состояний, `workspaceLayout` |
| **Локализация (`src/locales`)** | `npx tsx --test src/locales/*.test.ts` | **4** | **4/4 PASS** | Полнота и паритет словарей `RU / EN / UK` |
| **GRVL v0.1.1 (`src/grvl`)** | `npm run test:grvl` | **14** | **14/14 PASS** | 5 групп GRVL, раздельные попарные остатки, 10 негативных кейсов Provenance Auditor |
| **Эксперимент E-01 (`src/grvl/experiments`)** | `npm run test:e01` | **4** | **4/4 PASS** | Арифметика $2k$ vs $2k+1$, замыкание $n \in \{1..6, 1.5\}$ |
| **Итого headless `npm run test`** | `npm run test` | **98 `node:test` + 4 C1.1** | **102/102 PASS** | Полный прогон всех unit-тестов и Stage C1.1 |
| **Golden Tests (`GT-01..GT-14`)** | `npm run test:golden` | **14** | **14/14 PASSED** | Канонические инварианты, квадратуры, голономия, дискр. сходимость |
| **Сводный прогон GRVL Suite** | `runGrvlValidationSuite(DEFAULT_PARAMS)` | **17 проверок** | **15 PASS / 0 FAIL / 2 PENDING** | 0 нарушений `STRUCTURAL_INDEPENDENCE_AUDIT` (`GRVL-CS-04`, `GRVL-PI-03` = `PENDING`) |

---

## 2. Статус верификации и границы семантики экспериментов

1. **Эксперимент «Изгиб по нормали» (`normal_bend`):**  
   Засчитан как приближенное нормальное смещение (`APPROXIMATE_NORMAL_BEND`), демонстрирующее изменение нормалей и двугранных углов при измерении реальной материальной деформации. Точный шарнирный изометрический изгиб задокументирован как специализированный тестовый сценарий `createIsometricHingeFoldStrip`.
2. **Раскрытие шва (`intentional_cut`):**  
   Засчитан с явной диагностикой остаточной деформации переходной зоны (48 граничных треугольников столбца $i = \nu - 1$ с нормой тензора деформаций до 8.23 при $W=1.0$), что предотвращает ложное утверждение об абсолютно нулевой материальной деформации при кинематическом разнесении шва.
3. **Разделение состояний (`CANONICAL_REFERENCE` vs `ACTIVE_SPATIAL_STATE`):**  
   Интегрировано в интерфейс аналитической консоли.
4. **Персистентность и адаптивность (`localStorage` + mobile UI):**  
   Проверено сборкой и тестами макетов рабочего пространства.
