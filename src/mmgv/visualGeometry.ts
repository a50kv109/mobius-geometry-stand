/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { MobiusParams, Point3D } from '../types';
import { computeLocalMetrics, evaluateMobiusPosition } from '../math/mobius';
import { validateGridParams } from '../math/topology';
import { createSurfaceTopologySpec } from '../math/topologyMode';
import {
  asMaterialFaceId,
  type MaterialFaceId,
  type MeshFaceId,
} from './types';
import {
  buildMaterialReferenceFromMobiusParams,
} from './materialSpatialMetrics';
import {
  createMobiusRepresentationBus,
  createSplitSeamMobiusRepresentationBus,
  type ElementInspectorPassport,
  type GeometryRepresentationBus,
} from './representationBus';
import {
  auditMobiusSeam,
  type SeamAuditReport,
} from './seamAudit';

// ============================================================================
// ТИПЫ СЛОЯ ВИЗУАЛЬНОЙ ГЕОМЕТРИИ (STAGE 5)
// ============================================================================

export type MeshDisplayMode =
  | 'smooth'
  | 'wireframe'
  | 'surface_wireframe'
  | 'vertices'
  | 'triangular_mesh';

export type VisualColorChannel = 'ANALYTICAL' | 'MATERIAL' | 'SPATIAL_R3';

export type VisualColorMode =
  // Аналитика R2.1
  | 'gaussian'
  | 'mean'
  | 'u_param'
  | 'v_param'
  // Material Deformation Map (строго Material Channel)
  | 'edge_strain'
  | 'green_lagrange'
  | 'area_ratio'
  | 'shear_strain'
  // Spatial Geometry Map (строго Spatial Channel + discreteGeometry)
  | 'discrete_gaussian'
  | 'discrete_mean'
  | 'normal_deviation'
  | 'dihedral_angle';

export type SpatialTestDeformationMode =
  | 'canonical'
  | 'radial_pull'
  | 'shear_twist'
  | 'intentional_cut'
  | 'normal_bend';

export interface VisualControlSettings {
  displayMode: MeshDisplayMode;
  colorMode: VisualColorMode;
  surfaceOpacity: number;
  showMeshEdges: boolean;
  showVertices: boolean;
  highlightSeam: boolean;
  showLocalAxes: boolean;
  vertexScale: number;
  spatialTestMode: SpatialTestDeformationMode;
}

export interface VisualLegendStop {
  t: number;
  hex: string;
}

export interface VisualLegendInfo {
  channel: VisualColorChannel;
  mode: VisualColorMode;
  min: number;
  max: number;
  zeroAnchor: number | null;
  unit: string;
  isUniformZero: boolean;
  stops: VisualLegendStop[];
}

export interface VisualColorBufferResult {
  colors: Float32Array;
  values: Float64Array;
  legend: VisualLegendInfo;
}

export interface VisualGeometryBundle {
  params: MobiusParams;
  spatialTestMode: SpatialTestDeformationMode;
  bus: GeometryRepresentationBus;
  seamAudit: SeamAuditReport;
  faceCount: number;
  vertexCount: number;
  /** 3 угла треугольника * 3 координаты (faceCount * 9), строго порядок MMGV faces */
  positions: Float32Array;
  flatNormals: Float32Array;
  smoothNormals: Float32Array;
  /** Параметрические координаты (u, v) углов треугольника в [0, 2π] × [-1, 1] (faceCount * 6) */
  paramCoords: Float32Array;
  faceCentersR3: Float32Array;
  faceUVs: Array<[[number, number], [number, number], [number, number]]>;
  regularEdgePositions: Float32Array;
  seamEdgePositions: Float32Array;
  vertexPositions: Float32Array;
  faceMaterialIds: MaterialFaceId[];
  faceMeshIds: MeshFaceId[];
  seamVertexCount: number;
}

export interface VisualFaceHighlight {
  faceIndex: number;
  materialFaceId: MaterialFaceId;
  meshFaceId: MeshFaceId;
  cornersR3: [Point3D, Point3D, Point3D];
  cornersUV: [[number, number], [number, number], [number, number]];
  centroidR3: Point3D;
  centroidUV: { u: number; v: number };
  normalR3: Point3D;
  localAxes: {
    origin: Point3D;
    t1: Point3D;
    t2: Point3D;
    normal: Point3D;
  };
  neighborFaceIndices: number[];
  neighborCornersR3: Array<[Point3D, Point3D, Point3D]>;
  neighborCornersUV: Array<[[number, number], [number, number], [number, number]]>;
  neighborMaterialFaceIds: MaterialFaceId[];
  passport: ElementInspectorPassport | null;
}

export const DEFAULT_VISUAL_SETTINGS: VisualControlSettings = {
  displayMode: 'surface_wireframe',
  colorMode: 'gaussian',
  surfaceOpacity: 1.0,
  showMeshEdges: true,
  showVertices: false,
  highlightSeam: true,
  showLocalAxes: false,
  vertexScale: 1.0,
  spatialTestMode: 'canonical',
};

export function getVisualColorChannel(mode: VisualColorMode): VisualColorChannel {
  if (
    mode === 'edge_strain' ||
    mode === 'green_lagrange' ||
    mode === 'area_ratio' ||
    mode === 'shear_strain'
  ) {
    return 'MATERIAL';
  }
  if (
    mode === 'discrete_gaussian' ||
    mode === 'discrete_mean' ||
    mode === 'normal_deviation' ||
    mode === 'dihedral_angle'
  ) {
    return 'SPATIAL_R3';
  }
  return 'ANALYTICAL';
}

export function isDeformedColorMapPreferred(mode: VisualColorMode): boolean {
  return getVisualColorChannel(mode) === 'MATERIAL';
}

export function normalizeLegacyColorMode(legacy: string): VisualColorMode {
  if (legacy === 'wireframe') return 'gaussian';
  if (
    legacy === 'gaussian' ||
    legacy === 'mean' ||
    legacy === 'u_param' ||
    legacy === 'v_param'
  ) {
    return legacy;
  }
  return 'gaussian';
}

// ============================================================================
// ЦВЕТОВЫЕ ШКАЛЫ (PERCEPTUAL & ZERO-ANCHORED)
// ============================================================================

type RGB = [number, number, number];

const NEUTRAL_ZERO_RGB: RGB = [0.165, 0.435, 0.565]; // #2a6f90 — спокойный эталон без деформации

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp01(t: number): number {
  return t < 0 ? 0 : t > 1 ? 1 : t;
}

function rgbToHex([r, g, b]: RGB): string {
  const h = (x: number) =>
    Math.round(clamp01(x) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`;
}

function sampleStops(stops: Array<{ t: number; rgb: RGB }>, t: number): RGB {
  const x = clamp01(t);
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (x >= a.t && x <= b.t) {
      const span = b.t - a.t;
      const u = span > 1e-12 ? (x - a.t) / span : 0;
      return [lerp(a.rgb[0], b.rgb[0], u), lerp(a.rgb[1], b.rgb[1], u), lerp(a.rgb[2], b.rgb[2], u)];
    }
  }
  return stops[stops.length - 1].rgb;
}

const SEQUENTIAL_STRAIN_STOPS: Array<{ t: number; rgb: RGB }> = [
  { t: 0.0, rgb: NEUTRAL_ZERO_RGB },
  { t: 0.25, rgb: [0.18, 0.72, 0.65] },
  { t: 0.55, rgb: [0.92, 0.76, 0.20] },
  { t: 0.80, rgb: [0.96, 0.42, 0.16] },
  { t: 1.0, rgb: [0.88, 0.12, 0.26] },
];

const DIVERGING_STRAIN_STOPS: Array<{ t: number; rgb: RGB }> = [
  { t: 0.0, rgb: [0.12, 0.28, 0.88] }, // сжатие
  { t: 0.28, rgb: [0.15, 0.58, 0.86] },
  { t: 0.5, rgb: NEUTRAL_ZERO_RGB },    // 0 / Ref
  { t: 0.72, rgb: [0.95, 0.68, 0.18] },
  { t: 1.0, rgb: [0.90, 0.16, 0.22] },  // растяжение
];

const SPATIAL_CURVATURE_STOPS: Array<{ t: number; rgb: RGB }> = [
  { t: 0.0, rgb: [0.09, 0.24, 0.64] },
  { t: 0.3, rgb: [0.10, 0.64, 0.78] },
  { t: 0.55, rgb: [0.22, 0.80, 0.52] },
  { t: 0.8, rgb: [0.96, 0.68, 0.16] },
  { t: 1.0, rgb: [0.92, 0.18, 0.26] },
];

function sampleAnalyticalHeatmapRgb(norm: number): RGB {
  const t = clamp01(norm);
  return [
    clamp01(1.5 * t - 0.1),
    clamp01(1.15 - 2.0 * Math.abs(t - 0.5)),
    clamp01(1.4 * (1 - t)),
  ];
}

// ============================================================================
// ПРОСТРАНСТВЕННЫЕ ТЕСТОВЫЕ ДЕФОРМАЦИИ R3 (БЕЗ МУТАЦИИ MobiusParams)
// ============================================================================

function wrapSignedAngleDiff(a: number, center: number): number {
  let d = a - center;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

export function generateSpatialTestPositions(
  params: MobiusParams,
  mode: Exclude<SpatialTestDeformationMode, 'intentional_cut'>
): Float64Array {
  const ref = buildMaterialReferenceFromMobiusParams(params);
  const out = new Float64Array(ref.referencePositions);
  if (mode === 'canonical') {
    return out;
  }

  const nu = params.nu;
  const nv = params.nv;
  const stride = nv + 1;

  for (let i = 0; i < nu; i++) {
    const u = (i / nu) * 2 * Math.PI;
    for (let j = 0; j <= nv; j++) {
      const v = -1 + (j / nv) * 2;
      const idx = i * stride + j;
      const base = idx * 3;
      const px = out[base];
      const py = out[base + 1];
      const pz = out[base + 2];

      if (mode === 'radial_pull') {
        const du = wrapSignedAngleDiff(u, Math.PI * 0.75);
        const radiusU = 1.5;
        if (Math.abs(du) < radiusU) {
          const cu = Math.cos((Math.PI * du) / (2 * radiusU));
          const w = cu * cu * cu * cu * Math.exp(-0.65 * v * v);
          const metrics = computeLocalMetrics(u, v, params);
          const rad = Math.hypot(px, py) || 1;
          const dirX = metrics.isRegular ? metrics.normal.x * 0.55 + (px / rad) * 0.65 : px / rad;
          const dirY = metrics.isRegular ? metrics.normal.y * 0.55 + (py / rad) * 0.65 : py / rad;
          const dirZ = metrics.isRegular ? metrics.normal.z * 0.55 + 0.15 : 0.2;
          const amp = 0.32 * params.W * w;
          out[base] = px + dirX * amp;
          out[base + 1] = py + dirY * amp;
          out[base + 2] = pz + dirZ * amp;
        }
      } else if (mode === 'shear_twist') {
        const du = wrapSignedAngleDiff(u, Math.PI * 1.25);
        const radiusU = 1.65;
        if (Math.abs(du) < radiusU) {
          const cu = Math.cos((Math.PI * du) / (2 * radiusU));
          const env = cu * cu * cu * cu;
          const metrics = computeLocalMetrics(u, v, params);
          const ruLen = Math.hypot(metrics.ru.x, metrics.ru.y, metrics.ru.z) || 1;
          const tU = {
            x: metrics.ru.x / ruLen,
            y: metrics.ru.y / ruLen,
            z: metrics.ru.z / ruLen,
          };
          const shearShift = 0.36 * params.W * v * env;
          const pinch = -0.16 * params.W * Math.sin(u) * env;
          out[base] = px + tU.x * shearShift + metrics.normal.x * pinch;
          out[base + 1] = py + tU.y * shearShift + metrics.normal.y * pinch;
          out[base + 2] = pz + tU.z * shearShift + metrics.normal.z * pinch;
        }
      } else if (mode === 'normal_bend') {
        const metrics = computeLocalMetrics(u, v, params);
        const bend = 0.45 * Math.sin(u * 1.5);
        const nx = metrics.isRegular ? metrics.normal.x : 0;
        const ny = metrics.isRegular ? metrics.normal.y : 0;
        const nz = metrics.isRegular ? metrics.normal.z : 1;
        out[base] = px + nx * bend * params.W;
        out[base + 1] = py + ny * bend * params.W;
        out[base + 2] = pz + nz * bend * params.W;
      }
    }
  }

  return out;
}

// ============================================================================
// ПОСТРОЕНИЕ ВИЗУАЛЬНОЙ ГЕОМЕТРИИ СТРОГО ИЗ MMGV GEOMETRY REPRESENTATION BUS
// ============================================================================

function computeTriangleUVs(
  faceIndex: number,
  nu: number,
  nv: number
): [[number, number], [number, number], [number, number]] {
  const cellIdx = Math.floor(faceIndex / 2);
  const i = Math.floor(cellIdx / nv);
  const j = cellIdx % nv;
  const isUpper = faceIndex % 2 === 1;

  const u0 = (i / nu) * 2 * Math.PI;
  const u1 = ((i + 1) / nu) * 2 * Math.PI;
  const v0 = -1 + (j / nv) * 2;
  const v1 = -1 + ((j + 1) / nv) * 2;

  if (!isUpper) {
    return [
      [u0, v0],
      [u0, v1],
      [u1, v0],
    ];
  }
  return [
    [u0, v1],
    [u1, v1],
    [u1, v0],
  ];
}

function isSeamMaterialNodeId(
  nodeId: string,
  nu: number,
  nv: number,
  topologyMode: 'mobius' | 'orientable-annulus'
): boolean {
  return nodeId.startsWith(`mesh-vertex::${topologyMode}::nu${nu}-nv${nv}::u0_v`);
}

export function buildVisualGeometryBundle(
  params: MobiusParams,
  spatialTestMode: SpatialTestDeformationMode = 'canonical'
): VisualGeometryBundle {
  const gridCheck = validateGridParams(params);
  if (gridCheck.status !== 'OK') {
    throw new Error(`Invalid grid parameters for VisualGeometryBundle: ${gridCheck.errors.join(' ')}`);
  }
  const topology = createSurfaceTopologySpec(params.n);

  let bus: GeometryRepresentationBus;
  let seamAudit: SeamAuditReport;

  if (spatialTestMode === 'intentional_cut') {
    bus = createSplitSeamMobiusRepresentationBus(params, {
      seamOpeningOffsetR3: {
        x: 0.24 * params.W,
        y: -0.16 * params.W,
        z: 0.22 * params.W,
      },
    });
    seamAudit = auditMobiusSeam({ bus, seamMode: 'INTENTIONAL_CUT' });
  } else {
    const spatialPositions =
      spatialTestMode === 'canonical'
        ? undefined
        : generateSpatialTestPositions(params, spatialTestMode);
    bus = createMobiusRepresentationBus(params, spatialPositions);
    seamAudit = auditMobiusSeam({ bus, seamMode: 'CLOSED_SEAM' });
  }

  const discrete = bus.getRepresentation('DISCRETE_MESH')!;
  const spatial = bus.getRepresentation('SPATIAL_R3')!;
  const material = bus.getRepresentation('MATERIAL')!;

  const faces = discrete.faces;
  const faceCount = faces.length;
  const vertexCount = discrete.vertexCount;
  const posR3 = spatial.channelReport.value.positionsR3;
  const spaElements = spatial.channelReport.value.elements;

  const positions = new Float32Array(faceCount * 9);
  const flatNormals = new Float32Array(faceCount * 9);
  const smoothNormals = new Float32Array(faceCount * 9);
  const paramCoords = new Float32Array(faceCount * 6);
  const faceCentersR3 = new Float32Array(faceCount * 3);
  const faceUVs: Array<[[number, number], [number, number], [number, number]]> = new Array(faceCount);
  const faceMaterialIds: MaterialFaceId[] = new Array(faceCount);
  const faceMeshIds: MeshFaceId[] = new Array(faceCount);

  // Сначала накапливаем согласованные нормали на вершинах для плавного режима Smooth Surface
  const vertNormalAccum = new Float64Array(vertexCount * 3);
  const vertRefNormal = new Float64Array(vertexCount * 3);
  const hasVertRef = new Uint8Array(vertexCount);

  for (let f = 0; f < faceCount; f++) {
    const [i0, i1, i2] = faces[f];
    const spaEl = spaElements[f];
    const n = spaEl?.value.normal ?? { x: 0, y: 0, z: 1 };
    const area = Number.isFinite(spaEl?.value.area) ? spaEl!.value.area : 1;
    const nx = Number.isFinite(n.x) ? n.x : 0;
    const ny = Number.isFinite(n.y) ? n.y : 0;
    const nz = Number.isFinite(n.z) ? n.z : 1;

    for (const vIdx of [i0, i1, i2]) {
      const vb = vIdx * 3;
      if (hasVertRef[vIdx] === 0) {
        hasVertRef[vIdx] = 1;
        vertRefNormal[vb] = nx;
        vertRefNormal[vb + 1] = ny;
        vertRefNormal[vb + 2] = nz;
      }
      const dotRef =
        nx * vertRefNormal[vb] + ny * vertRefNormal[vb + 1] + nz * vertRefNormal[vb + 2];
      const sign = dotRef < 0 ? -1 : 1;
      vertNormalAccum[vb] += sign * nx * area;
      vertNormalAccum[vb + 1] += sign * ny * area;
      vertNormalAccum[vb + 2] += sign * nz * area;
    }
  }

  for (let v = 0; v < vertexCount; v++) {
    const vb = v * 3;
    const len = Math.hypot(vertNormalAccum[vb], vertNormalAccum[vb + 1], vertNormalAccum[vb + 2]);
    if (len > 1e-12) {
      vertNormalAccum[vb] /= len;
      vertNormalAccum[vb + 1] /= len;
      vertNormalAccum[vb + 2] /= len;
    } else {
      vertNormalAccum[vb] = 0;
      vertNormalAccum[vb + 1] = 0;
      vertNormalAccum[vb + 2] = 1;
    }
  }

  for (let f = 0; f < faceCount; f++) {
    const [i0, i1, i2] = faces[f];
    const spaEl = spaElements[f];
    const fn = spaEl?.value.normal ?? { x: 0, y: 0, z: 1 };
    const fnx = Number.isFinite(fn.x) ? fn.x : 0;
    const fny = Number.isFinite(fn.y) ? fn.y : 0;
    const fnz = Number.isFinite(fn.z) ? fn.z : 1;

    const corners = [i0, i1, i2];
    const uvs = computeTriangleUVs(f, params.nu, params.nv);
    faceUVs[f] = uvs;
    faceMaterialIds[f] = asMaterialFaceId(material.reference.elements[f].materialFaceId);
    faceMeshIds[f] = discrete.meshFaceIds[f];

    let cx = 0;
    let cy = 0;
    let cz = 0;

    for (let k = 0; k < 3; k++) {
      const vIdx = corners[k];
      const vb = vIdx * 3;
      const outV = (f * 3 + k) * 3;
      const px = posR3[vb];
      const py = posR3[vb + 1];
      const pz = posR3[vb + 2];

      positions[outV] = px;
      positions[outV + 1] = py;
      positions[outV + 2] = pz;

      cx += px;
      cy += py;
      cz += pz;

      flatNormals[outV] = fnx;
      flatNormals[outV + 1] = fny;
      flatNormals[outV + 2] = fnz;

      // Выравниваем smooth-нормаль в том же полупространстве, что и грань (важно у антипериодического шва)
      const snx = vertNormalAccum[vb];
      const sny = vertNormalAccum[vb + 1];
      const snz = vertNormalAccum[vb + 2];
      const align = snx * fnx + sny * fny + snz * fnz < 0 ? -1 : 1;
      smoothNormals[outV] = snx * align;
      smoothNormals[outV + 1] = sny * align;
      smoothNormals[outV + 2] = snz * align;

      const outUv = (f * 3 + k) * 2;
      paramCoords[outUv] = uvs[k][0];
      paramCoords[outUv + 1] = uvs[k][1];
    }

    faceCentersR3[f * 3] = cx / 3;
    faceCentersR3[f * 3 + 1] = cy / 3;
    faceCentersR3[f * 3 + 2] = cz / 3;
  }

  // Строим буферы рёбер напрямую из DISCRETE_MESH edgeById (без WireframeGeometry!)
  const regEdges: number[] = [];
  const seamEdges: number[] = [];

  for (const edgeRec of discrete.edgeById.values()) {
    const [va, vb] = edgeRec.vertices;
    const matA = material.reference.nodeRefs[va]?.materialNodeId ?? '';
    const matB = material.reference.nodeRefs[vb]?.materialNodeId ?? '';
    const isSeamEdge =
      isSeamMaterialNodeId(matA, params.nu, params.nv, topology.mode) &&
      isSeamMaterialNodeId(matB, params.nu, params.nv, topology.mode);

    const a3 = va * 3;
    const b3 = vb * 3;
    const target = isSeamEdge ? seamEdges : regEdges;
    target.push(
      posR3[a3],
      posR3[a3 + 1],
      posR3[a3 + 2],
      posR3[b3],
      posR3[b3 + 1],
      posR3[b3 + 2]
    );
  }

  const vertexPositions = new Float32Array(vertexCount * 3);
  for (let v = 0; v < vertexCount * 3; v++) {
    vertexPositions[v] = posR3[v];
  }

  return {
    params: { ...params },
    spatialTestMode,
    bus,
    seamAudit,
    faceCount,
    vertexCount,
    positions,
    flatNormals,
    smoothNormals,
    paramCoords,
    faceCentersR3,
    faceUVs,
    regularEdgePositions: new Float32Array(regEdges),
    seamEdgePositions: new Float32Array(seamEdges),
    vertexPositions,
    faceMaterialIds,
    faceMeshIds,
    seamVertexCount: params.nv + 1,
  };
}

// ============================================================================
// ВЫЧИСЛЕНИЕ ЦВЕТОВОЙ КАРТЫ ТРЕУГОЛЬНИКОВ (STRICT CHANNEL SEPARATION)
// ============================================================================

export function computeVisualFaceColors(
  bundle: VisualGeometryBundle,
  colorMode: VisualColorMode
): VisualColorBufferResult {
  const { faceCount, bus, faceUVs, params } = bundle;
  const channel = getVisualColorChannel(colorMode);
  const discrete = bus.getRepresentation('DISCRETE_MESH')!;
  const matReport = bus.getMaterialChannelReport()!;
  const spaReport = bus.getSpatialChannelReport()!;

  const values = new Float64Array(faceCount);
  const colors = new Float32Array(faceCount * 9);

  // Предвычисление максимального двугранного угла на каждую грань для режима dihedral_angle
  let maxDihedralByFace: Float64Array | null = null;
  if (colorMode === 'dihedral_angle') {
    maxDihedralByFace = new Float64Array(faceCount);
    for (const de of spaReport.value.dihedralEdges) {
      if (de.diagnosticStatus !== 'OK' || !Number.isFinite(de.value.dihedralAngleRad)) continue;
      const deg = de.value.dihedralAngleRad * (180 / Math.PI);
      const [f0, f1] = de.adjacentFaces;
      if (f0 >= 0 && f0 < faceCount && deg > maxDihedralByFace[f0]) maxDihedralByFace[f0] = deg;
      if (f1 >= 0 && f1 < faceCount && deg > maxDihedralByFace[f1]) maxDihedralByFace[f1] = deg;
    }
  }

  for (let f = 0; f < faceCount; f++) {
    const uvs = faceUVs[f];
    const uCent = (uvs[0][0] + uvs[1][0] + uvs[2][0]) / 3;
    const vCent = (uvs[0][1] + uvs[1][1] + uvs[2][1]) / 3;

    if (colorMode === 'gaussian' || colorMode === 'mean') {
      const m = computeLocalMetrics(uCent, vCent, params);
      values[f] = colorMode === 'gaussian' ? m.K : m.absH;
    } else if (colorMode === 'u_param') {
      values[f] = uCent;
    } else if (colorMode === 'v_param') {
      values[f] = vCent;
    } else if (channel === 'MATERIAL') {
      const matEl = matReport.value.elements[f];
      if (!matEl || matEl.diagnosticStatus !== 'OK') {
        values[f] = NaN;
      } else if (colorMode === 'edge_strain') {
        const eps = matEl.value.edgeRelativeStrains;
        let dom = eps[0];
        if (Math.abs(eps[1]) > Math.abs(dom)) dom = eps[1];
        if (Math.abs(eps[2]) > Math.abs(dom)) dom = eps[2];
        values[f] = dom;
      } else if (colorMode === 'green_lagrange') {
        values[f] = matEl.value.strainFrobeniusNorm;
      } else if (colorMode === 'area_ratio') {
        values[f] = matEl.value.areaRatioJ;
      } else {
        // Максимальная инвариантная сдвиговая деформация gamma_max = lambda_1 - lambda_2
        const [l1, l2] = matEl.value.principalStrains;
        values[f] = Math.abs(l1 - l2);
      }
    } else {
      // SPATIAL_R3 строго из SpatialChannelReport + discreteGeometry.ts
      const [i0, i1, i2] = discrete.faces[f];
      const discGeo = spaReport.value.discreteGeometry;
      if (colorMode === 'discrete_gaussian') {
        let sum = 0;
        let cnt = 0;
        for (const vi of [i0, i1, i2]) {
          const val = discGeo.gaussianCurvature[vi];
          if (Number.isFinite(val)) {
            sum += val;
            cnt++;
          }
        }
        values[f] = cnt > 0 ? sum / cnt : NaN;
      } else if (colorMode === 'discrete_mean') {
        let sum = 0;
        let cnt = 0;
        for (const vi of [i0, i1, i2]) {
          const val = discGeo.absMeanCurvature[vi];
          if (Number.isFinite(val)) {
            sum += val;
            cnt++;
          }
        }
        values[f] = cnt > 0 ? sum / cnt : NaN;
      } else if (colorMode === 'normal_deviation') {
        const dev = spaReport.value.elements[f]?.value.normalDeviationFromRefRad;
        values[f] = dev !== null && Number.isFinite(dev) ? dev * (180 / Math.PI) : 0;
      } else {
        values[f] = maxDihedralByFace ? maxDihedralByFace[f] : 0;
      }
    }
  }

  let minVal = Infinity;
  let maxVal = -Infinity;
  for (let f = 0; f < faceCount; f++) {
    const val = values[f];
    if (Number.isFinite(val)) {
      if (val < minVal) minVal = val;
      if (val > maxVal) maxVal = val;
    }
  }
  if (!Number.isFinite(minVal) || !Number.isFinite(maxVal)) {
    minVal = 0;
    maxVal = 0;
  }

  const unit =
    colorMode === 'u_param'
      ? 'rad'
      : colorMode === 'area_ratio'
      ? 'A/A₀'
      : colorMode === 'normal_deviation' || colorMode === 'dihedral_angle'
      ? '°'
      : colorMode === 'gaussian' || colorMode === 'discrete_gaussian'
      ? '1/L²'
      : colorMode === 'mean' || colorMode === 'discrete_mean'
      ? '1/L'
      : '';

  const zeroAnchor: number | null =
    colorMode === 'area_ratio'
      ? 1.0
      : channel === 'MATERIAL' || colorMode === 'normal_deviation'
      ? 0.0
      : null;

  const refBaseline = zeroAnchor ?? 0;
  const maxDiffFromBaseline = Math.max(
    Math.abs(maxVal - refBaseline),
    Math.abs(minVal - refBaseline)
  );
  const isUniformZero =
    zeroAnchor !== null && maxDiffFromBaseline <= 1e-10;

  let legendMin = minVal;
  let legendMax = maxVal;
  let stopsSource: Array<{ t: number; rgb: RGB }> = SPATIAL_CURVATURE_STOPS;

  if (colorMode === 'edge_strain' || colorMode === 'area_ratio') {
    stopsSource = DIVERGING_STRAIN_STOPS;
    const halfSpan = Math.max(1e-9, maxDiffFromBaseline);
    legendMin = refBaseline - halfSpan;
    legendMax = refBaseline + halfSpan;
  } else if (
    colorMode === 'green_lagrange' ||
    colorMode === 'shear_strain' ||
    colorMode === 'normal_deviation'
  ) {
    stopsSource = SEQUENTIAL_STRAIN_STOPS;
    legendMin = 0;
    legendMax = Math.max(1e-9, maxVal);
  } else if (colorMode === 'dihedral_angle') {
    stopsSource = SPATIAL_CURVATURE_STOPS;
    legendMin = 0;
    legendMax = Math.max(1e-6, maxVal);
  } else if (colorMode === 'u_param') {
    legendMin = 0;
    legendMax = 2 * Math.PI;
  } else if (colorMode === 'v_param') {
    legendMin = -1;
    legendMax = 1;
  } else if (Math.abs(legendMax - legendMin) < 1e-10) {
    legendMin -= 0.5;
    legendMax += 0.5;
  }

  for (let f = 0; f < faceCount; f++) {
    const val = values[f];
    let rgb: RGB;

    if (!Number.isFinite(val)) {
      rgb = [0.22, 0.25, 0.32];
    } else if (isUniformZero) {
      rgb = NEUTRAL_ZERO_RGB;
    } else if (colorMode === 'u_param') {
      const fracU = clamp01(val / (2 * Math.PI));
      rgb = [fracU, 0.48, 1 - fracU];
    } else if (colorMode === 'v_param') {
      const fracV = clamp01((val + 1) / 2);
      rgb = [fracV, 0.35, 1 - fracV];
    } else if (colorMode === 'gaussian' || colorMode === 'mean') {
      const norm = clamp01((val - legendMin) / (legendMax - legendMin));
      rgb = sampleAnalyticalHeatmapRgb(norm);
    } else {
      const norm = clamp01((val - legendMin) / (legendMax - legendMin));
      rgb = sampleStops(stopsSource, norm);
    }

    for (let k = 0; k < 3; k++) {
      const base = (f * 3 + k) * 3;
      colors[base] = rgb[0];
      colors[base + 1] = rgb[1];
      colors[base + 2] = rgb[2];
    }
  }

  const stopSamples: VisualLegendStop[] =
    colorMode === 'u_param'
      ? [
          { t: 0, hex: rgbToHex([0, 0.48, 1]) },
          { t: 0.5, hex: rgbToHex([0.5, 0.48, 0.5]) },
          { t: 1, hex: rgbToHex([1, 0.48, 0]) },
        ]
      : colorMode === 'v_param'
      ? [
          { t: 0, hex: rgbToHex([0, 0.35, 1]) },
          { t: 0.5, hex: rgbToHex([0.5, 0.35, 0.5]) },
          { t: 1, hex: rgbToHex([1, 0.35, 0]) },
        ]
      : colorMode === 'gaussian' || colorMode === 'mean'
      ? [0, 0.25, 0.5, 0.75, 1].map((t) => ({
          t,
          hex: rgbToHex(sampleAnalyticalHeatmapRgb(t)),
        }))
      : stopsSource.map((s) => ({ t: s.t, hex: rgbToHex(s.rgb) }));

  return {
    colors,
    values,
    legend: {
      channel,
      mode: colorMode,
      min: isUniformZero ? (zeroAnchor ?? 0) : legendMin,
      max: isUniformZero ? (zeroAnchor ?? 0) : legendMax,
      zeroAnchor,
      unit,
      isUniformZero,
      stops: stopSamples,
    },
  };
}

// ============================================================================
// ВЫДЕЛЕНИЕ ЭЛЕМЕНТА И СИНХРОНИЗАЦИЯ 3D <-> 2D (БЕЗ ДУБЛИРОВАНИЯ РАСЧЁТОВ)
// ============================================================================

export function getFaceRenderHighlight(
  bundle: VisualGeometryBundle,
  faceIndex: number | null
): VisualFaceHighlight | null {
  if (faceIndex === null || faceIndex < 0 || faceIndex >= bundle.faceCount) {
    return null;
  }

  const { bus, faceUVs, faceMaterialIds, faceMeshIds, positions, faceCentersR3, flatNormals } = bundle;
  const discrete = bus.getRepresentation('DISCRETE_MESH');
  const material = bus.getRepresentation('MATERIAL');
  if (!discrete || !material) return null;

  const matFaceId = faceMaterialIds[faceIndex];
  const meshFaceId = faceMeshIds[faceIndex];

  const readCorner = (f: number, k: number): Point3D => {
    const b = (f * 3 + k) * 3;
    return { x: positions[b], y: positions[b + 1], z: positions[b + 2] };
  };

  const cornersR3: [Point3D, Point3D, Point3D] = [
    readCorner(faceIndex, 0),
    readCorner(faceIndex, 1),
    readCorner(faceIndex, 2),
  ];
  const cornersUV = faceUVs[faceIndex];
  const centroidR3: Point3D = {
    x: faceCentersR3[faceIndex * 3],
    y: faceCentersR3[faceIndex * 3 + 1],
    z: faceCentersR3[faceIndex * 3 + 2],
  };
  const centroidUV = {
    u: (cornersUV[0][0] + cornersUV[1][0] + cornersUV[2][0]) / 3,
    v: (cornersUV[0][1] + cornersUV[1][1] + cornersUV[2][1]) / 3,
  };
  const normalR3: Point3D = {
    x: flatNormals[faceIndex * 9],
    y: flatNormals[faceIndex * 9 + 1],
    z: flatNormals[faceIndex * 9 + 2],
  };

  // Деформированный локальный ортонормированный базис прямо по текущим рёбрам треугольника в R3
  const e01 = {
    x: cornersR3[1].x - cornersR3[0].x,
    y: cornersR3[1].y - cornersR3[0].y,
    z: cornersR3[1].z - cornersR3[0].z,
  };
  const l01 = Math.hypot(e01.x, e01.y, e01.z) || 1;
  const t1: Point3D = { x: e01.x / l01, y: e01.y / l01, z: e01.z / l01 };
  const t2: Point3D = {
    x: normalR3.y * t1.z - normalR3.z * t1.y,
    y: normalR3.z * t1.x - normalR3.x * t1.z,
    z: normalR3.x * t1.y - normalR3.y * t1.x,
  };

  const passportRes = bus.getElementRepresentations({ materialFaceId: matFaceId });
  const passport = passportRes.data;

  // Получаем соседние грани строго через Bus + DiscreteMesh
  const adjIndices = discrete.faceAdjacentFaces[faceIndex] ?? [];
  const neighborFaceIndices = adjIndices.filter((nf) => nf >= 0 && nf < bundle.faceCount);
  const neighborCornersR3 = neighborFaceIndices.map(
    (nf): [Point3D, Point3D, Point3D] => [readCorner(nf, 0), readCorner(nf, 1), readCorner(nf, 2)]
  );
  const neighborCornersUV = neighborFaceIndices.map((nf) => faceUVs[nf]);
  const neighborMaterialFaceIds = neighborFaceIndices.map((nf) => faceMaterialIds[nf]);

  return {
    faceIndex,
    materialFaceId: matFaceId,
    meshFaceId,
    cornersR3,
    cornersUV,
    centroidR3,
    centroidUV,
    normalR3,
    localAxes: {
      origin: centroidR3,
      t1,
      t2,
      normal: normalR3,
    },
    neighborFaceIndices,
    neighborCornersR3,
    neighborCornersUV,
    neighborMaterialFaceIds,
    passport,
  };
}

/**
 * 2D Atlas (u, v) -> точный индекс грани MMGV через GeometryRepresentationBus.resolveAnalyticalPoint().
 */
export function resolvePointToFaceIndex(
  bundle: VisualGeometryBundle,
  u: number,
  v: number
): number | null {
  const res = bundle.bus.resolveAnalyticalPoint({ u, v });
  const charts = res.data?.materialAddress.simplicialCharts;
  if (charts && charts.length > 0) {
    const fIdx = charts[0].f0;
    if (fIdx >= 0 && fIdx < bundle.faceCount) {
      return fIdx;
    }
  }
  // Прямое fallback-определение ячейки [0, 2pi) x [-1, 1] в том же порядке faces
  const nu = bundle.params.nu;
  const nv = bundle.params.nv;
  const uWrapped = ((u % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const uFrac = (uWrapped / (2 * Math.PI)) * nu;
  const vFrac = ((Math.max(-1, Math.min(1, v)) + 1) / 2) * nv;
  const i = Math.min(nu - 1, Math.max(0, Math.floor(uFrac)));
  const j = Math.min(nv - 1, Math.max(0, Math.floor(vFrac)));
  const s = uFrac - i;
  const t = vFrac - j;
  const fIdx = (i * nv + j) * 2 + (s + t > 1 ? 1 : 0);
  return fIdx >= 0 && fIdx < bundle.faceCount ? fIdx : null;
}

export function resolveMaterialFaceIdToIndex(
  bundle: VisualGeometryBundle,
  matFaceId: MaterialFaceId
): number | null {
  const idx = bundle.faceMaterialIds.indexOf(matFaceId);
  return idx >= 0 ? idx : null;
}
