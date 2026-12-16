# Контрольная точка проекта (`PROJECT_CHECKPOINT`)

**Проект:** Möbius Geometry Stand (`mobius-geometry-stand`)  
**Рубеж консолидации:** `MMG 2.4 — Integrated Geometry Stand`  
**Дата чекпоинта:** 16 декабря 2026  
**Статус рубежа:** Завершён, проверен и задокументирован без изменений замороженного математического ядра.

---

## 1. Выполненные этапы к текущей точке

| Этап | Суть и результат | Ключевые артефакты |
|---|---|---|
| **Core R2.1 + C1.1** | Замороженное аналитическое/дискретное ядро Мёбиуса, квадратуры GL/Simpson, голономия $2\pi/4\pi$, развёртываемые полосы, `MaterialAddress` (`sha256sum`: `a9a454f5...`) | `src/math/*`, `src/developable/*`, `src/cutting/*` |
| **Stage 1 & 1.1** | Реестр происхождения проверок `Provenance Registry` с разделением Статуса A (`VerificationStatus`) и Статуса B (`IndependenceVerdict`) и детектором циклов | `src/mmgv/provenanceRegistry.ts`, `src/mmgv/types.ts` |
| **Stage 2** | Вычислительный слой `Material / Spatial Metrics`: раздельный CST-тензор деформаций $E$ и пространственные метрики кривизны/нормалей | `src/mmgv/materialSpatialMetrics.ts` |
| **Stage 3** | Шина `GeometryRepresentationBus`: связь 4 представлений (`ANALYTICAL`, `MATERIAL`, `SPATIAL_R3`, `DISCRETE_MESH`), брендированные ID, `1:N` биндинги | `src/mmgv/representationBus.ts` |
| **Stage 4** | Аудит шва Мёбиуса (`CLOSED_SEAM` и `INTENTIONAL_CUT`) по 5 группам проверок | `src/mmgv/seamAudit.ts` |
| **Stage 5** | Прямая 3D/2D визуализация реальной геометрии MMGV: `VisualGeometryBundle`, 5 режимов сетки, 12 цветовых карт (3 разделённых канала), `ElementInspectorPanel` | `src/mmgv/visualGeometry.ts`, `View3D.tsx`, `ParameterSpace2D.tsx`, `ElementInspectorPanel.tsx` |
| **Workspace Refactor** | Адаптивная геометрия рабочего пространства (`Compact`, `Desktop >= 1200px`, `Fullscreen`, `Focus 3D`), синхронный WebGL-рендер при ресайзе | `src/utils/workspaceLayout.ts`, `src/App.tsx`, `src/components/Navbar.tsx` |
| **Consolidation Audit** | Сквозной интеграционный аудит (5 сценариев + Playwright + тесты) и 6 технических документов паспорта системы | `docs/architecture/*.md` |

---

## 2. Быстрый старт и воспроизводимые команды проверки

```bash
# 1. Установка зависимостей и запуск стенда (порт 3000)
npm install
npm run dev

# 2. Проверка типов TypeScript и production-сборка
npm run lint
npm run build

# 3. Полный прогон всех 76 юнит-тестов (ядро + developable + MMGV + layout/compare)
npx tsx --test src/math/*.test.ts src/developable/*.test.ts src/mmgv/*.test.ts src/utils/*.test.ts

# 4. Проверка Stage C1.1 (материальная адресация)
npx tsx src/cutting/testC1.ts

# 5. Контрольная сумма замороженного ядра
sha256sum src/math/* src/developable/* src/cutting/* | sha256sum
# Ожидается: a9a454f5033598a46f0b45c56478baefd1bfbeb75ecfb3d7997f0c7053c97087
```

---

## 3. Известные дефекты и ограничения (Классификация аудита)

| Серьёзность | Область | Описание и фактический статус |
|---|---|---|
| **CRITICAL** | — | Не выявлено |
| **HIGH** | — | Не выявлено |
| **MEDIUM** | UI-пресет изометрического изгиба | Движок `MaterialChannel`/`SpatialChannel` корректно отличает чистое изометрическое сгибание от растяжения (проверено в тестах и сценарии 2), но в UI-селекторе `SpatialTestDeformationMode` представлены только `canonical`, `radial_pull`, `shear_twist`, `intentional_cut` (**Частично реализовано**) |
| **LOW** | `intentional_cut` крайний столбец `i = nu - 1` | Сдвиг `seamOpeningOffsetR3` только для вершин `i = nu` сохраняет нулевое растяжение на рёбрах шва и на 5712 внутренних гранях, но вызывает локальный CST-стрейн на 48 треугольниках последнего столбца `i = nu - 1` |
| **LOW** | Вкладка `Дискретная геометрия` vs `spatialTestMode` | Вкладка `Дискретная геометрия` показывает каноническую сходимость `MobiusCanonicalState`; деформированные R3-кривизны (`radial_pull` / `shear_twist`) отображаются в 3D-сцене и во вкладке `Инспектор элемента` |
| **LOW** | Мобильные экраны `< 768px` | Плавающие контролы 3D-сцены скрываются на экранах `< 768px` (`hidden md:flex`), выбор карт остаётся в выдвижной панели `Параметры` |
| **LOW** | Персистентность настроек UI | Размеры панелей, `Focus 3D` и режимы визуализации хранятся в React-состоянии сессии без сохранения в `localStorage` |

---

## 4. Рекомендуемое направление следующего этапа (после чекпоинта)

1. Добавить в `SpatialTestDeformationMode` интерактивный режим **чистого изометрического изгиба** (например, изометрическая деформация без растяжения для наглядной демонстрации `||E||_F ≈ 0` при ненулевом $\Delta n$ прямо в 3D-интерфейсе).
2. При необходимости исследовательского анализа деформированных вложений в $\mathbb{R}^3$ вывести сводный отчёт `MaterialChannelReport` / `SpatialChannelReport` в отдельную секцию вкладки `Дискретная геометрия` (или экспорт JSON для `ElementInspectorPassport`).
3. Реализовать сохранение пользовательских предпочтений рабочего пространства (`railWidth`, `consoleHeight`, `displayMode`) в `localStorage` без затрагивания математического ядра.
