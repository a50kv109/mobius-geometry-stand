# Статус верификации и проверок (`VERIFICATION_STATUS`)

**Дата аудита:** 16 декабря 2026  
**Базовая контрольная сумма замороженного ядра (`src/math/*`, `src/developable/*`, `src/cutting/*`):**  
`a9a454f5033598a46f0b45c56478baefd1bfbeb75ecfb3d7997f0c7053c97087`

---

## 1. Сводка автоматических тестовых наборов

Все проверки запущены непосредственно перед фиксацией документации 16.12.2026:

| Набор проверок | Команда запуска | Кол-во | Результат | Что покрывает |
|---|---|---|---|---|
| **TypeScript Check** | `npm run lint` (`tsc --noEmit`) | — | **PASS (0 ошибок)** | Строгая типизация, брендированные ID |
| **Production Build** | `npm run build` (`vite build`) | — | **PASS** | Бандл React + Three.js + Tailwind v4 |
| **Юнит-тесты ядра (`src/math`)** | `npx tsx --test src/math/*.test.ts` | **19** (`5+4+4+6`) | **19/19 PASS** | R2.1 параметризация, пороги `2R`/`4R`, мутации, топология склейки |
| **Развёртываемые полосы (`src/developable`)** | `npx tsx --test src/developable/*.test.ts` | **10** | **10/10 PASS** | Пресеты D1–D6, интегратор репера, проверка развёртываемости |
| **Stage C1.1 (`src/cutting`)** | `npx tsx src/cutting/testC1.ts` | **4 сценария** | **4/4 PASS** | `MaterialAddress`, квантизация, симплициальные карты, оракул `inverseMap` |
| **MMGV (`src/mmgv`)** | `npx tsx --test src/mmgv/*.test.ts` | **38** (`8+8+8+9+5`) | **38/38 PASS** | Provenance, Material/Spatial каналы, Bus, SeamAudit, VisualBundle |
| **UI-утилиты (`src/utils`)** | `npx tsx --test src/utils/*.test.ts` | **9** (`6+3`) | **9/9 PASS** | Профили сечений, сравнение состояний, `workspaceLayout` |
| **Итого `tsx --test`** | `npx tsx --test src/**/*.test.ts` | **76** | **76/76 PASS** | — |
| **Golden Tests (`GT-01..GT-14`)** | `runGoldenTests(DEFAULT_PARAMS)` | **14** | **14/14 PASSED** | Канонические инварианты, квадратуры, голономия, дискр. сходимость |
| **Playwright E2E (Headless Chromium)** | `playwright-cli` (`http://localhost:3000`) | **5 сценариев** | **PASS (0 console errors)** | Пресеты, `INTENTIONAL_CUT`, `radial_pull`, выбор 3D→Инспектор, Focus 3D + Resize |

---

## 2. Статус проверок `GT-01..GT-14` и их Provenance-аудит (`Stage 1.1`)

Принцип MMGV: **успех вычислительного теста (`VerificationStatus = PASSED`) никогда не отождествляется с доказанной независимостью (`IndependenceVerdict`)**. Аудит `auditProvenanceRegistry(createCanonicalGTProvenanceEntries(gts), gts)` подтверждает `allAlignedWithGoldenTests: true` при следующем реальном распределении степеней независимости:

| ID | Название проверки | `testScope` | Статус A (`VerificationStatus`) | Статус B (`IndependenceVerdict`) | Причина классификации независимости |
|---|---|---|---|---|---|
| `GT-01` | Parametric Domain & Input Validation | `ACTIVE_CONFIG` | `PASSED` | `SELF_CONSISTENCY` | Валидация домена и ограниченности внутри `mobius.ts` |
| `GT-02` | Surface Regularity (Jacobian > eps) | `ACTIVE_CONFIG` | `PASSED` | `SELF_CONSISTENCY` | Проверка невырожденности I формы на сетке $48\times 13$ |
| `GT-03` | Analytical Derivatives vs Central FD | `ACTIVE_CONFIG` | `PASSED` | `PARTIAL` | Независимые конечные разности используют общую точку `evaluateMobiusPosition` (`sharedObjectRootNodes`) |
| `GT-04` | Fundamental Forms & Principal Relations | `ACTIVE_CONFIG` | `PASSED` | `SELF_CONSISTENCY` | Проверка алгебраических тождеств форм $I, II$, Кэлевых соотношений |
| `GT-05` | Gauss-Legendre Area Reference (NT-05) | `HYBRID` | `PASSED` | `SELF_CONSISTENCY` | Сравнение $32\times 32$ GL с фиксированным эталоном `NT05_REFERENCE_AREA` |
| `GT-06` | Centerline Curvatures $K(u,0)$ & $H(u,0)$ | `ACTIVE_CONFIG` | `PASSED` | `PROVEN_INDEPENDENT` | Независимая закрытая аналитическая формула на центральной линии против общего вычислителя метрик |
| `GT-07` | Seam Glue Continuity & State Thresholds | `HYBRID` | `PASSED` | `SELF_CONSISTENCY` | Невязка шва $r(0,v)=r(2\pi,-v)$ и проверка порогов $W=2R, 4R$ |
| `GT-08` | Quotient Topology & Non-Orientability | `ACTIVE_CONFIG` | `PASSED` | `SELF_CONSISTENCY` | Индексы комплекса $(b=1, \omega=1, \chi=0)$ |
| `GT-09` | Inverse Map & 9-Param Identity Integrity | `ACTIVE_CONFIG` | `PASSED` | `SELF_CONSISTENCY` | Обратимость $r \to (u,v)$ и хэш 9 параметров |
| `GT-10` | Bending Energy GL Quadrature Convergence | `ACTIVE_CONFIG` | `PASSED` | `SELF_CONSISTENCY` | Сходимость энергии Уильмора $32\times 32 \to 64\times 64$ GL |
| `GT-11` | Twist Isolation, `NOT_EVALUATED` & $\beta_1$ Guard | `STAND_INVARIANT` | `PASSED` | `SELF_CONSISTENCY` | Инвариантность изоляционных гвардов стенда |
| `GT-12` | Frame Holonomy, Parallel Transport & 720° Test | `ACTIVE_CONFIG` | `PASSED` | `PARTIAL` | Независимый интегратор переноса опирается на единое поле метрики `mobius.ts` |
| `GT-13` | Discrete Geometry & Mismatch Cross-Check | `ACTIVE_CONFIG` | `PASSED` | `PARTIAL` | Независимый дискретный метод (дефект угла / котангенс) сэмплирован на общей сетке `evaluateMobiusPosition` |
| `GT-14` | Surface Area Cross-Check (Discrete vs GL vs Simpson) | `ACTIVE_CONFIG` | `PASSED` | `PARTIAL` | Три метода площади (`ΣA_T`, `GL 32×32`, `Simpson 2D`) разделяют базовую параметризацию `evaluateMobiusPosition` |

Итог по реестру: **`PROVEN_INDEPENDENT`: 1 (`GT-06`), `PARTIAL`: 4 (`GT-03, GT-12, GT-13, GT-14`), `SELF_CONSISTENCY`: 9 (`GT-01,02,04,05,07..11`), `PSEUDO_INDEPENDENT`: 0, `UNKNOWN`: 0**.

---

## 3. Честные границы проверяемых утверждений (Что тесты НЕ доказывают)

1. **Единичные тесты ядра и MMGV не заменяют формального аналитического доказательства** — для `VERIFIED-NUM` утверждений проверяется точность в пределах заданных сеток/допусков (`1e-10`..`1e-5`), а не символьная эквивалентность во всех точках $\mathbb{R}^2$.
2. **Изометрический изгиб в `MaterialChannel` проверен программно на открытой цилиндрической полосе (`24×4`)**, где дискретный хордовый остаток CST составил `4.568e-4` ($O(h^2)$) при $\max \Delta n = 2.4609$ рад; в интерактивном UI пока отсутствует отдельная кнопка чистого изометрического изгиба.
3. **Разрез шва (`INTENTIONAL_CUT`) проверяет сохранение материальных длин вдоль самого разреза (`~4.4e-16..6.7e-16`) и тождественность `MaterialNodeID` на обеих сторонах**, но используемый для наглядной визуализации в `visualGeometry.ts` сдвиг `seamOpeningOffsetR3` только вершин `i = nu` физически растягивает граничный столбец треугольников `i = nu - 1` (`48` граней с ненулевым $\|E\|_F$).
4. **Headless WebGL (SwiftShader) проверяет DOM-интеграцию, отсутствие runtime-исключений, размеры `canvas` и синхронизацию состояния**, но цветовая передача на физическом GPU и интерактивное перетаскивание орбитальной камеры человеком требуют визуального осмотра.
