# Контракты модулей и интерфейсы (`MODULE_CONTRACTS`)

**Дата фиксации:** 16 декабря 2026  
**Назначение:** Фиксация границ ответственности, экспортируемых контрактов, брендированных идентификаторов и зависимостей по каждому каталогу проекта.

---

## 1. Общие типы и брендированные идентификаторы

### `src/types.ts` (Заморожен)
Содержит фундаментальные типы стенда, общие для ядра и UI:
- **Параметры:** `MobiusParams` (`R, W, scaleX, scaleY, scaleZ, nu, nv, n, twistOffset`), `Point2D`, `Point3D`.
- **Статусы и теги:** `InputValidationStatus`, `MeshValidationStatus`, `GeometryState`, `NumericalCondition`, `TopologyConformance`, `EpistemicTag` (`'PROVEN' | 'VERIFIED-NUM' | 'EXPERIMENTAL' | 'OPEN-QUESTION'`).
- **Агрегаты:** `MobiusCanonicalState`, `GoldenTestResult` (`testScope`: `'ACTIVE_CONFIG' | 'STAND_INVARIANT' | 'HYBRID'`), `GeometryPassport` (`digestStatus`: `'COMPUTED' | 'UNAVAILABLE'`).

### `src/mmgv/types.ts`
Вводит строго разделённые брендированные типы (`__mmgvBrand`), исключающие случайную подмену идентификаторов между представлениями на уровне TypeScript:
- `MaterialNodeId`, `MaterialEdgeId`, `MaterialFaceId`
- `SpatialVertexId`
- `MeshVertexId`, `MeshFaceId`, `MeshEdgeId`
- `AnalyticalPointAddress` (`kind: 'AnalyticalPointAddress'`, `semanticId`, `configurationId`, `u, v, params`)
- `VerificationProvenance`, `ProvenanceAuditResult`, `ProvenanceRegistryReport`
- `BusResolutionResult<T>` (`precision`: `'EXACT' | 'APPROXIMATE' | 'NOT_RESOLVED'`, `status`: `'RESOLVED' | 'AMBIGUOUS_MULTI_TARGET' | 'NOT_FOUND' | 'INCONSISTENT' | 'OUT_OF_DOMAIN'`)

---

## 2. Контракты каталогов ядра (Заморожены)

| Каталог / Модуль | Ключевые экспортируемые контракты | Ответственность | Зависимости |
|---|---|---|---|
| `src/math/mobius.ts` | `evaluateMobiusPosition`, `evaluateMobiusDerivatives`, `computeLocalMetrics`, `validateInputs`, `classifyGeometryState` | Каноническая параметризация R2.1, формы $I, II$, $K, H$, пороги $W=2R$ и $W=4R$ | `src/types.ts` |
| `src/math/quadrature.ts` | `computeGaussLegendreArea`, `computeGaussLegendreBendingEnergy`, `computeSimpsonArea`, `NT05_REFERENCE_AREA` | Численное интегрирование ($32\times 32$, $64\times 64$ GL, Симпсон 2D) | `src/math/mobius.ts` |
| `src/math/topology.ts` | `buildQuotientMesh`, `inspectMeshTopology`, `buildGlueMap`, `validateGridParams` | Фактор-триангуляция Мёбиуса $(0,v)\sim(2\pi,-v)$, $b=1, \omega=1, \chi=0$, `GlueMap` | `src/math/mobius.ts` |
| `src/math/holonomy.ts` | `analyzeMobiusHolonomy`, `evaluateCurveHolonomy`, `createMobiusSurfaceEvaluator`, `SeamGluingSpec` | Параллельный перенос Леви-Чивиты, поворот $2\pi$ vs $4\pi$ ($720^\circ$), контраст с цилиндром | `src/math/mobius.ts` |
| `src/math/discreteGeometry.ts` & `crossVerification.ts` | `computeDiscreteGeometry`, `crossVerifyDiscreteVsAnalytical` | Дискретный дефект угла $K$, котангенс-нормаль $|H|$, Гаусс-Бонне $\sum K = 2\pi\chi$ | `src/math/topology.ts`, `mobius.ts` |
| `src/math/inverseMap.ts` | `solveLocalInverseMap`, `findPreimageSet` | Обратное отображение $\mathbb{R}^3 \to (u, v)$ | `src/math/mobius.ts` |
| `src/math/canonicalState.ts` | `buildCanonicalState`, `buildGeometryPassport`, `buildSemanticId`, `buildConfigurationId`, `computeSha256Hex` | Единственный источник канонического состояния и JSON-паспорта | `src/math/*` |
| `src/math/verification.ts` | `runGoldenTests(params)` | Аутентичная верификация `GT-01..GT-14` без заглушек | `src/math/*` |
| `src/developable/*` | `createDevelopablePreset`, `integrateDevelopableFrame`, `verifyDevelopableStrip` | Специализированный модуль развёртываемых линейчатых полос | `src/types.ts` |
| `src/cutting/*` | `canonicalizePoint`, `isSameMaterialPoint`, `MobiusSeamGlueTable`, `MaterialAddress`, `SimplicialChart` | Материальная идентичность точек независимо от склейки и разбиений сетки | `src/math/topology.ts` |

---

## 3. Контракты слоя MMGV (`src/mmgv/`)

### `src/mmgv/provenanceRegistry.ts`
- **Контракт:**
  - `deriveVerificationStatus(rawStatus)` → **Статус A** (`VerificationStatus`: `'PASSED' | 'FAILED' | 'PENDING' | 'INVALID_DOMAIN'`)
  - `auditProvenanceEntry(...)` → **Статус B** (`IndependenceVerdict`: `'PROVEN_INDEPENDENT' | 'PARTIAL' | 'SELF_CONSISTENCY' | 'UNKNOWN' | 'PSEUDO_INDEPENDENT'`)
  - `detectDependencyCycles(entries)` — DFS-поиск циклов в `dependsOn`
  - `auditProvenanceRegistry(entries, goldenResults?)` — полный аудит с выравниванием допусков с `GT-01..GT-14`
  - `createCanonicalGTProvenanceEntries(goldenResults?)` — паспорта всех 14 тестов `GT-01..GT-14`
- **Инвариант:** Названия модулей не дают независимости; успешный `PASSED` не маскирует `PSEUDO_INDEPENDENT` или `SELF_CONSISTENCY`.

### `src/mmgv/materialSpatialMetrics.ts`
- **Контракт:**
  - `buildMaterialReferenceFromMesh(positions, faces, options?)` & `buildMaterialReferenceFromMobiusParams(params)` → `MaterialReferenceModel`
  - `computeMaterialChannelMetrics(reference, spatialPositions)` → `MaterialChannelReport` (CST градиент деформации $F$, $C = F^T F$, тензор Грина–Лагранжа $E = \frac{1}{2}(C-I)$, $\|E\|_F$, $J = A/A_0$, относительные деформации рёбер $\varepsilon_e$, главные деформации $\lambda_1, \lambda_2$)
  - `computeSpatialChannelMetrics(spatialPositions, faces, options?)` → `SpatialChannelReport` (пространственные нормали, отклонение нормалей $\Delta n$, двугранные углы рёбер, `discreteGeometry`)
- **Инвариант:** Каналы разделены; чистое изометрическое движение/изгиб оставляет `MaterialChannel` в нуле (допуск $O(h^2)$ хордовой дискретизации), но фиксируется в `SpatialChannel`.

### `src/mmgv/representationBus.ts`
- **Контракт:**
  - Класс `GeometryRepresentationBus`:
    - Регистрация: `registerAnalyticalRepresentation`, `registerMaterialRepresentation`, `registerSpatialRepresentation`, `registerDiscreteMeshRepresentation`, `bindMaterialSpatialDiscrete`
    - Разрешение: `resolveAnalyticalPoint`, `resolveMaterialPoint`, `resolveSpatialPoint`, `resolveDiscreteFace`, `resolveMaterialNodeFromSpatial`, `resolveMaterialNodeFromMesh`, `getNeighborFaces`, `buildElementInspectorPassport`, `validateRepresentationConsistency`
  - Фабрики: `createMobiusRepresentationBus(params, spatialPositions?)` и `createSplitSeamMobiusRepresentationBus(params, options?)`
- **Инвариант:** Для `INTENTIONAL_CUT` один `MaterialNodeId` на шве разрешается в `N > 1` `SpatialVertexBinding` со статусом `AMBIGUOUS_MULTI_TARGET` (требуется явный `sideTag`).

### `src/mmgv/seamAudit.ts`
- **Контракт:** `auditMobiusSeam(input: SeamAuditInput) => SeamAuditReport`
- **5 групп проверок:**
  1. `materialIdentity` (инволюция шва $v \mapsto -v$, совпадение `MaterialNodeID` и `MaterialAddress`)
  2. `spatialPosition` (`maxPositionGap`, отличие `CLOSED_SEAM` от `INTENTIONAL_CUT`)
  3. `materialMetric` (невязка длин рёбер и площадей на обеих сторонах шва)
  4. `discreteElements` (валидность смежных граней, отсутствие дублей/висячих ссылок)
  5. `orientationAndGeometry` (ожидаемый разворот нормали $n(0,v) \cdot n(2\pi,-v) = -1$ для нечётного $n$, невырожденность)

### `src/mmgv/visualGeometry.ts` & `src/mmgv/visualLabels.ts`
- **Контракт:**
  - `buildVisualGeometryBundle(params, spatialTestMode)` → `VisualGeometryBundle` (позиции, нормали, UV, `regularEdgePositions`, `seamEdgePositions`, `faceMaterialIds`, `faceMeshIds`, `bus`, `seamAudit`)
  - `computeVisualFaceColors(bundle, colorMode)` → `VisualColorBufferResult` (`values`, `colors`, `legend` с флагом `isUniformZero`)
  - `getFaceRenderHighlight(bundle, faceIndex)` → `VisualFaceHighlight` (подсветка грани, до 3 соседей, локальный базис $t_1, t_2, n$, полный `ElementInspectorPassport`)
  - `resolvePointToFaceIndex(bundle, u, v)` — детерминированный поиск треугольника по $(u, v)$

---

## 4. Контракты UI и рабочего пространства (`src/components/`, `src/utils/`)

| Модуль | Ответственность и контракт |
|---|---|
| `src/utils/workspaceLayout.ts` | Режимы `compact` (`< 1200px`), `desktop` (`>= 1200px`), `fullscreen`; ограничения `clampRailWidth` (`260..420px`), `clampConsoleHeight` (`170..520px`), `computeWorkspaceSplitGeometry` |
| `src/utils/geometryCompare.ts` | Построение сечений `buildSliceProfile`, дельта `compareCanonicalStates`, курсор графиков сечений, `formatFixedNoNegZero` |
| `src/App.tsx` | Единый state-координатор: параметры, история `Undo/Redo`, `VisualSettingsState`, `selectedPoint`/`selectedFaceIndex`, ресайз-драги, переключение `Focus 3D` и `Fullscreen` |
| `src/components/Navbar.tsx` | Шапка стенда, кнопки `Toggle Rail`, `Undo/Redo`, `Passport`, `Specs`, `Focus 3D`, `Fullscreen`, переключатель `RU/EN/UK`, 5 ортогональных бейджей |
| `src/components/ParameterRail.tsx` | Пресеты (6 канонических + 2 экспериментальных), ползунки с порогами `2R`/`4R`, цветовые карты 3 каналов, оверлеи и курсор сечений |
| `src/components/View3D.tsx` | Three.js сцена на буферах `VisualGeometryBundle` (без дублирования геометрии), 5 режимов сетки, легенда, контрольная панель сцены, док `ParameterSpace2D`, синхронный рендер при ресайзе |
| `src/components/ParameterSpace2D.tsx` | 2D-атлас $(u,v) \in [0,2\pi]\times[-1,1]$ с отображением `VisualColorBufferResult`, активной грани, соседей и свёрнутого/развёрнутого режима |
| `src/components/AnalysisConsole.tsx` | Нижняя ресайзируемая консоль с 9 вкладками (`geometry`, `curvature`, `topology`, `holonomy`, `sections`, `discrete`, `inspector`, `verification`, `passport`) |
| `src/components/ElementInspectorPanel.tsx` | Отображение `ElementInspectorPassport` и `SeamAuditReport` с переходом к смежным треугольникам без пересчётов в UI |
| `src/components/VerificationPanel.tsx` | Рендер и перезапуск `GT-01..GT-14` с `testScope` и `epistemicTag` |
| `src/components/PassportModal.tsx` & `DocumentationModal.tsx` | Модальный экспорт JSON `GeometryPassport` (SHA-256) и справочная спецификация |
