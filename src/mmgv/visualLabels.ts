/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { LocaleCode } from '../locales/types';
import type {
  MeshDisplayMode,
  SpatialTestDeformationMode,
  VisualColorChannel,
  VisualColorMode,
} from './visualGeometry';

export interface Stage5Labels {
  displayModesTitle: string;
  displayModes: Record<MeshDisplayMode, string>;
  colorGroups: Record<VisualColorChannel, string>;
  colorModes: Record<VisualColorMode, string>;
  spatialTestsTitle: string;
  spatialTests: Record<SpatialTestDeformationMode, string>;
  controls: {
    opacity: string;
    vertices: string;
    seam: string;
    localAxes: string;
    meshEdges: string;
    inspectElement: string;
    clearSelection: string;
    legendZeroRef: string;
    legendDeformed: string;
    seamStatusClosed: string;
    seamStatusCut: string;
    seamStatusFail: string;
    selectedFaceLabel: string;
    neighborsLabel: string;
    toggleParameters: string;
    collapseRail: string;
    expandRail: string;
    focus3dEnter: string;
    focus3dExit: string;
    fullscreenEnter: string;
    fullscreenExit: string;
    workspaceDesktop: string;
    workspaceCompact: string;
    workspaceFullscreen: string;
  };
  inspector: {
    tabLabel: string;
    title: string;
    subtitle: string;
    emptyTitle: string;
    emptyDesc: string;
    idsSection: string;
    materialFaceId: string;
    meshFaceId: string;
    boundaryFlag: string;
    interiorFlag: string;
    materialNodes: string;
    spatialVertices: string;
    edgesSection: string;
    edgeCol: string;
    refLenCol: string;
    curLenCol: string;
    strainCol: string;
    metricsSection: string;
    refArea: string;
    curArea: string;
    areaRatioJ: string;
    greenLagrangeNorm: string;
    principalStrains: string;
    maxShearGamma: string;
    spatialSection: string;
    faceNormal: string;
    normalDeviation: string;
    vertexCurvatureTitle: string;
    analyticalSection: string;
    canonicalCoords: string;
    materialUuid: string;
    neighborsSection: string;
    clickNeighborHint: string;
    seamAuditSection: string;
    seamModeLabel: string;
    seamStatusLabel: string;
    seamMaxGap: string;
    seamEdgeMismatch: string;
    provenanceSection: string;
  };
}

const RU_LABELS: Stage5Labels = {
  displayModesTitle: 'Режим сетки',
  displayModes: {
    smooth: 'Гладкая',
    wireframe: 'Каркас',
    surface_wireframe: 'Поверхн. + сетка',
    vertices: 'Вершины',
    triangular_mesh: 'Треуг. сетка',
  },
  colorGroups: {
    ANALYTICAL: 'Аналитика R2.1',
    MATERIAL: 'Материал. деформация',
    SPATIAL_R3: 'Пространств. геометрия R³',
  },
  colorModes: {
    gaussian: 'Гауссова K (анал.)',
    mean: 'Средняя |H| (анал.)',
    u_param: 'Параметр u [0, 2π]',
    v_param: 'Параметр v [-1, 1]',
    edge_strain: 'Растяж. рёбер ε',
    green_lagrange: 'Тензор ||E||_F',
    area_ratio: 'Площадь J = A/A₀',
    shear_strain: 'Сдвиг γ_max',
    discrete_gaussian: 'Дискр. K_disc',
    discrete_mean: 'Дискр. |H_disc|',
    normal_deviation: 'Откл. нормали Δn',
    dihedral_angle: 'Двугранный угол',
  },
  spatialTestsTitle: 'Конфигурация R³ (MMGV)',
  spatialTests: {
    canonical: 'Эталон R2.1 (E ≡ 0)',
    radial_pull: 'Радиальное растяжение',
    shear_twist: 'Сдвиг и сжатие',
    intentional_cut: 'Разрез шва (Split)',
    isometric_fold: 'Изометрический изгиб',
  },
  controls: {
    opacity: 'Прозр.',
    vertices: 'Вершины',
    seam: 'Шов',
    localAxes: 'Оси',
    meshEdges: 'Рёбра',
    inspectElement: 'Паспорт грани',
    clearSelection: 'Снять выбор',
    legendZeroRef: 'Недеформированный эталон (E ≡ 0, J ≡ 1)',
    legendDeformed: 'Активное поле',
    seamStatusClosed: 'ШОВ ЗАМКНУТ',
    seamStatusCut: 'РАЗРЕЗ ШВА',
    seamStatusFail: 'ОШИБКА ШВА',
    selectedFaceLabel: 'Грань',
    neighborsLabel: 'Соседи',
    toggleParameters: 'Параметры',
    collapseRail: 'Свернуть панель параметров',
    expandRail: 'Раскрыть панель параметров',
    focus3dEnter: 'Focus 3D',
    focus3dExit: 'Показать панели',
    fullscreenEnter: 'Полный экран',
    fullscreenExit: 'Выйти из полного экрана',
    workspaceDesktop: 'Desktop',
    workspaceCompact: 'Compact',
    workspaceFullscreen: 'Fullscreen',
  },
  inspector: {
    tabLabel: 'Инспектор элемента',
    title: 'Паспорт материального элемента (ElementInspectorPassport)',
    subtitle: 'Данные получены напрямую из GeometryRepresentationBus без пересчёта в UI',
    emptyTitle: 'Элемент сетки не выбран',
    emptyDesc: 'Кликните по любому треугольнику на 3D-поверхности или по точке в 2D-атласе для инспекции паспорта.',
    idsSection: 'Идентификаторы представлений',
    materialFaceId: 'MaterialFaceID',
    meshFaceId: 'MeshFaceID',
    boundaryFlag: 'Граничная грань',
    interiorFlag: 'Внутренняя грань',
    materialNodes: 'MaterialNodeID (3 вершины)',
    spatialVertices: 'SpatialVertexID / Стороны R³',
    edgesSection: 'Материальная метрика рёбер (Эталон vs Текущая)',
    edgeCol: 'Ребро',
    refLenCol: 'Эталон L₀',
    curLenCol: 'Текущая L',
    strainCol: 'Отн. деформ. ε',
    metricsSection: 'Тензор деформаций CST и площадь (Material Channel)',
    refArea: 'Эталон. площадь A₀',
    curArea: 'Текущая площадь A',
    areaRatioJ: 'Коэфф. площади J = A/A₀',
    greenLagrangeNorm: 'Норма ||E||_F (Грин–Лагранж)',
    principalStrains: 'Главные деформации (λ₁, λ₂)',
    maxShearGamma: 'Макс. сдвиг γ_max',
    spatialSection: 'Пространственное вложение в R³ (Spatial Channel)',
    faceNormal: 'Нормаль грани n_R3',
    normalDeviation: 'Откл. нормали от эталона Δn',
    vertexCurvatureTitle: 'Дискретные кривизны в вершинах (discreteGeometry)',
    analyticalSection: 'Каноническая адресация (Analytical & MaterialAddress)',
    canonicalCoords: 'Центр треугольника (u, v)',
    materialUuid: 'MaterialUUID',
    neighborsSection: 'Смежные треугольники (клик для перехода)',
    clickNeighborHint: 'Выбрать соседа',
    seamAuditSection: 'Аудит шва Мёбиуса (MMGV-SEAM-01)',
    seamModeLabel: 'Режим шва',
    seamStatusLabel: 'Статус',
    seamMaxGap: 'Макс. зазор R³',
    seamEdgeMismatch: 'Невязка длин шва',
    provenanceSection: 'Происхождение вычислений (Provenance)',
  },
};

const EN_LABELS: Stage5Labels = {
  displayModesTitle: 'Mesh Display',
  displayModes: {
    smooth: 'Smooth',
    wireframe: 'Wireframe',
    surface_wireframe: 'Surface + Wire',
    vertices: 'Vertices',
    triangular_mesh: 'Triangular Mesh',
  },
  colorGroups: {
    ANALYTICAL: 'Analytical R2.1',
    MATERIAL: 'Material Deformation',
    SPATIAL_R3: 'Spatial Geometry R³',
  },
  colorModes: {
    gaussian: 'Gaussian K (Ana)',
    mean: 'Mean |H| (Ana)',
    u_param: 'Parameter u [0, 2π]',
    v_param: 'Parameter v [-1, 1]',
    edge_strain: 'Edge Strain ε',
    green_lagrange: 'Green-Lagrange ||E||_F',
    area_ratio: 'Area Ratio J = A/A₀',
    shear_strain: 'Shear γ_max',
    discrete_gaussian: 'Discrete K_disc',
    discrete_mean: 'Discrete |H_disc|',
    normal_deviation: 'Normal Dev Δn',
    dihedral_angle: 'Dihedral Angle',
  },
  spatialTestsTitle: 'R³ Test State (MMGV)',
  spatialTests: {
    canonical: 'Canonical R2.1 (E ≡ 0)',
    radial_pull: 'Radial Stretch',
    shear_twist: 'Shear & Pinch',
    intentional_cut: 'Intentional Seam Cut',
    isometric_fold: 'Isometric Fold',
  },
  controls: {
    opacity: 'Opacity',
    vertices: 'Vertices',
    seam: 'Seam',
    localAxes: 'Axes',
    meshEdges: 'Edges',
    inspectElement: 'Inspect Face',
    clearSelection: 'Clear',
    legendZeroRef: 'Undeformed Reference (E ≡ 0, J ≡ 1)',
    legendDeformed: 'Active Field',
    seamStatusClosed: 'CLOSED SEAM',
    seamStatusCut: 'SEAM SPLIT',
    seamStatusFail: 'SEAM ERROR',
    selectedFaceLabel: 'Face',
    neighborsLabel: 'Neighbors',
    toggleParameters: 'Parameters',
    collapseRail: 'Collapse parameters panel',
    expandRail: 'Expand parameters panel',
    focus3dEnter: 'Focus 3D',
    focus3dExit: 'Show Panels',
    fullscreenEnter: 'Fullscreen',
    fullscreenExit: 'Exit Fullscreen',
    workspaceDesktop: 'Desktop',
    workspaceCompact: 'Compact',
    workspaceFullscreen: 'Fullscreen',
  },
  inspector: {
    tabLabel: 'Element Inspector',
    title: 'Material Element Passport (ElementInspectorPassport)',
    subtitle: 'Resolved directly via GeometryRepresentationBus with zero UI math duplication',
    emptyTitle: 'No mesh element selected',
    emptyDesc: 'Click any triangle on the 3D surface or a point in the 2D Atlas to inspect its full passport.',
    idsSection: 'Representation Identifiers',
    materialFaceId: 'MaterialFaceID',
    meshFaceId: 'MeshFaceID',
    boundaryFlag: 'Boundary Face',
    interiorFlag: 'Interior Face',
    materialNodes: 'MaterialNodeIDs (3 vertices)',
    spatialVertices: 'SpatialVertexIDs / R³ Sides',
    edgesSection: 'Material Edge Metrics (Reference vs Current)',
    edgeCol: 'Edge',
    refLenCol: 'Ref L₀',
    curLenCol: 'Current L',
    strainCol: 'Rel. Strain ε',
    metricsSection: 'CST Deformation Tensor & Area (Material Channel)',
    refArea: 'Ref Area A₀',
    curArea: 'Current Area A',
    areaRatioJ: 'Area Ratio J = A/A₀',
    greenLagrangeNorm: 'Green-Lagrange ||E||_F',
    principalStrains: 'Principal Strains (λ₁, λ₂)',
    maxShearGamma: 'Max Shear γ_max',
    spatialSection: 'Spatial Embedding R³ (Spatial Channel)',
    faceNormal: 'Face Normal n_R3',
    normalDeviation: 'Normal Deviation Δn',
    vertexCurvatureTitle: 'Discrete Vertex Curvatures (discreteGeometry)',
    analyticalSection: 'Canonical Addressing (Analytical & MaterialAddress)',
    canonicalCoords: 'Triangle Centroid (u, v)',
    materialUuid: 'MaterialUUID',
    neighborsSection: 'Adjacent Triangles (Click to Navigate)',
    clickNeighborHint: 'Select neighbor',
    seamAuditSection: 'Möbius Seam Audit (MMGV-SEAM-01)',
    seamModeLabel: 'Seam Mode',
    seamStatusLabel: 'Status',
    seamMaxGap: 'Max R³ Gap',
    seamEdgeMismatch: 'Seam Edge Mismatch',
    provenanceSection: 'Computation Provenance',
  },
};

const UK_LABELS: Stage5Labels = {
  ...RU_LABELS,
  displayModesTitle: 'Режим сітки',
  displayModes: {
    smooth: 'Гладка',
    wireframe: 'Каркас',
    surface_wireframe: 'Поверхн. + сітка',
    vertices: 'Вершини',
    triangular_mesh: 'Трикут. сітка',
  },
  colorGroups: {
    ANALYTICAL: 'Аналітика R2.1',
    MATERIAL: 'Матеріал. деформація',
    SPATIAL_R3: 'Простор. геометрія R³',
  },
  spatialTestsTitle: 'Конфігурація R³ (MMGV)',
  spatialTests: {
    canonical: 'Еталон R2.1 (E ≡ 0)',
    radial_pull: 'Радіальне розтягнення',
    shear_twist: 'Зсув і стискання',
    intentional_cut: 'Розріз шва (Split)',
    isometric_fold: 'Ізометричний вигин',
  },
  controls: {
    ...RU_LABELS.controls,
    opacity: 'Проз.',
    vertices: 'Вершини',
    seam: 'Шов',
    localAxes: 'Осі',
    meshEdges: 'Ребра',
    inspectElement: 'Паспорт грані',
    clearSelection: 'Зняти вибір',
    legendZeroRef: 'Недеформований еталон (E ≡ 0, J ≡ 1)',
    seamStatusClosed: 'ШОВ ЗАМКНУТО',
    seamStatusCut: 'РОЗРІЗ ШВА',
    seamStatusFail: 'ПОМИЛКА ШВА',
    selectedFaceLabel: 'Грань',
    neighborsLabel: 'Сусіди',
    toggleParameters: 'Параметри',
    collapseRail: 'Згорнути панель параметрів',
    expandRail: 'Розгорнути панель параметрів',
    focus3dEnter: 'Focus 3D',
    focus3dExit: 'Показати панелі',
    fullscreenEnter: 'Повний екран',
    fullscreenExit: 'Вийти з повного екрана',
    workspaceDesktop: 'Desktop',
    workspaceCompact: 'Compact',
    workspaceFullscreen: 'Fullscreen',
  },
  inspector: {
    ...RU_LABELS.inspector,
    tabLabel: 'Інспектор елемента',
    title: 'Паспорт матеріального елемента (ElementInspectorPassport)',
  },
};

export function getStage5Labels(locale: LocaleCode): Stage5Labels {
  if (locale === 'en') return EN_LABELS;
  if (locale === 'uk') return UK_LABELS;
  return RU_LABELS;
}
