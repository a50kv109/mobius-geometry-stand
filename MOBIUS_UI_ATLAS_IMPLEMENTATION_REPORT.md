# Möbius Geometry Stand — UI/UX Redesign, Atlas Patterns & Multilingual (`EN | RU | UK`) Implementation Report

## 1. Изменённые и добавленные файлы

### Новые файлы
- **`src/locales/types.ts`** — строгая TypeScript-схема словаря локализации (`LocaleCode = 'en' | 'ru' | 'uk'`, `TranslationDictionary`), охватывающая все элементы UI, ортогональные статусы, пресеты (`MOBIUS_PRESETS`, `EXPERIMENTAL_PRESETS`), Golden Tests (`GT-01`..`GT-14`), документацию и паспорт.
- **`src/locales/ru.ts`, `src/locales/en.ts`, `src/locales/uk.ts`** — полные словари на русском (язык по умолчанию), английском и украинском языках с корректной дифференциально-геометрической и топологической терминологией (без заглушек и пустых строк).
- **`src/locales/index.ts`** — чистый реестр словарей, проверка кодов локалей, хранение выбора в `localStorage` (`mobius-stand-lang`) и шаблонизатор `formatTemplate`.
- **`src/locales/i18n.tsx`** — React Context (`I18nProvider`) и хук `useI18n()`, синхронизирующий `document.documentElement.lang` и обеспечивающий мгновенное переключение языка без перезагрузки страницы.
- **`src/locales/i18n.test.ts`** — автоматические unit-тесты на идентичность структуры ключей между `en`, `ru`, `uk`, отсутствие пустых строк и полное покрытие всех пресетов и тестов `GT-01..GT-14`.
- **`src/components/ParameterRail.tsx`** — левая панель управления параметрами и пресетами (постоянно доступная рядом с 3D-сценой).
- **`src/components/AnalysisConsole.tsx`** — нижняя сворачиваемая и масштабируемая 8-вкладочная аналитическая консоль (`Geometry`, `Curvature`, `Topology`, `Holonomy`, `Sections`, `Discrete Geometry`, `Verification`, `Passport`).
- **`src/utils/geometryCompare.ts` & `src/utils/geometryCompare.test.ts`** — изолированные от React вспомогательные функции построения профилей сечений (`buildSliceProfile` на базе `computeLocalMetrics`) и сравнения эталонного и активного канонических состояний (`compareCanonicalStates`).

### Обновлённые UI/конфигурационные файлы
- **`index.html`** — подключение шрифтов `IBM Plex Sans` и `IBM Plex Mono` с полной поддержкой латиницы и кириллицы (включая украинские `і`, `ї`, `є`, `ґ`), `lang="ru"` по умолчанию.
- **`src/index.css`** — цветовые токены разделения сцены и консоли (`#070a10` / `#0d121b` / `#121926`), `tabular-nums` для числовых показаний, стилизация ползунков и скроллбаров.
- **`src/main.tsx`** — обёртка `<I18nProvider>` вокруг корневого `<App />`.
- **`src/App.tsx`** — трёхзонная сплит-компоновка с перетаскиваемыми и клавиатурно-управляемыми разделителями (`railWidth`, `consoleHeight`), адаптивный drawer для мобильных экранов, единое каноническое состояние `buildCanonicalState(params)` и стек истории Undo/Redo.
- **`src/components/Navbar.tsx`** — единая верхняя инженерная панель с активной сводкой параметров (`R / W / n / Nu×Nv`), матрицей 5 ортогональных статусов (`Input`, `Mesh`, `Geometry`, `Cond`, `Topology`), глобальным переключателем `RU | EN | UK`, изолированной кнопкой сброса `Restore n = 1`, Undo/Redo, кнопками `Passport` и `Specs`.
- **`src/components/View3D.tsx`** — центральная WebGL-сцена с изолированным управлением камерой (`Iso`, `Top`, `Front`, `Reset View`), обработкой `webglcontextlost`/`webglcontextrestored`, 3D-отображением кривой активного сечения (`sliceConfig`), сворачиваемой/разворачиваемой 2D-картой `ParameterSpace2D` и телеметрией выбранной точки `(u, v, K, |H|)`.
- **`src/components/ParameterSpace2D.tsx`** — локализованная 2D-карта атласа с тепловой картой кривизн, швами `(0, v) ~ (2π, -v)`, антиподальным маркером-близнецом и линией активного сечения.
- **`src/components/VerificationPanel.tsx`, `src/components/PassportModal.tsx`, `src/components/DocumentationModal.tsx`** — полная локализация при сохранении машинных идентификаторов (`GT-01..GT-14`, `ACTIVE_CONFIG`, `HYBRID`, `STAND_INVARIANT`, `PROVEN`, `VERIFIED-NUM`, `OPEN-QUESTION`) и реального SHA-256.

### Удалённые устаревшие компоненты
- `src/components/AnalysisPanel.tsx` и `src/components/PresetsPanel.tsx` (полностью заменены на `AnalysisConsole.tsx` и `ParameterRail.tsx`, не оставлено «мёртвого» кода).

---

## 2. Архитектура макета и навигации

Реализован **Three-Zone Split Console Layout**:
1. **Top Bar (`Navbar`)**: бренд, краткий числовой срез конфигурации, 5 ортогональных статусов диагностики, Undo/Redo, модальные окна паспорта и спецификации, переключатель языка `RU | EN | UK` и кнопка возврата к `n = 1` (появляется только в экспериментальном режиме).
2. **Left Parameter Rail (`ParameterRail`)**: 6 канонических MVP-пресетов (`n = 1`), изолированный блок экспериментальных пресетов (`n = 3, 5`), пошаговые слайдеры с кнопками `-`/`+`, переключением точности шага (`1× / 0.1×`), визуальными маркерами критических границ `W = 2R` и `W = 4R` и кнопками быстрого перехода на порог, цветовые карты поверхности, слои (`Wireframe`, `Normals`, `Axis`) и управление курсором сечения (`u = const` / `v = const`).
3. **Center Stage (`View3D`)**: главный фокусный элемент экрана с 3D-поверхностью, независимой камерой и пристыкованным компактным 2D-атласом с возможностью развернуть его поверх сцены.
4. **Bottom Analytical Console (`AnalysisConsole`)**: сворачиваемая панель с 8 вкладками (`Geometry` + таблица сравнения *Эталон vs Активная*, `Curvature`, `Topology`, `Holonomy`, `Sections` с SVG-профилями `z`, `K`, `|H|`, `Discrete Geometry`, `Verification`, `Passport`). На экранах `<1024px` левая панель открывается полноэкранным drawer, а блоки выстраиваются вертикально.

---

## 3. Применённые паттерны Atlas Engineering Patterns (честный учёт статусов)

| Паттерн Atlas | Статус в Atlas | Как применён в интерфейсе |
|---|---|---|
| `prim-split-console-layout` | `INDEPENDENTLY_VERIFIED` | Трёхзонная компоновка (левая панель параметров, центральная 3D-сцена, нижняя аналитическая консоль) с разделением яркости фона (`#070a10` / `#0d121b`). |
| `pat-adjustable-split-workspace` | `IMPLEMENTED` / `TESTED` | Перетаскиваемые и клавиатурно-управляемые разделители ширины левой панели (`270–440 px`) и высоты нижней консоли (`180–520 px` + кнопка сворачивания). |
| `prim-stepper-scrubber` | `TESTED` | Ограниченные ползунки с кнопками `-`/`+`, переключателем шага `1×/0.1×` и визуальными рисками `2R` и `4R` под шириной `W`. |
| `prim-state-annunciator-matrix` | `INDEPENDENTLY_VERIFIED` | Матрица ортогональных статусов в шапке с контрастными иконками и текстом, фиксированной позицией и изоляцией кнопки сброса `Restore n = 1`. |
| `pat-decoupled-view-transform` | `INDEPENDENTLY_VERIFIED` | Кнопки камеры (`Iso`, `Top`, `Front`, `Reset View`) в `View3D` не затрагивают `MobiusParams` и историю Undo/Redo. |
| `pat-reference-experiment-dual-workspace` & `pat-dual-state-representation` | `IMPLEMENTED` | Вкладка `Geometry` содержит живую таблицу сравнения выбранного эталона (`buildCanonicalState(ref)`) и активной конфигурации (`ΔArea`, `ΔE_bend`, `Δmin J`, `Δdet(H)`, `State`). |
| `pat-experiment-history-state-restore` | `IMPLEMENTED` | Стек истории Undo/Redo поверх `MobiusParams`. |
| `pat-epistemic-status-labeling` | `IMPLEMENTED` | Сохранение меток `PROVEN`, `VERIFIED-NUM`, `OPEN-QUESTION`, `DESIGN-DECISION`; в спецификации прямо зафиксировано, что шаблоны уровня `cfg-geometry-research-lab-view` и `prim-inline-schematic-selector` в Atlas остаются в статусе `PROPOSED`. |

---

## 4. Механизм локализации (`EN | RU | UK`)

- Язык по умолчанию: **`ru`**, хранение выбора в `localStorage` (`mobius-stand-lang`).
- Все переводы централизованы в `src/locales/{ru,en,uk}.ts` со строгой проверкой типов через `TranslationDictionary`.
- При переключении `RU | EN | UK` мгновенно обновляются все заголовки, вкладки, описания пресетов, названия и описания Golden Tests (`GT-01..GT-14`), статусные подсказки, модальные окна `Passport` и `Specs`, а также `document.documentElement.lang`.
- Математические символы (`R`, `W`, `K`, `|H|`, `χ`, `β₁`, `ω`, `Δθ_LC`), машинные статусы (`VALID`, `AXIS_TOUCH`, `CONFORMS_MOBIUS`), идентификаторы `GT-01..GT-14`, `SemanticId` и эпистемические теги (`PROVEN`, `VERIFIED-NUM`) оставлены без перевода.

---

## 5. Проверка целостности математического ядра R2.1 (SHA-256 Proof)

Ни один файл в каталоге `src/math/` не модифицировался. Контрольные суммы `sha256sum src/math/*.ts` до начала работ по UI и после завершения идентичны побайтово:
- `src/math/canonicalState.ts`: `1fc7b2cc389a927bd2c94de5941bf53b7a5211d29da244f16eff80cfbfaef1c7`
- `src/math/crossVerification.ts`: `e0c4e70d6a680a2c84acc5763d866239866821799889336ebf4e25831d9d4890`
- `src/math/discreteGeometry.ts`: `67d4330b9e7ea63be27bcd8e6e51131ef380108c78e4027f09f29d890b1a5260`
- `src/math/holonomy.ts`: `df8d5fc9406184b751a15f4dc7d1d248437baa6e95f12f5c737d7b677c84daad`
- `src/math/inverseMap.ts`: `4f2ebafe3125f55ce21977685e544de2ff6e528f4e5ddc9cc1f0eea3824624bc`
- `src/math/mesh.ts`: `bca8dd02e0ad7b9734e75623c9e6e2eda119a302f5e5d338e9fd3a73e1b29ae8`
- `src/math/mobius.ts`: `a54d869c345801a8273cbadbb363b85c1f7506d4fae552c9252d325d941f3e64`
- `src/math/presets.ts`: `e43e3db3764de9cb9f0c2547b626d89e4d53bd6510f23957357e6a96c67e10ce`
- `src/math/quadrature.ts`: `adc6a1604276082d9f1a35426928e86402df713f32afd84341c215c3687a736a`
- `src/math/topology.ts`: `6063e540fcd105aeb5d05f1204f57c4e7debe323e63ed451f46ca862ada5471d`
- `src/math/verification.ts`: `f6a8553175886722a9166e9483b22324a401d5d44c14d952d14f7aacca11ac1b`

---

## 6. Результаты проверок (тесты, сборка, браузер)

- **Unit & Mutation Tests** (`npx --yes tsx --test src/math/*.test.ts src/locales/i18n.test.ts src/utils/geometryCompare.test.ts`): **26/26 passed** (19 тестов ядра R2.1 + мутационных проверок + 4 теста словарей `EN/RU/UK` + 3 теста сравнения/профилей сечений).
- **TypeScript & Production Build**: `tsc --noEmit` и `vite build` завершились без ошибок.
- **Playwright Chromium Verification**:
  - Проверены состояния по умолчанию (`RU`), переключение на `EN` (пресет `Axis Touch W = 2R`, вкладка `Sections` с SVG-профилями `z(v)`, `K`, `|H|`), переключение на `UK` (экспериментальный пресет `n = 3`, `GT-06 -> PENDING`, вкладка `Passport` с реальным SHA-256), кнопка `Restore n = 1`, независимость камеры (`Top` / `Iso` без изменения `MobiusParams`), сохранение языка после перезагрузки страницы и все 8 вкладок консоли.
  - Проверена адаптивная вёрстка на `1440×900` и `390×844`; ошибки/предупреждения в консоли браузера: **0**.

---

## 7. Ограничения и заметки на будущее

- Профили на вкладке `Sections` используют 65 аналитических узлов (`computeLocalMetrics`) и маркируются как выборочный профиль (`VERIFIED-NUM`), а не символьный алгебраический вывод.
- Сверхдлинные формульные строки `ConfigurationId` (например, 9 параметров подряд) в узких карточках используют `break-all` во избежание горизонтальной прокрутки.
- Вынесение общих шаблонов-индикаторов в будущие модули R2.2+ (`cfg-geometry-research-lab-view` и др.) остаётся открытым до стабилизации соответствующих записей в Atlas.
