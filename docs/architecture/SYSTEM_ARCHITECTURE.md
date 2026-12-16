# Архитектура системы — Möbius Geometry Stand (`MMG 2.4 — Integrated Geometry Stand`)

**Дата фиксации:** 16 декабря 2026  
**Версия стенда:** `2.4.0-r2.1` (`package.json`)  
**Контрольный статус:** Консолидационный чекпоинт после этапов `Stage 1 → 1.1 → 2 → 3 → 4 → 5` и рефакторинга рабочего пространства (`Workspace Layout`)

---

## 1. Назначение и границы системы

**Möbius Geometry Stand** — исследовательская вычислительно-визуальная лаборатория для анализа дифференциальной геометрии, топологии факторизации, дискретной кривизны, материальных деформаций и шва склейки листа Мёбиуса в $\mathbb{R}^3$.

Система строго разделяет **четыре независимых геометрических представления** и **четыре архитектурных контура**, исключая смешивание математических эталонов с их визуализацией и не допуская дублирования формул в UI:

1. **Замороженное математическое ядро (`src/math/`, `src/developable/`, `src/cutting/`)** — каноническая аналитическая модель R2.1, квадратуры, голономия, обратное отображение, фактор-топология, развёртываемые полосы и адресация материала.
2. **Слой верификации и геометрических представлений MMGV (`src/mmgv/`)** — реестр происхождения проверок (`Provenance Registry`), разделённые каналы `Material` / `Spatial`, единая шина представлений (`GeometryRepresentationBus`), аудит шва Мёбиуса (`SeamAudit`) и адаптер визуальных буферов (`VisualGeometryBundle`).
3. **Интерактивный UI-стенд и WebGL-сцена (`src/components/`, `src/App.tsx`, `src/utils/`)** — управляющее рабочее пространство с 3D-сценой Three.js, синхронизированным 2D-атласом параметров, паспортом элемента и аналитической консолью.
4. **Локализация и контракты типов (`src/locales/`, `src/types.ts`)** — строгие перечисления состояний, брендированные типы и полная поддержка `RU` / `EN` / `UK`.

---

## 2. Обзорная схема архитектуры (Mermaid)

```mermaid
flowchart TB
    subgraph CORE["Замороженное математическое ядро (SHA-256 verified)"]
        M["src/math/*\nR2.1 Параметризация, метрики I/II,\nквадратуры GL/Simpson, голономия,\nдискретная геометрия, GT-01..GT-14"]
        D["src/developable/*\nЛинейчатые/развёртываемые\nповерхности (D1-D6)"]
        C["src/cutting/*\nMaterialAddress, CanonicalMaterialPoint,\nSimplicialChart, MobiusSeamGlueTable"]
    end

    subgraph MMGV["Слой MMGV (src/mmgv/)"]
        PR["provenanceRegistry.ts\nСтатус A (VerificationStatus)\nСтатус B (IndependenceVerdict)\nГраф зависимостей и циклы"]
        MS["materialSpatialMetrics.ts\nMaterial Channel (CST E, J, ε)\nSpatial Channel (Δn, θ_dihedral, K_disc)"]
        BUS["GeometryRepresentationBus\n4 представления:\nANALYTICAL | MATERIAL | SPATIAL_R3 | DISCRETE_MESH\n1:N split-seam биндинги"]
        SA["seamAudit.ts\n5 групп проверок шва\nCLOSED_SEAM | INTENTIONAL_CUT"]
        VG["visualGeometry.ts\nVisualGeometryBundle\nРазделённые цветовые каналы\nHighlight & Raycast Resolution"]
    end

    subgraph UI["Рабочее пространство (src/App.tsx + src/components/)"]
        WL["workspaceLayout.ts\nCompact | Desktop | Fullscreen | Focus 3D"]
        NAV["Navbar.tsx\n5 ортогональных индикаторов\nUndo/Redo, Паспорт, Док."]
        RAIL["ParameterRail.tsx\nПресеты, R/W/s/nu/nv/n,\nцветовые карты, курсор сечений"]
        V3D["View3D.tsx (Three.js)\n5 режимов сетки, шов, вершины,\nоси выбранного треугольника"]
        ATLAS["ParameterSpace2D.tsx\nСинхр. 2D-атлас (u,v)\nи выделенный треугольник"]
        CON["AnalysisConsole.tsx\n9 вкладок + ElementInspectorPanel\n+ VerificationPanel"]
    end

    M --> BUS
    C --> BUS
    M --> MS
    C --> MS
    MS --> BUS
    BUS --> SA
    PR --> BUS
    PR --> SA
    BUS --> VG
    SA --> VG

    VG --> V3D
    VG --> ATLAS
    VG --> CON
    M --> CON
    WL --> UI
    NAV --> UI
    RAIL --> V3D
```

---

## 3. Четыре геометрических представления (Representation Bus)

| Представление | Брендированные ID / Адрес | Источник | Ответственность |
|---|---|---|---|
| `ANALYTICAL` | `AnalyticalPointAddress`, `semanticId`, `configurationId` | `src/math/mobius.ts`, `canonicalState.ts` | Непрерывная поверхность $r(u,v)$, $r_u, r_v, r_{uu}, r_{uv}, r_{vv}$, формы $I, II$, $K, H$, якобиан |
| `MATERIAL` | `MaterialNodeId`, `MaterialEdgeId`, `MaterialFaceId`, `MaterialAddress` | `src/cutting/*`, `src/mmgv/materialSpatialMetrics.ts` | Неизменяемая идентичность материальных точек и кусочно-плоская эталонная метрика ($L_0, A_0$, CST-тензор $E$, $J$) |
| `SPATIAL_R3` | `SpatialVertexId`, `SpatialElementMetrics` | `src/mmgv/materialSpatialMetrics.ts` | Фактическое положение вершин в $\mathbb{R}^3$, нормали граней, двугранные углы, дискретные кривизны $K_{disc}, |H_{disc}|$ |
| `DISCRETE_MESH` | `MeshVertexId`, `MeshFaceId`, `MeshEdgeId` | `src/math/topology.ts`, `src/mmgv/representationBus.ts` | Симплициальная триангуляция, фактор-склейка $(0,v)\sim(2\pi,-v)$, смежность граней и граничные рёбра |

Ключевое свойство шины `GeometryRepresentationBus`: при смене вложения в $\mathbb{R}^3$ или при намеренном разрезе шва (`createSplitSeamMobiusRepresentationBus`) один `MaterialNodeId` на шве отображается в **1..N** пространственных вершин (`SpatialVertexBinding` с `sideTag`: `'seam-u0'` и `'seam-u2pi'`), сохраняя неизменность материальной адресации.

---

## 4. Изоляция математического ядра

В рамках консолидационного рубежа `MMG 2.4` подтверждена битовая неизменность замороженного ядра (`src/math/*`, `src/developable/*`, `src/cutting/*`):

- Контрольная сумма каталогов:  
  `sha256sum src/math/* src/developable/* src/cutting/* | sha256sum` = `a9a454f5033598a46f0b45c56478baefd1bfbeb75ecfb3d7997f0c7053c97087`
- Все 14 Golden Tests (`GT-01..GT-14`), 29 юнит-тестов ядра и 4 теста `Stage C1.1` выполняются без изменений эталонной математики.

---

## 5. Классификация состояния компонентов (честный аудит)

| Подсистема | Статус | Комментарий |
|---|---|---|
| Каноническое ядро R2.1 (`src/math/*`, `src/cutting/*`, `src/developable/*`) | **Реализовано и Проверено** | 29 unit-тестов + 4 теста C1.1 + `GT-01..GT-14` (`14/14 PASSED`) |
| Provenance Registry (`src/mmgv/provenanceRegistry.ts`) | **Реализовано и Проверено** | Разделение Статус A / Статус B, детектор циклов, 8 unit-тестов |
| Material / Spatial Metrics (`src/mmgv/materialSpatialMetrics.ts`) | **Реализовано и Проверено** | Полный CST-тензор, изометрический тест сгибания vs растяжения, 8 unit-тестов |
| Geometry Representation Bus (`src/mmgv/representationBus.ts`) | **Реализовано и Проверено** | Все 4 представления, 1:N split-seam биндинги, `ElementInspectorPassport`, 8 unit-тестов |
| Seam Audit (`src/mmgv/seamAudit.ts`) | **Реализовано и Проверено** | 5 групп проверок в `CLOSED_SEAM` и `INTENTIONAL_CUT`, 9 unit-тестов |
| Visual Geometry Bundle (`src/mmgv/visualGeometry.ts`) | **Реализовано и Проверено** | Прямая трансляция MMGV в Three.js, разделённые 3 цветовых канала, 5 unit-тестов |
| Тестовый UI-режим чистого изометрического изгиба | **Частично реализовано** | **Реализовано и Проверено** в движке `MaterialChannel`/`SpatialChannel`; **Не реализовано** в UI-селекторе `SpatialTestDeformationMode` (`canonical`, `radial_pull`, `shear_twist`, `intentional_cut`) |
| Интерактивное разделение вкладок `Discrete Geometry` для деформированных состояний R3 | **Частично реализовано** | Вкладка `Инспектор элемента` и 3D-карта `SPATIAL_R3` отражают выбранный `spatialTestMode`, тогда как вкладка `Дискретная геометрия` показывает каноническую сходимость из `MobiusCanonicalState` |
| Сохранение пользовательских настроек панели/сцены между перезагрузками (`localStorage`) | **Не реализовано** | Состояние панелей (`railWidth`, `consoleHeight`, `Focus 3D`, `visualSettings`) сохраняется в сессии и при ресайзе, но сбрасывается при перезагрузке страницы |
| Экспорт результатов MMGV (SeamAudit / ElementPassport) в JSON | **Известное ограничение** | Экспорт JSON поддерживается для глобального `GeometryPassport` (`PassportModal.tsx`); экспорт отдельного `ElementInspectorPassport` доступен через инспектор без отдельной кнопки скачивания |
