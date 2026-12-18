/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { MobiusParams, Point3D } from '../types';
import { evaluateMobiusPosition } from '../math/mobius';
import {
  buildQuotientMeshForTopology,
  validateGridParams,
} from '../math/topology';
import { createSurfaceTopologySpec } from '../math/topologyMode';
import { computeDiscreteMeshGeometry, type DiscreteVertexFields } from '../math/discreteGeometry';
import { canonicalizePoint } from '../cutting/materialIdentity';
import type { MaterialAddress, SimplicialChart } from '../cutting/types';
import type {
  ProvenanceRegistryReport,
  RepresentationOrigin,
  VerificationProvenance,
} from './types';
import { auditProvenanceRegistry } from './provenanceRegistry';

export type MetricDiagnosticStatus =
  | 'OK'
  | 'DEGENERATE_REFERENCE_ELEMENT'
  | 'DEGENERATE_SPATIAL_ELEMENT'
  | 'TOPOLOGY_MISMATCH'
  | 'INVALID_INPUT';

export type Mat2x2 = [[number, number], [number, number]];
export type Mat3x2 = [[number, number], [number, number], [number, number]];

export interface LocalTriangleBasis2D {
  p1: number;
  p2: number;
  q2: number;
  t1: Point3D;
  t2: Point3D;
  normal: Point3D;
}

export interface MaterialNodeRef {
  vertexIndex: number;
  materialNodeId: string;
  referencePosition: Point3D;
  materialAddress?: MaterialAddress;
}

export interface MaterialReferenceElement {
  faceIndex: number;
  materialFaceId: string;
  vertexIndices: [number, number, number];
  vertexNodeIds: [string, string, string];
  /** Длины трёх рёбер: [(0,1), (1,2), (2,0)] строго по рёбрам треугольника */
  referenceEdgeLengths: [number, number, number];
  /** Внутренние углы при вершинах [0, 1, 2] в радианах */
  referenceAngles: [number, number, number];
  referenceArea: number;
  /** Ковариантная материальная метрика G_0 = D_m^T D_m в рёберном базисе (e_01, e_02) */
  referenceMetric: Mat2x2;
  /** Обратная метрика G_0^{-1} для обобщённой формулировки (null при вырождении) */
  referenceMetricInverse: Mat2x2 | null;
  /** Локальный ортонормированный 2D материальный базис для CST F */
  localBasis2D: LocalTriangleBasis2D | null;
  /** Канонический материальный адрес барицентра треугольника (если задана параметризация) */
  centroidMaterialAddress?: MaterialAddress;
  diagnosticStatus: MetricDiagnosticStatus;
}

export interface MaterialReferenceModel {
  modelId: string;
  inputsOrigin: RepresentationOrigin[];
  methodId: string;
  domainOfValidity: string;
  nodeRefs: MaterialNodeRef[];
  elements: MaterialReferenceElement[];
  faces: Array<[number, number, number]>;
  referencePositions: Float64Array;
  totalReferenceArea: number;
  validElementsCount: number;
  degenerateElementsCount: number;
}

export interface MaterialElementValue {
  currentEdgeLengths: [number, number, number];
  edgeLengthDeltas: [number, number, number];
  edgeRelativeStrains: [number, number, number];
  angleDeltas: [number, number, number];
  currentArea: number;
  areaDelta: number;
  areaRatioJ: number;
  deformationGradientF: Mat3x2 | null;
  cauchyGreenC: Mat2x2;
  greenLagrangeE: Mat2x2;
  generalizedMetricG: Mat2x2;
  generalizedInvariantDiff: number;
  principalStrains: [number, number];
  strainFrobeniusNorm: number;
  maxAbsEdgeStrain: number;
}

export interface MaterialElementResult {
  elementId: string;
  faceIndex: number;
  vertexNodeIds: [string, string, string];
  inputsOrigin: RepresentationOrigin[];
  methodId: string;
  domainOfValidity: string;
  value: MaterialElementValue;
  diagnosticStatus: MetricDiagnosticStatus;
}

export interface MaterialChannelReport {
  elementId: string;
  inputsOrigin: RepresentationOrigin[];
  methodId: string;
  domainOfValidity: string;
  value: {
    elements: MaterialElementResult[];
    totalReferenceArea: number;
    totalCurrentArea: number;
    globalAreaRatio: number;
    maxStrainFrobeniusNorm: number;
    rmsStrainFrobeniusNorm: number;
    maxAbsEdgeStrain: number;
    maxAbsAngleDeltaRad: number;
    maxAbsAreaRatioDeviation: number;
  };
  diagnosticStatus: MetricDiagnosticStatus;
  degenerateElementsCount: number;
}

export interface SpatialElementValue {
  verticesR3: [Point3D, Point3D, Point3D];
  edgeVectors: [Point3D, Point3D, Point3D];
  edgeLengths: [number, number, number];
  area: number;
  normal: Point3D;
  normalDeviationFromRefRad: number | null;
}

export interface SpatialElementResult {
  elementId: string;
  faceIndex: number;
  vertexIndices: [number, number, number];
  inputsOrigin: RepresentationOrigin[];
  methodId: string;
  domainOfValidity: string;
  value: SpatialElementValue;
  diagnosticStatus: MetricDiagnosticStatus;
}

export interface SpatialEdgeDihedralResult {
  elementId: string;
  edgeVertices: [number, number];
  adjacentFaces: [number, number];
  inputsOrigin: RepresentationOrigin[];
  methodId: string;
  domainOfValidity: string;
  value: {
    orientationTransitionSign: 1 | -1;
    rawNormalDot: number;
    dihedralAngleRad: number;
    dihedralAngleDeltaFromRefRad: number | null;
  };
  diagnosticStatus: MetricDiagnosticStatus;
}

export interface SpatialChannelReport {
  elementId: string;
  inputsOrigin: RepresentationOrigin[];
  methodId: string;
  domainOfValidity: string;
  value: {
    positionsR3: Float64Array;
    elements: SpatialElementResult[];
    dihedralEdges: SpatialEdgeDihedralResult[];
    totalSpatialArea: number;
    maxNormalDeviationFromRefRad: number | null;
    meanNormalDeviationFromRefRad: number | null;
    maxDihedralAngleRad: number;
    maxDihedralAngleDeltaFromRefRad: number | null;
    maxVertexDisplacementFromRef: number | null;
    discreteGeometry: DiscreteVertexFields;
  };
  diagnosticStatus: MetricDiagnosticStatus;
  degenerateElementsCount: number;
}

export interface MaterialSpatialEvaluationBundle {
  materialChannel: MaterialChannelReport;
  spatialChannel: SpatialChannelReport;
  provenanceReport: ProvenanceRegistryReport;
}

const AREA_DEGENERACY_EPS = 1e-24;
const LENGTH_DEGENERACY_EPS = 1e-14;

function clamp(x: number, lo: number, hi: number): number {
  return x < lo ? lo : x > hi ? hi : x;
}

function subVec(a: Point3D, b: Point3D): Point3D {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function dotVec(a: Point3D, b: Point3D): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function crossVec(a: Point3D, b: Point3D): Point3D {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function normVec(a: Point3D): number {
  return Math.hypot(a.x, a.y, a.z);
}

function isFinitePoint(p: Point3D): boolean {
  return Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z);
}

function readPoint(positions: Float64Array, idx: number): Point3D {
  const base = idx * 3;
  return {
    x: positions[base],
    y: positions[base + 1],
    z: positions[base + 2],
  };
}

function triangleAngle(u: Point3D, v: Point3D): number {
  const cr = crossVec(u, v);
  return Math.atan2(normVec(cr), dotVec(u, v));
}

function nanMat2(): Mat2x2 {
  return [
    [NaN, NaN],
    [NaN, NaN],
  ];
}

function invert2x2(m: Mat2x2): Mat2x2 | null {
  const det = m[0][0] * m[1][1] - m[0][1] * m[1][0];
  if (!Number.isFinite(det) || Math.abs(det) <= AREA_DEGENERACY_EPS) {
    return null;
  }
  const invDet = 1 / det;
  return [
    [m[1][1] * invDet, -m[0][1] * invDet],
    [-m[1][0] * invDet, m[0][0] * invDet],
  ];
}

function eigenvaluesSymmetric2x2(m: Mat2x2): [number, number] {
  const a = m[0][0];
  const b = 0.5 * (m[0][1] + m[1][0]);
  const c = m[1][1];
  const halfTrace = 0.5 * (a + c);
  const diffHalf = 0.5 * (a - c);
  const rad = Math.hypot(diffHalf, b);
  return [halfTrace + rad, halfTrace - rad];
}

/**
 * Строит эталонную материальную модель (piecewise-flat reference metric) из произвольной триангуляции.
 */
export function buildMaterialReferenceFromMesh(
  positions: Float64Array,
  faces: Array<[number, number, number]>,
  options?: {
    modelId?: string;
    inputsOrigin?: RepresentationOrigin[];
    nodeIds?: string[];
    faceIds?: string[];
    materialAddresses?: MaterialAddress[];
    centroidMaterialAddresses?: MaterialAddress[];
  }
): MaterialReferenceModel {
  const vertexCount = Math.floor(positions.length / 3);
  const modelId = options?.modelId ?? 'material-ref::mesh';
  const inputsOrigin = options?.inputsOrigin ?? ['MATERIAL', 'DISCRETE_MESH'];
  const methodId = 'mmgv.piecewise-flat-reference-metric';
  const domainOfValidity =
    'Кусочно-плоская триангуляция в R3 с невырожденными материальными треугольниками (area > 1e-24)';

  const refCopy = new Float64Array(positions);
  const nodeRefs: MaterialNodeRef[] = new Array(vertexCount);
  for (let v = 0; v < vertexCount; v++) {
    nodeRefs[v] = {
      vertexIndex: v,
      materialNodeId: options?.nodeIds?.[v] ?? `mat-node::v${v}`,
      referencePosition: readPoint(refCopy, v),
      materialAddress: options?.materialAddresses?.[v],
    };
  }

  const elements: MaterialReferenceElement[] = new Array(faces.length);
  let totalReferenceArea = 0;
  let validElementsCount = 0;
  let degenerateElementsCount = 0;

  for (let f = 0; f < faces.length; f++) {
    const [i0, i1, i2] = faces[f];
    const indicesValid =
      i0 >= 0 &&
      i1 >= 0 &&
      i2 >= 0 &&
      i0 < vertexCount &&
      i1 < vertexCount &&
      i2 < vertexCount &&
      i0 !== i1 &&
      i1 !== i2 &&
      i2 !== i0;

    const nodeIds: [string, string, string] = indicesValid
      ? [
          nodeRefs[i0].materialNodeId,
          nodeRefs[i1].materialNodeId,
          nodeRefs[i2].materialNodeId,
        ]
      : ['INVALID', 'INVALID', 'INVALID'];

    const materialFaceId =
      options?.faceIds?.[f] ?? `mat-face::f${f}::${i0}_${i1}_${i2}`;

    if (!indicesValid) {
      degenerateElementsCount++;
      elements[f] = {
        faceIndex: f,
        materialFaceId,
        vertexIndices: [i0, i1, i2],
        vertexNodeIds: nodeIds,
        referenceEdgeLengths: [NaN, NaN, NaN],
        referenceAngles: [NaN, NaN, NaN],
        referenceArea: NaN,
        referenceMetric: nanMat2(),
        referenceMetricInverse: null,
        localBasis2D: null,
        centroidMaterialAddress: options?.centroidMaterialAddresses?.[f],
        diagnosticStatus: 'DEGENERATE_REFERENCE_ELEMENT',
      };
      continue;
    }

    const p0 = readPoint(refCopy, i0);
    const p1 = readPoint(refCopy, i1);
    const p2 = readPoint(refCopy, i2);

    if (!isFinitePoint(p0) || !isFinitePoint(p1) || !isFinitePoint(p2)) {
      degenerateElementsCount++;
      elements[f] = {
        faceIndex: f,
        materialFaceId,
        vertexIndices: [i0, i1, i2],
        vertexNodeIds: nodeIds,
        referenceEdgeLengths: [NaN, NaN, NaN],
        referenceAngles: [NaN, NaN, NaN],
        referenceArea: NaN,
        referenceMetric: nanMat2(),
        referenceMetricInverse: null,
        localBasis2D: null,
        centroidMaterialAddress: options?.centroidMaterialAddresses?.[f],
        diagnosticStatus: 'DEGENERATE_REFERENCE_ELEMENT',
      };
      continue;
    }

    const e01 = subVec(p1, p0);
    const e12 = subVec(p2, p1);
    const e20 = subVec(p0, p2);
    const e02 = subVec(p2, p0);

    const l01 = normVec(e01);
    const l12 = normVec(e12);
    const l20 = normVec(e20);

    const cr = crossVec(e01, e02);
    const twiceArea = normVec(cr);
    const area = 0.5 * twiceArea;

    const g00 = dotVec(e01, e01);
    const g01 = dotVec(e01, e02);
    const g11 = dotVec(e02, e02);
    const referenceMetric: Mat2x2 = [
      [g00, g01],
      [g01, g11],
    ];

    if (
      !Number.isFinite(area) ||
      area <= AREA_DEGENERACY_EPS ||
      l01 <= LENGTH_DEGENERACY_EPS ||
      l12 <= LENGTH_DEGENERACY_EPS ||
      l20 <= LENGTH_DEGENERACY_EPS
    ) {
      degenerateElementsCount++;
      elements[f] = {
        faceIndex: f,
        materialFaceId,
        vertexIndices: [i0, i1, i2],
        vertexNodeIds: nodeIds,
        referenceEdgeLengths: [l01, l12, l20],
        referenceAngles: [NaN, NaN, NaN],
        referenceArea: area,
        referenceMetric,
        referenceMetricInverse: null,
        localBasis2D: null,
        centroidMaterialAddress: options?.centroidMaterialAddresses?.[f],
        diagnosticStatus: 'DEGENERATE_REFERENCE_ELEMENT',
      };
      continue;
    }

    const a0 = triangleAngle(e01, e02);
    const a1 = triangleAngle(subVec(p0, p1), e12);
    const a2 = triangleAngle(e20, subVec(p1, p2));

    const t1: Point3D = { x: e01.x / l01, y: e01.y / l01, z: e01.z / l01 };
    const normal: Point3D = {
      x: cr.x / twiceArea,
      y: cr.y / twiceArea,
      z: cr.z / twiceArea,
    };
    const t2 = crossVec(normal, t1);

    const p1Coord = l01;
    const p2Coord = dotVec(e02, t1);
    const q2Coord = dotVec(e02, t2);

    const invMetric = invert2x2(referenceMetric);
    if (!invMetric || Math.abs(q2Coord) <= LENGTH_DEGENERACY_EPS) {
      degenerateElementsCount++;
      elements[f] = {
        faceIndex: f,
        materialFaceId,
        vertexIndices: [i0, i1, i2],
        vertexNodeIds: nodeIds,
        referenceEdgeLengths: [l01, l12, l20],
        referenceAngles: [a0, a1, a2],
        referenceArea: area,
        referenceMetric,
        referenceMetricInverse: null,
        localBasis2D: null,
        centroidMaterialAddress: options?.centroidMaterialAddresses?.[f],
        diagnosticStatus: 'DEGENERATE_REFERENCE_ELEMENT',
      };
      continue;
    }

    totalReferenceArea += area;
    validElementsCount++;
    elements[f] = {
      faceIndex: f,
      materialFaceId,
      vertexIndices: [i0, i1, i2],
      vertexNodeIds: nodeIds,
      referenceEdgeLengths: [l01, l12, l20],
      referenceAngles: [a0, a1, a2],
      referenceArea: area,
      referenceMetric,
      referenceMetricInverse: invMetric,
      localBasis2D: {
        p1: p1Coord,
        p2: p2Coord,
        q2: q2Coord,
        t1,
        t2,
        normal,
      },
      centroidMaterialAddress: options?.centroidMaterialAddresses?.[f],
      diagnosticStatus: 'OK',
    };
  }

  return {
    modelId,
    inputsOrigin,
    methodId,
    domainOfValidity,
    nodeRefs,
    elements,
    faces: faces.map((tri) => [tri[0], tri[1], tri[2]]),
    referencePositions: refCopy,
    totalReferenceArea,
    validElementsCount,
    degenerateElementsCount,
  };
}

/**
 * Строит эталонную материальную модель по канонической фактор-триангуляции R2.1 Мёбиуса
 * с привязкой MaterialNodeID (meshVertexIds) и MaterialAddress из src/cutting/.
 */
export function buildMaterialReferenceFromMobiusParams(
  params: MobiusParams
): MaterialReferenceModel {
  const gridCheck = validateGridParams(params);
  if (gridCheck.status !== 'OK') {
    throw new Error(`Invalid grid parameters for MaterialReferenceModel: ${gridCheck.errors.join(' ')}`);
  }

  const topology = createSurfaceTopologySpec(params.n);
  const quotient = buildQuotientMeshForTopology(params.nu, params.nv, topology);
  const stride = params.nv + 1;
  const vertexCount = quotient.vertexCount;
  const positions = new Float64Array(vertexCount * 3);
  const materialAddresses: MaterialAddress[] = new Array(vertexCount);
  const vertexCharts = Array.from({ length: vertexCount }, (): SimplicialChart[] => []);

  for (let i = 0; i < params.nu; i++) {
    const u = (i / params.nu) * 2 * Math.PI;
    for (let j = 0; j <= params.nv; j++) {
      const v = -1 + (j / params.nv) * 2;
      const cIdx = i * stride + j;
      const pos = evaluateMobiusPosition(u, v, params);
      positions[cIdx * 3] = pos.x;
      positions[cIdx * 3 + 1] = pos.y;
      positions[cIdx * 3 + 2] = pos.z;
    }
  }

  for (let f = 0; f < quotient.faces.length; f++) {
    const [a, b, c] = quotient.faces[f];
    vertexCharts[a].push({ f0: f, lambda0: [1, 0, 0], chartDomain: 'base-vertex' });
    vertexCharts[b].push({ f0: f, lambda0: [0, 1, 0], chartDomain: 'base-vertex' });
    vertexCharts[c].push({ f0: f, lambda0: [0, 0, 1], chartDomain: 'base-vertex' });
  }

  for (let i = 0; i < params.nu; i++) {
    const u = (i / params.nu) * 2 * Math.PI;
    for (let j = 0; j <= params.nv; j++) {
      const v = -1 + (j / params.nv) * 2;
      const cIdx = i * stride + j;
      const canon = canonicalizePoint(u, v, params.n);
      materialAddresses[cIdx] = {
        canonicalPoint: canon,
        simplicialCharts: vertexCharts[cIdx],
      };
    }
  }

  const faceIds = quotient.faces.map(
    ([a, b, c], f) =>
      `mat-face::${topology.mode}-nu${params.nu}-nv${params.nv}::f${f}::${a}_${b}_${c}`
  );

  // Центроиды треугольников в канонической области параметров (с учётом шва u=2pi при i=nu-1)
  const centroidMaterialAddresses: MaterialAddress[] = new Array(quotient.faces.length);
  for (let i = 0; i < params.nu; i++) {
    const u0 = (i / params.nu) * 2 * Math.PI;
    const u1 = ((i + 1) / params.nu) * 2 * Math.PI;
    for (let j = 0; j < params.nv; j++) {
      const v0 = -1 + (j / params.nv) * 2;
      const v1 = -1 + ((j + 1) / params.nv) * 2;
      const fBase = (i * params.nv + j) * 2;

      const uCent1 = (2 * u0 + u1) / 3;
      const vCent1 = (2 * v0 + v1) / 3;
      centroidMaterialAddresses[fBase] = {
        canonicalPoint: canonicalizePoint(uCent1, vCent1, params.n),
        simplicialCharts: [
          { f0: fBase, lambda0: [1 / 3, 1 / 3, 1 / 3], chartDomain: 'triangle-interior' },
        ],
      };

      const uCent2 = (u0 + 2 * u1) / 3;
      const vCent2 = (v0 + 2 * v1) / 3;
      centroidMaterialAddresses[fBase + 1] = {
        canonicalPoint: canonicalizePoint(uCent2, vCent2, params.n),
        simplicialCharts: [
          { f0: fBase + 1, lambda0: [1 / 3, 1 / 3, 1 / 3], chartDomain: 'triangle-interior' },
        ],
      };
    }
  }

  return buildMaterialReferenceFromMesh(positions, quotient.faces, {
    modelId: `material-ref::${topology.semanticId}::n${params.n}::nu${params.nu}-nv${params.nv}`,
    inputsOrigin: ['ANALYTICAL', 'MATERIAL', 'DISCRETE_MESH'],
    nodeIds: quotient.glueMap.meshVertexIds,
    faceIds,
    materialAddresses,
    centroidMaterialAddresses,
  });
}

/**
 * MATERIAL CHANNEL:
 * Вычисляет материальную деформацию каждого треугольника (CST F = D_s D_m^{-1}, C = F^T F, E = 0.5(C - I),
 * обобщённую метрику G = D_s^T D_s и area ratio J) строго по рёбрам материальных элементов.
 */
export function computeMaterialChannelMetrics(
  reference: MaterialReferenceModel,
  spatialPositions: Float64Array
): MaterialChannelReport {
  const inputsOrigin: RepresentationOrigin[] = ['MATERIAL', 'DISCRETE_MESH'];
  const methodId = 'mmgv.piecewise-flat-cst-metric';
  const domainOfValidity =
    'Совпадающая топология триангуляции с reference; невырожденный материальный эталон и конечные координаты в R3';

  const expectedLen = reference.nodeRefs.length * 3;
  if (spatialPositions.length !== expectedLen) {
    return {
      elementId: reference.modelId,
      inputsOrigin,
      methodId,
      domainOfValidity,
      value: {
        elements: [],
        totalReferenceArea: reference.totalReferenceArea,
        totalCurrentArea: NaN,
        globalAreaRatio: NaN,
        maxStrainFrobeniusNorm: NaN,
        rmsStrainFrobeniusNorm: NaN,
        maxAbsEdgeStrain: NaN,
        maxAbsAngleDeltaRad: NaN,
        maxAbsAreaRatioDeviation: NaN,
      },
      diagnosticStatus: 'TOPOLOGY_MISMATCH',
      degenerateElementsCount: reference.elements.length,
    };
  }

  const elements: MaterialElementResult[] = new Array(reference.elements.length);
  let totalCurrentArea = 0;
  let maxStrainFrobeniusNorm = 0;
  let weightedSqStrainSum = 0;
  let validWeightAreaSum = 0;
  let maxAbsEdgeStrain = 0;
  let maxAbsAngleDeltaRad = 0;
  let maxAbsAreaRatioDeviation = 0;
  let degenerateElementsCount = 0;
  let hasDegenerateSpatial = false;
  let hasDegenerateRef = false;

  for (let f = 0; f < reference.elements.length; f++) {
    const refEl = reference.elements[f];
    const [i0, i1, i2] = refEl.vertexIndices;

    if (
      refEl.diagnosticStatus !== 'OK' ||
      !refEl.localBasis2D ||
      !refEl.referenceMetricInverse
    ) {
      degenerateElementsCount++;
      hasDegenerateRef = true;
      elements[f] = {
        elementId: refEl.materialFaceId,
        faceIndex: f,
        vertexNodeIds: refEl.vertexNodeIds,
        inputsOrigin,
        methodId,
        domainOfValidity,
        value: {
          currentEdgeLengths: [NaN, NaN, NaN],
          edgeLengthDeltas: [NaN, NaN, NaN],
          edgeRelativeStrains: [NaN, NaN, NaN],
          angleDeltas: [NaN, NaN, NaN],
          currentArea: NaN,
          areaDelta: NaN,
          areaRatioJ: NaN,
          deformationGradientF: null,
          cauchyGreenC: nanMat2(),
          greenLagrangeE: nanMat2(),
          generalizedMetricG: nanMat2(),
          generalizedInvariantDiff: NaN,
          principalStrains: [NaN, NaN],
          strainFrobeniusNorm: NaN,
          maxAbsEdgeStrain: NaN,
        },
        diagnosticStatus: 'DEGENERATE_REFERENCE_ELEMENT',
      };
      continue;
    }

    const x0 = readPoint(spatialPositions, i0);
    const x1 = readPoint(spatialPositions, i1);
    const x2 = readPoint(spatialPositions, i2);

    if (!isFinitePoint(x0) || !isFinitePoint(x1) || !isFinitePoint(x2)) {
      degenerateElementsCount++;
      hasDegenerateSpatial = true;
      elements[f] = {
        elementId: refEl.materialFaceId,
        faceIndex: f,
        vertexNodeIds: refEl.vertexNodeIds,
        inputsOrigin,
        methodId,
        domainOfValidity,
        value: {
          currentEdgeLengths: [NaN, NaN, NaN],
          edgeLengthDeltas: [NaN, NaN, NaN],
          edgeRelativeStrains: [NaN, NaN, NaN],
          angleDeltas: [NaN, NaN, NaN],
          currentArea: NaN,
          areaDelta: NaN,
          areaRatioJ: NaN,
          deformationGradientF: null,
          cauchyGreenC: nanMat2(),
          greenLagrangeE: nanMat2(),
          generalizedMetricG: nanMat2(),
          generalizedInvariantDiff: NaN,
          principalStrains: [NaN, NaN],
          strainFrobeniusNorm: NaN,
          maxAbsEdgeStrain: NaN,
        },
        diagnosticStatus: 'DEGENERATE_SPATIAL_ELEMENT',
      };
      continue;
    }

    const s01 = subVec(x1, x0);
    const s12 = subVec(x2, x1);
    const s20 = subVec(x0, x2);
    const s02 = subVec(x2, x0);

    const l01 = normVec(s01);
    const l12 = normVec(s12);
    const l20 = normVec(s20);

    const [l01Ref, l12Ref, l20Ref] = refEl.referenceEdgeLengths;
    const edgeLengthDeltas: [number, number, number] = [
      l01 - l01Ref,
      l12 - l12Ref,
      l20 - l20Ref,
    ];
    const edgeRelativeStrains: [number, number, number] = [
      edgeLengthDeltas[0] / l01Ref,
      edgeLengthDeltas[1] / l12Ref,
      edgeLengthDeltas[2] / l20Ref,
    ];

    const currentArea = 0.5 * normVec(crossVec(s01, s02));
    const areaDelta = currentArea - refEl.referenceArea;
    const areaRatioJ = currentArea / refEl.referenceArea;

    // Обобщённая метрика G = D_s^T D_s
    const g00 = dotVec(s01, s01);
    const g01 = dotVec(s01, s02);
    const g11 = dotVec(s02, s02);
    const generalizedMetricG: Mat2x2 = [
      [g00, g01],
      [g01, g11],
    ];

    // CST-градиент деформации F = D_s * D_{m,2D}^{-1}
    // D_{m,2D} = [[p1, p2], [0, q2]] => D_{m,2D}^{-1} = [[1/p1, -p2/(p1*q2)], [0, 1/q2]]
    const { p1, p2, q2 } = refEl.localBasis2D;
    const invP1 = 1 / p1;
    const invQ2 = 1 / q2;
    const off = -p2 / (p1 * q2);

    const f1: Point3D = {
      x: s01.x * invP1,
      y: s01.y * invP1,
      z: s01.z * invP1,
    };
    const f2: Point3D = {
      x: s01.x * off + s02.x * invQ2,
      y: s01.y * off + s02.y * invQ2,
      z: s01.z * off + s02.z * invQ2,
    };

    const deformationGradientF: Mat3x2 = [
      [f1.x, f2.x],
      [f1.y, f2.y],
      [f1.z, f2.z],
    ];

    const c00 = dotVec(f1, f1);
    const c01 = dotVec(f1, f2);
    const c11 = dotVec(f2, f2);
    const cauchyGreenC: Mat2x2 = [
      [c00, c01],
      [c01, c11],
    ];

    const greenLagrangeE: Mat2x2 = [
      [0.5 * (c00 - 1), 0.5 * c01],
      [0.5 * c01, 0.5 * (c11 - 1)],
    ];

    // Сверка с обобщённой метрикой G_0^{-1} G
    const g0Inv = refEl.referenceMetricInverse;
    const m00 = g0Inv[0][0] * g00 + g0Inv[0][1] * g01;
    const m01 = g0Inv[0][0] * g01 + g0Inv[0][1] * g11;
    const m10 = g0Inv[1][0] * g00 + g0Inv[1][1] * g01;
    const m11 = g0Inv[1][0] * g01 + g0Inv[1][1] * g11;
    const traceGeneralized = m00 + m11;
    const detGeneralized = m00 * m11 - m01 * m10;
    const traceC = c00 + c11;
    const detC = c00 * c11 - c01 * c01;
    const generalizedInvariantDiff = Math.hypot(
      traceGeneralized - traceC,
      detGeneralized - detC
    );

    const [eig1, eig2] = eigenvaluesSymmetric2x2(greenLagrangeE);
    const principalStrains: [number, number] = [eig1, eig2];
    const strainFrobeniusNorm = Math.sqrt(
      greenLagrangeE[0][0] * greenLagrangeE[0][0] +
        2 * greenLagrangeE[0][1] * greenLagrangeE[0][1] +
        greenLagrangeE[1][1] * greenLagrangeE[1][1]
    );

    const elMaxEdgeStrain = Math.max(
      Math.abs(edgeRelativeStrains[0]),
      Math.abs(edgeRelativeStrains[1]),
      Math.abs(edgeRelativeStrains[2])
    );

    const spatialDegenerate =
      currentArea <= AREA_DEGENERACY_EPS ||
      l01 <= LENGTH_DEGENERACY_EPS ||
      l12 <= LENGTH_DEGENERACY_EPS ||
      l20 <= LENGTH_DEGENERACY_EPS;

    const angleDeltas: [number, number, number] = spatialDegenerate
      ? [NaN, NaN, NaN]
      : [
          triangleAngle(s01, s02) - refEl.referenceAngles[0],
          triangleAngle(subVec(x0, x1), s12) - refEl.referenceAngles[1],
          triangleAngle(s20, subVec(x1, x2)) - refEl.referenceAngles[2],
        ];

    if (spatialDegenerate) {
      degenerateElementsCount++;
      hasDegenerateSpatial = true;
    } else {
      const elMaxAngle = Math.max(
        Math.abs(angleDeltas[0]),
        Math.abs(angleDeltas[1]),
        Math.abs(angleDeltas[2])
      );
      if (elMaxAngle > maxAbsAngleDeltaRad) maxAbsAngleDeltaRad = elMaxAngle;
    }

    totalCurrentArea += currentArea;
    if (strainFrobeniusNorm > maxStrainFrobeniusNorm) {
      maxStrainFrobeniusNorm = strainFrobeniusNorm;
    }
    weightedSqStrainSum += refEl.referenceArea * strainFrobeniusNorm * strainFrobeniusNorm;
    validWeightAreaSum += refEl.referenceArea;
    if (elMaxEdgeStrain > maxAbsEdgeStrain) maxAbsEdgeStrain = elMaxEdgeStrain;
    const areaDev = Math.abs(areaRatioJ - 1);
    if (areaDev > maxAbsAreaRatioDeviation) maxAbsAreaRatioDeviation = areaDev;

    elements[f] = {
      elementId: refEl.materialFaceId,
      faceIndex: f,
      vertexNodeIds: refEl.vertexNodeIds,
      inputsOrigin,
      methodId,
      domainOfValidity,
      value: {
        currentEdgeLengths: [l01, l12, l20],
        edgeLengthDeltas,
        edgeRelativeStrains,
        angleDeltas,
        currentArea,
        areaDelta,
        areaRatioJ,
        deformationGradientF,
        cauchyGreenC,
        greenLagrangeE,
        generalizedMetricG,
        generalizedInvariantDiff,
        principalStrains,
        strainFrobeniusNorm,
        maxAbsEdgeStrain: elMaxEdgeStrain,
      },
      diagnosticStatus: spatialDegenerate ? 'DEGENERATE_SPATIAL_ELEMENT' : 'OK',
    };
  }

  const globalAreaRatio =
    reference.totalReferenceArea > 0
      ? totalCurrentArea / reference.totalReferenceArea
      : NaN;
  const rmsStrainFrobeniusNorm =
    validWeightAreaSum > 0 ? Math.sqrt(weightedSqStrainSum / validWeightAreaSum) : NaN;

  let diagnosticStatus: MetricDiagnosticStatus = 'OK';
  if (hasDegenerateRef) {
    diagnosticStatus = 'DEGENERATE_REFERENCE_ELEMENT';
  } else if (hasDegenerateSpatial) {
    diagnosticStatus = 'DEGENERATE_SPATIAL_ELEMENT';
  }

  return {
    elementId: reference.modelId,
    inputsOrigin,
    methodId,
    domainOfValidity,
    value: {
      elements,
      totalReferenceArea: reference.totalReferenceArea,
      totalCurrentArea,
      globalAreaRatio,
      maxStrainFrobeniusNorm,
      rmsStrainFrobeniusNorm,
      maxAbsEdgeStrain,
      maxAbsAngleDeltaRad,
      maxAbsAreaRatioDeviation,
    },
    diagnosticStatus,
    degenerateElementsCount,
  };
}

function computeTriangleNormalForCheck(
  positions: Float64Array,
  tri: [number, number, number]
): { normal: Point3D; area: number; valid: boolean } {
  const [i0, i1, i2] = tri;
  const p0 = readPoint(positions, i0);
  const p1 = readPoint(positions, i1);
  const p2 = readPoint(positions, i2);
  if (!isFinitePoint(p0) || !isFinitePoint(p1) || !isFinitePoint(p2)) {
    return { normal: { x: NaN, y: NaN, z: NaN }, area: NaN, valid: false };
  }
  const e01 = subVec(p1, p0);
  const e02 = subVec(p2, p0);
  const cr = crossVec(e01, e02);
  const twice = normVec(cr);
  const area = 0.5 * twice;
  if (!Number.isFinite(area) || area <= AREA_DEGENERACY_EPS) {
    return { normal: { x: NaN, y: NaN, z: NaN }, area, valid: false };
  }
  return {
    normal: { x: cr.x / twice, y: cr.y / twice, z: cr.z / twice },
    area,
    valid: true,
  };
}

/**
 * SPATIAL CHANNEL:
 * Вычисляет пространственные характеристики вложения в R3 (координаты, векторы рёбер, площади,
 * нормали, двугранные углы с учётом неориентируемой переклейки шва, отклонения ориентации)
 * и дискретные кривизны через неизменённый модуль src/math/discreteGeometry.ts.
 */
export function computeSpatialChannelMetrics(
  spatialPositions: Float64Array,
  faces: Array<[number, number, number]>,
  options?: {
    referencePositions?: Float64Array;
    faceIds?: string[];
    surfaceId?: string;
  }
): SpatialChannelReport {
  const inputsOrigin: RepresentationOrigin[] = ['SPATIAL_R3', 'DISCRETE_MESH'];
  const methodId = 'mmgv.spatial-r3-dihedral+discreteGeometry-b1';
  const domainOfValidity =
    'Пространственная триангуляция в R3; двугранные углы и нормали определены на невырожденных треугольниках; дискретные K, |H| требуют внутренних вершин';

  const vertexCount = Math.floor(spatialPositions.length / 3);
  const surfaceId = options?.surfaceId ?? 'spatial-r3::surface';
  const refPositions = options?.referencePositions;
  const hasRef = refPositions !== undefined && refPositions.length === spatialPositions.length;

  const discreteGeometry = computeDiscreteMeshGeometry(spatialPositions, faces);

  const elements: SpatialElementResult[] = new Array(faces.length);
  let totalSpatialArea = 0;
  let degenerateElementsCount = 0;
  let normalDevSum = 0;
  let normalDevCount = 0;
  let maxNormalDeviationFromRefRad = 0;

  interface EdgeIncidence {
    u: number;
    v: number;
    incidences: Array<{ faceIdx: number; forward: boolean }>;
  }
  const edgeMap = new Map<string, EdgeIncidence>();

  for (let f = 0; f < faces.length; f++) {
    const [i0, i1, i2] = faces[f];
    const elementId = options?.faceIds?.[f] ?? `spatial-face::f${f}::${i0}_${i1}_${i2}`;
    const indicesValid =
      i0 >= 0 &&
      i1 >= 0 &&
      i2 >= 0 &&
      i0 < vertexCount &&
      i1 < vertexCount &&
      i2 < vertexCount &&
      i0 !== i1 &&
      i1 !== i2 &&
      i2 !== i0;

    if (!indicesValid) {
      degenerateElementsCount++;
      const nanPt: Point3D = { x: NaN, y: NaN, z: NaN };
      elements[f] = {
        elementId,
        faceIndex: f,
        vertexIndices: [i0, i1, i2],
        inputsOrigin,
        methodId,
        domainOfValidity,
        value: {
          verticesR3: [nanPt, nanPt, nanPt],
          edgeVectors: [nanPt, nanPt, nanPt],
          edgeLengths: [NaN, NaN, NaN],
          area: NaN,
          normal: nanPt,
          normalDeviationFromRefRad: hasRef ? NaN : null,
        },
        diagnosticStatus: 'TOPOLOGY_MISMATCH',
      };
      continue;
    }

    const dirEdges: Array<[number, number]> = [
      [i0, i1],
      [i1, i2],
      [i2, i0],
    ];
    for (const [p, q] of dirEdges) {
      const u = p < q ? p : q;
      const v = p < q ? q : p;
      const key = `${u}_${v}`;
      let rec = edgeMap.get(key);
      if (!rec) {
        rec = { u, v, incidences: [] };
        edgeMap.set(key, rec);
      }
      rec.incidences.push({ faceIdx: f, forward: p === u });
    }

    const p0 = readPoint(spatialPositions, i0);
    const p1 = readPoint(spatialPositions, i1);
    const p2 = readPoint(spatialPositions, i2);

    if (!isFinitePoint(p0) || !isFinitePoint(p1) || !isFinitePoint(p2)) {
      degenerateElementsCount++;
      const nanPt: Point3D = { x: NaN, y: NaN, z: NaN };
      elements[f] = {
        elementId,
        faceIndex: f,
        vertexIndices: [i0, i1, i2],
        inputsOrigin,
        methodId,
        domainOfValidity,
        value: {
          verticesR3: [p0, p1, p2],
          edgeVectors: [nanPt, nanPt, nanPt],
          edgeLengths: [NaN, NaN, NaN],
          area: NaN,
          normal: nanPt,
          normalDeviationFromRefRad: hasRef ? NaN : null,
        },
        diagnosticStatus: 'DEGENERATE_SPATIAL_ELEMENT',
      };
      continue;
    }

    const e01 = subVec(p1, p0);
    const e12 = subVec(p2, p1);
    const e20 = subVec(p0, p2);
    const l01 = normVec(e01);
    const l12 = normVec(e12);
    const l20 = normVec(e20);

    const cr = crossVec(e01, subVec(p2, p0));
    const twiceArea = normVec(cr);
    const area = 0.5 * twiceArea;
    const isDegenerate = !Number.isFinite(area) || area <= AREA_DEGENERACY_EPS;

    const normal: Point3D = isDegenerate
      ? { x: NaN, y: NaN, z: NaN }
      : { x: cr.x / twiceArea, y: cr.y / twiceArea, z: cr.z / twiceArea };

    let normalDev: number | null = null;
    if (hasRef && refPositions) {
      const refCheck = computeTriangleNormalForCheck(refPositions, [i0, i1, i2]);
      if (!isDegenerate && refCheck.valid) {
        normalDev = Math.atan2(
          normVec(crossVec(normal, refCheck.normal)),
          dotVec(normal, refCheck.normal)
        );
        normalDevSum += normalDev;
        normalDevCount++;
        if (normalDev > maxNormalDeviationFromRefRad) {
          maxNormalDeviationFromRefRad = normalDev;
        }
      } else {
        normalDev = NaN;
      }
    }

    if (isDegenerate) {
      degenerateElementsCount++;
    } else {
      totalSpatialArea += area;
    }

    elements[f] = {
      elementId,
      faceIndex: f,
      vertexIndices: [i0, i1, i2],
      inputsOrigin,
      methodId,
      domainOfValidity,
      value: {
        verticesR3: [p0, p1, p2],
        edgeVectors: [e01, e12, e20],
        edgeLengths: [l01, l12, l20],
        area,
        normal,
        normalDeviationFromRefRad: normalDev,
      },
      diagnosticStatus: isDegenerate ? 'DEGENERATE_SPATIAL_ELEMENT' : 'OK',
    };
  }

  // Двугранные углы на внутренних рёбрах (с поправкой tau на возможный шов Мёбиуса)
  const dihedralEdges: SpatialEdgeDihedralResult[] = [];
  let maxDihedralAngleRad = 0;
  let maxDihedralAngleDeltaFromRefRad = 0;
  let dihedralDeltaObserved = false;

  for (const edge of edgeMap.values()) {
    if (edge.incidences.length !== 2) continue;
    const [incA, incB] = edge.incidences;
    const fA = elements[incA.faceIdx];
    const fB = elements[incB.faceIdx];
    const tau: 1 | -1 = incA.forward !== incB.forward ? 1 : -1;
    const edgeId = `spatial-edge::${edge.u}_${edge.v}`;

    if (fA.diagnosticStatus !== 'OK' || fB.diagnosticStatus !== 'OK') {
      dihedralEdges.push({
        elementId: edgeId,
        edgeVertices: [edge.u, edge.v],
        adjacentFaces: [incA.faceIdx, incB.faceIdx],
        inputsOrigin,
        methodId,
        domainOfValidity,
        value: {
          orientationTransitionSign: tau,
          rawNormalDot: NaN,
          dihedralAngleRad: NaN,
          dihedralAngleDeltaFromRefRad: hasRef ? NaN : null,
        },
        diagnosticStatus: 'DEGENERATE_SPATIAL_ELEMENT',
      });
      continue;
    }

    const nA = fA.value.normal;
    const nB = fB.value.normal;
    const rawNormalDot = dotVec(nA, nB);
    const nBAligned: Point3D = { x: tau * nB.x, y: tau * nB.y, z: tau * nB.z };
    const dihedralAngleRad = Math.atan2(
      normVec(crossVec(nA, nBAligned)),
      dotVec(nA, nBAligned)
    );
    if (dihedralAngleRad > maxDihedralAngleRad) {
      maxDihedralAngleRad = dihedralAngleRad;
    }

    let dihedralDelta: number | null = null;
    if (hasRef && refPositions) {
      const refA = computeTriangleNormalForCheck(refPositions, faces[incA.faceIdx]);
      const refB = computeTriangleNormalForCheck(refPositions, faces[incB.faceIdx]);
      if (refA.valid && refB.valid) {
        const refNBAligned: Point3D = {
          x: tau * refB.normal.x,
          y: tau * refB.normal.y,
          z: tau * refB.normal.z,
        };
        const refDihedral = Math.atan2(
          normVec(crossVec(refA.normal, refNBAligned)),
          dotVec(refA.normal, refNBAligned)
        );
        dihedralDelta = Math.abs(dihedralAngleRad - refDihedral);
        dihedralDeltaObserved = true;
        if (dihedralDelta > maxDihedralAngleDeltaFromRefRad) {
          maxDihedralAngleDeltaFromRefRad = dihedralDelta;
        }
      } else {
        dihedralDelta = NaN;
      }
    }

    dihedralEdges.push({
      elementId: edgeId,
      edgeVertices: [edge.u, edge.v],
      adjacentFaces: [incA.faceIdx, incB.faceIdx],
      inputsOrigin,
      methodId,
      domainOfValidity,
      value: {
        orientationTransitionSign: tau,
        rawNormalDot,
        dihedralAngleRad,
        dihedralAngleDeltaFromRefRad: dihedralDelta,
      },
      diagnosticStatus: 'OK',
    });
  }

  let maxVertexDisplacementFromRef: number | null = null;
  if (hasRef && refPositions) {
    let maxDisp = 0;
    for (let v = 0; v < vertexCount; v++) {
      const pCurr = readPoint(spatialPositions, v);
      const pRef = readPoint(refPositions, v);
      if (isFinitePoint(pCurr) && isFinitePoint(pRef)) {
        const d = normVec(subVec(pCurr, pRef));
        if (d > maxDisp) maxDisp = d;
      }
    }
    maxVertexDisplacementFromRef = maxDisp;
  }

  const diagnosticStatus: MetricDiagnosticStatus =
    degenerateElementsCount > 0 ? 'DEGENERATE_SPATIAL_ELEMENT' : 'OK';

  return {
    elementId: surfaceId,
    inputsOrigin,
    methodId,
    domainOfValidity,
    value: {
      positionsR3: new Float64Array(spatialPositions),
      elements,
      dihedralEdges,
      totalSpatialArea,
      maxNormalDeviationFromRefRad: hasRef
        ? normalDevCount > 0
          ? maxNormalDeviationFromRefRad
          : NaN
        : null,
      meanNormalDeviationFromRefRad: hasRef
        ? normalDevCount > 0
          ? normalDevSum / normalDevCount
          : NaN
        : null,
      maxDihedralAngleRad,
      maxDihedralAngleDeltaFromRefRad: hasRef
        ? dihedralDeltaObserved
          ? maxDihedralAngleDeltaFromRefRad
          : 0
        : null,
      maxVertexDisplacementFromRef,
      discreteGeometry,
    },
    diagnosticStatus,
    degenerateElementsCount,
  };
}

/**
 * Формирует записи VerificationProvenance для каналов Material / Spatial и их кросс-проверки.
 */
export function createMaterialSpatialProvenanceEntries(
  materialChannel: MaterialChannelReport,
  spatialChannel: SpatialChannelReport
): VerificationProvenance[] {
  const matOk = materialChannel.diagnosticStatus === 'OK';
  const spaOk = spatialChannel.diagnosticStatus === 'OK';

  const isoPassed =
    matOk &&
    spaOk &&
    materialChannel.value.maxStrainFrobeniusNorm <= 1e-10 &&
    materialChannel.value.maxAbsAreaRatioDeviation <= 1e-10;

  return [
    {
      checkId: 'MMGV-MAT-01',
      name: 'Material Channel CST Deformation & Area Ratio',
      sourceModule: 'src/mmgv/materialSpatialMetrics.ts',
      sourceSymbol: 'computeMaterialChannelMetrics',
      inputsOrigin: materialChannel.inputsOrigin,
      referenceOrigin: [],
      targetSubjectOrigin: 'MATERIAL',
      mathModel: 'Piecewise-flat reference metric G_0 и CST-тензор Грина-Лагранжа E = 0.5(F^T F - I)',
      methodId: materialChannel.methodId,
      domainOfValidity: materialChannel.domainOfValidity,
      primaryRouteNodes: ['mmgv.buildMaterialReference', 'mmgv.computeMaterialChannelMetrics'],
      referenceRouteNodes: [],
      dependsOn: [],
      claimedClass: 'SELF_CONSISTENCY',
      isIndependentProven: true,
      coverageRatio: 1.0,
      epistemicTag: 'VERIFIED-NUM',
      tolerance: 1e-10,
      residual: materialChannel.value.maxStrainFrobeniusNorm,
      rawTestStatus: matOk ? 'PASSED' : 'FAILED',
    },
    {
      checkId: 'MMGV-SPA-01',
      name: 'Spatial Channel R3 Normals, Dihedral Angles & Discrete Curvature',
      sourceModule: 'src/mmgv/materialSpatialMetrics.ts',
      sourceSymbol: 'computeSpatialChannelMetrics',
      inputsOrigin: spatialChannel.inputsOrigin,
      referenceOrigin: [],
      targetSubjectOrigin: 'SPATIAL_R3',
      mathModel: 'Вложение в R3: нормали, двугранные углы (с учётом знака tau) и дискретные K/|H| из discreteGeometry.ts',
      methodId: spatialChannel.methodId,
      domainOfValidity: spatialChannel.domainOfValidity,
      primaryRouteNodes: [
        'mmgv.computeSpatialChannelMetrics',
        'discreteGeometry.computeDiscreteMeshGeometry',
      ],
      referenceRouteNodes: [],
      dependsOn: [],
      claimedClass: 'SELF_CONSISTENCY',
      isIndependentProven: true,
      coverageRatio: 1.0,
      epistemicTag: 'VERIFIED-NUM',
      tolerance: null,
      residual: spatialChannel.value.discreteGeometry.summary.gaussBonnetResidual,
      rawTestStatus: spaOk ? 'PASSED' : 'FAILED',
    },
    {
      checkId: 'MMGV-ISO-01',
      name: 'Material vs Spatial Channel Separation (Isometric Stability)',
      sourceModule: 'src/mmgv/materialSpatialMetrics.ts',
      sourceSymbol: 'evaluateMaterialAndSpatialChannels',
      inputsOrigin: ['MATERIAL', 'DISCRETE_MESH'],
      referenceOrigin: ['SPATIAL_R3', 'DISCRETE_MESH'],
      targetSubjectOrigin: 'MATERIAL',
      mathModel: 'Раздельный контроль материальной инвариантности (E≈0, J≈1) при изменении пространственной геометрии в R3',
      referenceMathModel: 'Пространственные нормали, двугранные углы и смещения вершин в R3',
      methodId: materialChannel.methodId,
      referenceMethodId: spatialChannel.methodId,
      domainOfValidity: 'Изометрические деформации и сгибы с общим комплексом faces',
      primaryRouteNodes: ['mmgv.computeMaterialChannelMetrics'],
      referenceRouteNodes: ['mmgv.computeSpatialChannelMetrics'],
      sharedObjectRootNodes: ['mesh:shared-triangulation-topology'],
      dependsOn: ['MMGV-MAT-01', 'MMGV-SPA-01'],
      claimedClass: 'CROSS_ORIGIN',
      isIndependentProven: true,
      coverageRatio: 1.0,
      epistemicTag: 'VERIFIED-NUM',
      tolerance: 1e-10,
      residual: materialChannel.value.maxStrainFrobeniusNorm,
      rawTestStatus: isoPassed ? 'PASSED' : 'FAILED',
    },
  ];
}

/**
 * Комплексная оценка двух раздельных каналов (Material Channel + Spatial Channel)
 * и регистрация их происхождения в Provenance Registry Stage 1.1.
 */
export function evaluateMaterialAndSpatialChannels(
  reference: MaterialReferenceModel,
  spatialPositions: Float64Array
): MaterialSpatialEvaluationBundle {
  const materialChannel = computeMaterialChannelMetrics(reference, spatialPositions);
  const spatialChannel = computeSpatialChannelMetrics(spatialPositions, reference.faces, {
    referencePositions: reference.referencePositions,
    faceIds: reference.elements.map((e) => e.materialFaceId),
    surfaceId: reference.modelId,
  });

  const provenanceEntries = createMaterialSpatialProvenanceEntries(
    materialChannel,
    spatialChannel
  );
  const provenanceReport = auditProvenanceRegistry(provenanceEntries);

  return {
    materialChannel,
    spatialChannel,
    provenanceReport,
  };
}

/**
 * Генерирует эталонную плоскую полосу и её точный изометрический изгиб по линиям сгиба (hinge folding):
 * каждый треугольник поворачивается жёстко вокруг поперечного ребра сгиба, сохраняя все длины рёбер
 * с машинной точностью (~1e-15), при этом нормали, двугранные углы и R3-координаты существенно меняются.
 */
export function createIsometricHingeFoldStrip(
  segmentsU: number,
  length = 2.0,
  width = 0.8,
  totalBendAngleRad = Math.PI / 2,
  segmentsV = 1
): {
  referencePositions: Float64Array;
  bentPositions: Float64Array;
  faces: Array<[number, number, number]>;
  nodeIds: string[];
  faceIds: string[];
} {
  const colsU = segmentsU + 1;
  const rowsV = segmentsV + 1;
  const vertexCount = colsU * rowsV;
  const referencePositions = new Float64Array(vertexCount * 3);
  const bentPositions = new Float64Array(vertexCount * 3);
  const nodeIds: string[] = new Array(vertexCount);

  const ds = length / segmentsU;
  const dTheta = totalBendAngleRad / segmentsU;

  // Накопленное положение и ориентация шарнира в плоскости (x, z) при ширине вдоль y
  let curX = 0;
  let curZ = 0;
  let curAngle = 0;

  for (let i = 0; i < colsU; i++) {
    const xFlat = i * ds;
    for (let j = 0; j < rowsV; j++) {
      const idx = i * rowsV + j;
      const y = (-0.5 + j / segmentsV) * width;
      nodeIds[idx] = `strip-node::u${i}_v${j}`;

      referencePositions[idx * 3] = xFlat;
      referencePositions[idx * 3 + 1] = y;
      referencePositions[idx * 3 + 2] = 0;

      bentPositions[idx * 3] = curX;
      bentPositions[idx * 3 + 1] = y;
      bentPositions[idx * 3 + 2] = curZ;
    }

    if (i < segmentsU) {
      curAngle += dTheta;
      curX += ds * Math.cos(curAngle);
      curZ += ds * Math.sin(curAngle);
    }
  }

  const faces: Array<[number, number, number]> = [];
  const faceIds: string[] = [];
  for (let i = 0; i < segmentsU; i++) {
    for (let j = 0; j < segmentsV; j++) {
      const a = i * rowsV + j;
      const b = i * rowsV + j + 1;
      const c = (i + 1) * rowsV + j + 1;
      const d = (i + 1) * rowsV + j;
      faces.push([a, b, d]);
      faceIds.push(`strip-face::seg${i}_v${j}_t0`);
      faces.push([b, c, d]);
      faceIds.push(`strip-face::seg${i}_v${j}_t1`);
    }
  }

  return {
    referencePositions,
    bentPositions,
    faces,
    nodeIds,
    faceIds,
  };
}
