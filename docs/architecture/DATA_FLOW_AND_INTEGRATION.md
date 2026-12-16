# Потоки данных и интеграция модулей (`DATA_FLOW_AND_INTEGRATION`)

**Дата фиксации:** 16 декабря 2026  
**Объект анализа:** Сквозная интеграционная цепочка от параметров $R, W, s_x, s_y, s_z, n_u, n_v, n$ до 3D/2D рендера и консольных инспекторов.

---

## 1. Диаграмма сквозного потока данных (Mermaid)

```mermaid
flowchart LR
    P["MobiusParams\n(R, W, s_x, s_y, s_z, n_u, n_v, n)"]
    P --> CS["buildCanonicalState()\nsrc/math/canonicalState.ts"]
    P --> VGB["buildVisualGeometryBundle(params, spatialTestMode)\nsrc/mmgv/visualGeometry.ts"]

    subgraph BUS_FLOW["Внутренний конвейер MMGV"]
        direction TB
        REF["buildMaterialReferenceFromMobiusParams()\nЭталонная сетка + MaterialNodeId + MaterialAddress"]
        SPAT["generateSpatialTestPositions() или\ncreateSplitSeamMobiusRepresentationBus()"]
        MCH["computeMaterialChannelMetrics()\nCST F, C, E, ||E||_F, J, ε_edge"]
        SCH["computeSpatialChannelMetrics()\nR3 нормали, Δn, θ_dihedral, discreteGeometry"]
        RB["GeometryRepresentationBus\nANALYTICAL ↔ MATERIAL ↔ SPATIAL_R3 ↔ DISCRETE_MESH"]
        AUD["auditMobiusSeam()\nCLOSED_SEAM | INTENTIONAL_CUT"]

        REF --> MCH
        REF --> SCH
        SPAT --> MCH
        SPAT --> SCH
        REF --> RB
        SPAT --> RB
        MCH --> RB
        SCH --> RB
        RB --> AUD
    end

    VGB --> BUS_FLOW
    BUS_FLOW --> OUT["VisualGeometryBundle\npositions, normals, edges,\nseamAudit, bus, faceIds"]

    OUT --> COL["computeVisualFaceColors(bundle, colorMode)\nStrict Channel Separation"]
    OUT --> HI["getFaceRenderHighlight(bundle, selectedFaceIndex)\nTriangle + 3 Neighbors + Local Basis + Passport"]

    CS --> NAV["Navbar.tsx\n5 ортогональных индикаторов"]
    CS --> CON["AnalysisConsole.tsx\nГеометрия / Кривизны / Топология /\nГолономия / Сечения / Дискретная / Верификация / Паспорт"]
    OUT --> V3D["View3D.tsx (Three.js)"]
    COL --> V3D
    HI --> V3D
    OUT --> ATLAS["ParameterSpace2D.tsx (2D Canvas)"]
    COL --> ATLAS
    HI --> ATLAS
    HI --> INSP["ElementInspectorPanel.tsx\nElementInspectorPassport"]
```

---

## 2. Пошаговая декомпозиция интеграции

### Шаг 1. Параметры и каноническое состояние (`src/App.tsx` → `src/math/canonicalState.ts`)
- Пользователь изменяет `MobiusParams` в `ParameterRail.tsx` (через пресеты или степперы/слайдеры с поддержкой `Undo/Redo`).
- `App.tsx` мемоизированно вычисляет `canonicalState = buildCanonicalState(params)` и `testResults = runGoldenTests(params)`.
- `Navbar.tsx` отображает 5 ортогональных статусов: `inputValidation`, `meshValidation`, `geometryState`, `numericalCondition`, `topologyConformance`.

### Шаг 2. Сборка `VisualGeometryBundle` (`src/App.tsx` → `src/mmgv/visualGeometry.ts`)
- При `inputValidation === 'OK'` и `meshValidation === 'OK'` `App.tsx` вызывает `buildVisualGeometryBundle(params, visualSettings.spatialTestMode)`.
- Если `spatialTestMode === 'intentional_cut'`:
  - Вызывается `createSplitSeamMobiusRepresentationBus(params, { seamOpeningOffsetR3: { x: 0.24*W, y: -0.16*W, z: 0.22*W } })`.
  - В сетке создаётся `nu + 1` столбцов (`(nu+1)*(nv+1)` вершин); вершины шва `i = nu` привязаны к тем же `MaterialNodeId` (`u0_v{jMapped}`), но имеют отдельный `sideTag = 'seam-u2pi'` и `SpatialVertexId`.
  - Запускается `auditMobiusSeam({ bus, seamMode: 'INTENTIONAL_CUT' })`.
- Если `spatialTestMode` в `{'canonical', 'radial_pull', 'shear_twist'}`:
  - Строится замкнутая фактор-сетка через `createMobiusRepresentationBus(params, spatialPositions)`.
  - Запускается `auditMobiusSeam({ bus, seamMode: 'CLOSED_SEAM' })`.

### Шаг 3. Разделение цветовых каналов (`computeVisualFaceColors`)
Цветовая карта (`VisualColorMode`) строго маршрутизируется по трём изолированным каналам без смешивания:
- **`ANALYTICAL` (`gaussian`, `mean`, `u_param`, `v_param`)**: вычисляется из `computeLocalMetrics(uCent, vCent, params)` или координат $(u, v)$ ядра R2.1.
- **`MATERIAL` (`edge_strain`, `green_lagrange`, `area_ratio`, `shear_strain`)**: читается строго из `bus.getMaterialChannelReport()`. Для `canonical` включён флаг `legend.isUniformZero === true` (нейтрально-эталонный цвет `#2a6f90` и баннер `E ≡ 0, J ≡ 1`).
- **`SPATIAL_R3` (`discrete_gaussian`, `discrete_mean`, `normal_deviation`, `dihedral_angle`)**: читается строго из `bus.getSpatialChannelReport()` и встроенной `discreteGeometry`.

### Шаг 4. Синхронное выделение 3D ↔ 2D ↔ Инспектор (`resolvePointToFaceIndex` & `getFaceRenderHighlight`)
1. **Клик по 3D-поверхности (`View3D.tsx`)**: Three.js `Raycaster` возвращает `faceIndex` и `point` на меше → если режим не деформированный (`canonical`), $(u, v)$ уточняются через `solveLocalInverseMap`; иначе $(u, v)$ интерполируются по барицентрическим координатам `faceUVs[faceIndex]` → `App.tsx` обновляет `selectedPoint` и `selectedFaceIndex`.
2. **Клик по 2D-атласу (`ParameterSpace2D.tsx`)**: `onSelectPoint({ u, v })` → `App.tsx` вычисляет `resolvePointToFaceIndex(visualBundle, u, v)` (точный барицентрический перебор внутри целевой ячейки $(i,j)$) → обновляет `selectedFaceIndex`.
3. **Клик по соседней грани в `ElementInspectorPanel.tsx`**: `onSelectMaterialFaceId(neighborFaceId)` → разрешение через `bus` в `faceIndex` и центроид $(u, v)$.
4. **Единый паспорт (`getFaceRenderHighlight`)**: формирует подсветку целевого треугольника, `0..3` смежных треугольников (включая переход через шов при замкнутом шве!), локальный базис $(t_1, t_2, n_{\mathbb{R}^3})$ и полный `ElementInspectorPassport`.

---

## 3. Проверенные сквозные сценарии

| Сценарий | Механизм в коде | Проверка (16.12.2026) |
|---|---|---|
| **Сценарий 1:** Изменение `R` и `W` (`(2,1) → (3,1.6)` и Пресет 6 `W=0.80`) | `MobiusCanonicalState` + `VisualGeometryBundle` + `MaterialChannel` | **Проверено**: `semanticId` неизменен, `configurationId` обновляется, GL-площадь `12.599643 → 30.250356`, `validateRepresentationConsistency().isConsistent === true` |
| **Сценарий 2:** Изометрический изгиб без растяжения vs растяжение | `buildMaterialReferenceFromMesh` + `computeMaterialChannelMetrics` + `computeSpatialChannelMetrics` | **Проверено на уровне каналов**: сворачивание полосы `24×4` в дугу даёт `maxStrainF = 4.568e-4` ($O(h^2)$ хордовая поправка) при $\max \Delta n = 2.4609$ рад; **В UI — Частично реализовано** (нет отдельного пресета чистого изгиба в селекторе) |
| **Сценарий 3:** Разрез шва (`INTENTIONAL_CUT`) | `createSplitSeamMobiusRepresentationBus` + `auditMobiusSeam('INTENTIONAL_CUT')` | **Проверено программно и в Playwright**: 25 split-узлов (`nv+1`), 1:N биндинги, `maxPositionGap = 0.290..0.363`, `maxMaterialEdgeMismatch ~ 4.4e-16..6.7e-16`, бейдж `РАЗРЕЗ ШВА` (`PASSED`) |
| **Сценарий 4:** Выбор элемента (3D ↔ 2D ↔ Паспорт) | `resolvePointToFaceIndex` + `getFaceRenderHighlight` + `ElementInspectorPanel` | **Проверено программно и в Playwright**: клик по 3D-мешу выделяет `Face #2904` (в 2D-атласе `#2904`, `MaterialFaceID: mat-face::mobius-nu120-nv24::f2904::1512_1513_1537`, 3 соседа) с нулевым расхождением ID |
| **Сценарий 5:** Focus 3D + Resize Desktop ↔ Compact ↔ Desktop | `workspaceLayout.ts` + `ResizeObserver` + синхронный `renderer.render()` | **Проверено в Playwright**: плавный пересчёт canvas (`1440×768.5` Focus 3D → `1024×368.5` Compact → `1124×554.5` Desktop), выбранный элемент `#2904` не теряется, 0 console errors |

---

## 4. Известные особенности и ограничения потока данных

- **Поведение `intentional_cut` в полосе `i = nu - 1` (`Известное ограничение`):** В `createSplitSeamMobiusRepresentationBus` сдвиг `seamOpeningOffsetR3` применяется только к вершинам столбца `i === nu` (`seam-u2pi`), тогда как вершины `i = nu - 1` остаются в канонических координатах. В результате рёбра самого шва сохраняют материальную длину ($\Delta L \sim 10^{-16}$) и 5712 внутренних треугольников не деформированы ($E \equiv 0$), но 48 треугольников последнего столбца `i = nu - 1` испытывают локальное растяжение (при $W=1.0$ макс. $\|E\|_F \approx 8.23$, при $W=0.8$ макс. $\|E\|_F \approx 4.45$). Это корректное поведение текущего кинематического сдвига границы, а не глобальное изометрическое разворачивание.
- **Синхронизация `Discrete Geometry` вкладки с `spatialTestMode` (`Частично реализовано`):** Вкладка `Дискретная геометрия` в `AnalysisConsole.tsx` отображает `canonicalState.discreteBundle` (сходимость канонического R2.1 меша), тогда как деформированная R3-кривизна для `radial_pull` / `shear_twist` / `intentional_cut` отображается в 3D-сцене (цвета `SPATIAL_R3`) и во вкладке `Инспектор элемента`.
- **Отсутствие `twistOffset` вне TypeScript-контракта (`Известное ограничение`):** Передача неполного объекта `MobiusParams` без числового `twistOffset` приводит к `NaN` в `evaluateMobiusPosition`; внутри приложения гарантируется типом `MobiusParams` и функцией `validateInputs`.
