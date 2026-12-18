/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { MobiusParams, Point3D } from '../types';
import { getCharacteristicLength } from '../math/mobius';
import {
  buildGlueMapForTopology,
  type GlueMap,
} from '../math/topology';
import { createSurfaceTopologySpec } from '../math/topologyMode';
import { createMobiusSurfaceEvaluator, type SeamGluingSpec } from '../math/holonomy';
import { canonicalizePoint, isSameMaterialPoint } from '../cutting/materialIdentity';
import { MobiusSeamGlueTable } from '../cutting/seamGlue';
import type { MaterialAddress } from '../cutting/types';
import { auditProvenanceRegistry } from './provenanceRegistry';
import {
  asMaterialNodeId,
  type MaterialEdgeId,
  type MaterialFaceId,
  type MaterialNodeId,
  type ProvenanceAuditResult,
  type ProvenanceRegistryReport,
  type VerificationProvenance,
  type VerificationStatus,
} from './types';
import {
  GeometryRepresentationBus,
  type SpatialVertexBinding,
} from './representationBus';

// ============================================================================
// ТИПЫ И РЕЖИМЫ АУДИТА ШВА
// ============================================================================

export type SeamAuditMode = 'CLOSED_SEAM' | 'INTENTIONAL_CUT';

export type SeamGroupStatus = 'PASSED' | 'FAILED' | 'INVALID_DOMAIN';

export type SeamDiagnosticGroup =
  | 'MATERIAL_IDENTITY'
  | 'SPATIAL_POSITION'
  | 'MATERIAL_METRIC'
  | 'DISCRETE_ELEMENTS'
  | 'ORIENTATION_GEOMETRY'
  | 'GENERAL';

export interface SeamDiagnosticItem {
  group: SeamDiagnosticGroup;
  code: string;
  severity: 'ERROR' | 'WARNING' | 'INFO';
  pairIndex?: number;
  elementId?: string;
  message: string;
}

export interface SeamPairDescriptor {
  pairIndex: number;
  j: number;
  jMapped: number;
  u0NodeId: MaterialNodeId;
  u2piNodeId: MaterialNodeId;
  v0Expected: number;
  v2piExpected: number;
  expectedOrientationSign: 1 | -1;
}

export interface SeamAuditTolerances {
  positionGapTol: number;
  materialEdgeTol: number;
  areaMismatchTol: number;
  seamDihedralTolRad: number;
  vCoordTol: number;
}

export interface SeamAuditInput {
  bus: GeometryRepresentationBus;
  seamMode: SeamAuditMode;
  glueMap?: GlueMap;
  seamGluing?: SeamGluingSpec;
  seamGlueTable?: MobiusSeamGlueTable;
  seamDescriptors?: SeamPairDescriptor[];
  tolerances?: Partial<SeamAuditTolerances>;
}

export interface MaterialIdentityGroupResult {
  status: SeamGroupStatus;
  checkedPairCount: number;
  missingPairCount: number;
  duplicatePairCount: number;
  nodeIdMismatchCount: number;
  addressMismatchCount: number;
  transverseMappingMismatchCount: number;
  involutionValid: boolean;
}

export interface SpatialPositionGroupResult {
  status: SeamGroupStatus;
  checkedPairCount: number;
  finitePairCount: number;
  nonFiniteCount: number;
  maxPositionGap: number;
  meanPositionGap: number;
  unexpectedGapCount: number;
  intentionalCutGapObserved: boolean;
  cutExplicitlyRegistered: boolean;
}

export interface MaterialMetricGroupResult {
  status: SeamGroupStatus;
  checkedEdgeCount: number;
  maxReferenceEdgeMismatch: number;
  maxMaterialEdgeMismatch: number;
  maxEdgeRelativeStrain: number;
  maxAreaMismatch: number;
  maxAreaRatioDeviation: number;
}

export interface DiscreteElementsGroupResult {
  status: SeamGroupStatus;
  checkedEdgeCount: number;
  missingElementCount: number;
  duplicateOrNonManifoldCount: number;
  inconsistentBindingCount: number;
  adjacentElementConsistency: boolean;
  topologyValidation: string;
}

export interface OrientationGeometryGroupResult {
  status: SeamGroupStatus;
  checkedEdgeCount: number;
  orientationConsistency: boolean;
  normalConsistency: boolean;
  transverseInversionValid: boolean;
  normalReversalCount: number;
  maxAlignedNormalAngleRad: number;
  maxDihedralAngleRad: number;
  degenerateFaceCount: number;
}

export interface SeamAuditReport {
  seamMode: SeamAuditMode;
  checkedPairCount: number;
  missingPairCount: number;
  maxPositionGap: number;
  meanPositionGap: number;
  maxMaterialEdgeMismatch: number;
  maxAreaMismatch: number;
  orientationConsistency: boolean;
  normalConsistency: boolean;
  adjacentElementConsistency: boolean;
  groups: {
    materialIdentity: MaterialIdentityGroupResult;
    spatialPosition: SpatialPositionGroupResult;
    materialMetric: MaterialMetricGroupResult;
    discreteElements: DiscreteElementsGroupResult;
    orientationAndGeometry: OrientationGeometryGroupResult;
  };
  diagnostics: SeamDiagnosticItem[];
  verificationStatus: VerificationStatus;
  provenance: {
    entry: VerificationProvenance;
    audit: ProvenanceAuditResult;
    registryReport: ProvenanceRegistryReport;
  };
}

// ============================================================================
// ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ
// ============================================================================

function undirectedKey(a: string, b: string): string {
  return a < b ? `${a}::${b}` : `${b}::${a}`;
}

function isFinitePt(p: Point3D | undefined | null): p is Point3D {
  return Boolean(p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z));
}

function dist3(a: Point3D, b: Point3D): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function dot3(a: Point3D, b: Point3D): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function cross3(a: Point3D, b: Point3D): Point3D {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function norm3(a: Point3D): number {
  return Math.hypot(a.x, a.y, a.z);
}

function alignedAngleRad(n1: Point3D, n2: Point3D, tau: 1 | -1): number {
  const n2Aligned: Point3D = { x: tau * n2.x, y: tau * n2.y, z: tau * n2.z };
  return Math.atan2(norm3(cross3(n1, n2Aligned)), dot3(n1, n2Aligned));
}

function defaultTolerances(params: MobiusParams): SeamAuditTolerances {
  const L = Math.max(1e-6, getCharacteristicLength(params));
  return {
    positionGapTol: 1e-10 * L,
    materialEdgeTol: 1e-9 * L,
    areaMismatchTol: 1e-8 * L * L,
    seamDihedralTolRad: Math.min(0.85, (6 * Math.PI) / Math.max(16, params.nu) + 0.05),
    vCoordTol: 1e-12,
  };
}

/**
 * Вспомогательный конструктор MobiusSeamGlueTable из существующих GlueMap и Bus,
 * использующий существующую реализацию из src/cutting/seamGlue.ts без дублирования правил склейки.
 */
export function buildMobiusSeamGlueTableFromBus(
  bus: GeometryRepresentationBus,
  glueMap?: GlueMap
): MobiusSeamGlueTable {
  const analytical = bus.getRepresentation('ANALYTICAL');
  if (!analytical) {
    throw new Error('Cannot build MobiusSeamGlueTable without ANALYTICAL representation in bus.');
  }
  const params = analytical.params;
  const topology = createSurfaceTopologySpec(params.n);
  const resolvedGlue =
    glueMap ?? buildGlueMapForTopology(params.nu, params.nv, topology);
  const seamSign = topology.vGlueJacobianSign;
  const table = new MobiusSeamGlueTable(2 * Math.PI, 1.0, seamSign);

  for (const sp of resolvedGlue.seamPairs) {
    const vU0 = -1 + (sp.jMapped / params.nv) * 2;
    const vU2pi = -1 + (sp.j / params.nv) * 2;
    table.addEdgePair(
      sp.targetVisualIndex,
      sp.seamVisualIndex,
      0,
      vU0,
      2 * Math.PI,
      vU2pi,
      seamSign
    );
  }
  return table;
}

function buildDefaultDescriptors(
  params: MobiusParams,
  glueMap: GlueMap,
  seamGluing: SeamGluingSpec
): SeamPairDescriptor[] {
  const nv = params.nv;
  const stride = nv + 1;
  const descriptors: SeamPairDescriptor[] = new Array(stride);

  for (let j = 0; j <= nv; j++) {
    const sp = glueMap.seamPairs.find((p) => p.jMapped === j) ?? glueMap.seamPairs[j];
    const v0 = -1 + (j / nv) * 2;
    const jMapped = sp ? sp.j : Math.round(((seamGluing.mapV(v0) + 1) / 2) * nv);
    const v2piFromGlue = sp ? -1 + (sp.j / nv) * 2 : seamGluing.mapV(v0);
    const u0Idx = sp ? sp.targetVisualIndex : j;
    const u2piCanonIdx = sp ? sp.canonicalIndex : j;

    descriptors[j] = {
      pairIndex: j,
      j,
      jMapped,
      u0NodeId: asMaterialNodeId(glueMap.meshVertexIds[u0Idx]),
      u2piNodeId: asMaterialNodeId(glueMap.meshVertexIds[u2piCanonIdx]),
      v0Expected: v0,
      v2piExpected: v2piFromGlue,
      expectedOrientationSign: seamGluing.vGlueJacobianSign,
    };
  }
  return descriptors;
}

function findLocalEdgeIndexInFace(
  vertexNodeIds: [string, string, string],
  nodeA: string,
  nodeB: string
): 0 | 1 | 2 | -1 {
  const pairs: Array<[number, number, 0 | 1 | 2]> = [
    [0, 1, 0],
    [1, 2, 1],
    [2, 0, 2],
  ];
  for (const [i, k, edgeIdx] of pairs) {
    if (
      (vertexNodeIds[i] === nodeA && vertexNodeIds[k] === nodeB) ||
      (vertexNodeIds[i] === nodeB && vertexNodeIds[k] === nodeA)
    ) {
      return edgeIdx;
    }
  }
  return -1;
}

function buildInvalidDomainReport(
  seamMode: SeamAuditMode,
  diagnostics: SeamDiagnosticItem[],
  bus: GeometryRepresentationBus
): SeamAuditReport {
  const existingEntries = bus.getProvenanceReport().entries;
  const entry: VerificationProvenance = {
    checkId: 'MMGV-SEAM-01',
    name: `Deformed Mobius Seam Audit (${seamMode})`,
    sourceModule: 'src/mmgv/seamAudit.ts',
    sourceSymbol: 'auditMobiusSeam',
    inputsOrigin: ['MATERIAL', 'DISCRETE_MESH', 'SPATIAL_R3'],
    referenceOrigin: ['ANALYTICAL', 'MATERIAL'],
    targetSubjectOrigin: 'SPATIAL_R3',
    mathModel: 'Дискретно-пространственный аудит шва R2.1 (0, v) ~ (2pi, -v) с проверкой метрики, связности и переворота ориентации',
    referenceMathModel: 'GlueMap / SeamGluingSpec / MobiusSeamGlueTable',
    methodId: 'mmgv.seamAudit',
    referenceMethodId: 'topology.buildGlueMap + holonomy.SeamGluingSpec',
    domainOfValidity: 'Требуются зарегистрированные ANALYTICAL, MATERIAL, SPATIAL_R3 и DISCRETE_MESH представления в шине',
    primaryRouteNodes: ['bus.resolveSpatialPoint', 'bus.resolveMeshElement', 'mmgv.computeMaterialChannelMetrics'],
    referenceRouteNodes: ['topology.buildGlueMap', 'cutting.canonicalizePoint'],
    sharedObjectRootNodes: ['params:MobiusParams', 'mesh:quotient-uv-grid'],
    dependsOn: existingEntries.some((e) => e.checkId === 'MMGV-BUS-02')
      ? ['MMGV-MAT-01', 'MMGV-SPA-01', 'MMGV-BUS-02']
      : [],
    claimedClass: 'CROSS_ORIGIN',
    isIndependentProven: true,
    coverageRatio: 0,
    epistemicTag: 'VERIFIED-NUM',
    tolerance: null,
    residual: null,
    rawTestStatus: 'INVALID_DOMAIN',
  };
  const registryReport = auditProvenanceRegistry([...existingEntries, entry]);
  const audit = registryReport.audits.get('MMGV-SEAM-01')!;

  return {
    seamMode,
    checkedPairCount: 0,
    missingPairCount: 0,
    maxPositionGap: NaN,
    meanPositionGap: NaN,
    maxMaterialEdgeMismatch: NaN,
    maxAreaMismatch: NaN,
    orientationConsistency: false,
    normalConsistency: false,
    adjacentElementConsistency: false,
    groups: {
      materialIdentity: {
        status: 'INVALID_DOMAIN',
        checkedPairCount: 0,
        missingPairCount: 0,
        duplicatePairCount: 0,
        nodeIdMismatchCount: 0,
        addressMismatchCount: 0,
        transverseMappingMismatchCount: 0,
        involutionValid: false,
      },
      spatialPosition: {
        status: 'INVALID_DOMAIN',
        checkedPairCount: 0,
        finitePairCount: 0,
        nonFiniteCount: 0,
        maxPositionGap: NaN,
        meanPositionGap: NaN,
        unexpectedGapCount: 0,
        intentionalCutGapObserved: false,
        cutExplicitlyRegistered: false,
      },
      materialMetric: {
        status: 'INVALID_DOMAIN',
        checkedEdgeCount: 0,
        maxReferenceEdgeMismatch: NaN,
        maxMaterialEdgeMismatch: NaN,
        maxEdgeRelativeStrain: NaN,
        maxAreaMismatch: NaN,
        maxAreaRatioDeviation: NaN,
      },
      discreteElements: {
        status: 'INVALID_DOMAIN',
        checkedEdgeCount: 0,
        missingElementCount: 0,
        duplicateOrNonManifoldCount: 0,
        inconsistentBindingCount: 0,
        adjacentElementConsistency: false,
        topologyValidation: 'INVALID_DOMAIN',
      },
      orientationAndGeometry: {
        status: 'INVALID_DOMAIN',
        checkedEdgeCount: 0,
        orientationConsistency: false,
        normalConsistency: false,
        transverseInversionValid: false,
        normalReversalCount: 0,
        maxAlignedNormalAngleRad: NaN,
        maxDihedralAngleRad: NaN,
        degenerateFaceCount: 0,
      },
    },
    diagnostics,
    verificationStatus: 'INVALID_DOMAIN',
    provenance: { entry, audit, registryReport },
  };
}

// ============================================================================
// ОСНОВНАЯ ФУНКЦИЯ АУДИТА ШВА: auditMobiusSeam()
// ============================================================================

export function auditMobiusSeam(input: SeamAuditInput): SeamAuditReport {
  const { bus, seamMode } = input;
  const diagnostics: SeamDiagnosticItem[] = [];

  const analytical = bus.getRepresentation('ANALYTICAL');
  const material = bus.getRepresentation('MATERIAL');
  const spatial = bus.getRepresentation('SPATIAL_R3');
  const discreteMesh = bus.getRepresentation('DISCRETE_MESH');

  if (!analytical || !analytical.isValidDomain || !material || !spatial || !discreteMesh) {
    diagnostics.push({
      group: 'GENERAL',
      code: 'MISSING_OR_INVALID_REPRESENTATIONS',
      severity: 'ERROR',
      message: 'Шина GeometryRepresentationBus не содержит всех четырёх валидных представлений (ANALYTICAL, MATERIAL, SPATIAL_R3, DISCRETE_MESH).',
    });
    return buildInvalidDomainReport(seamMode, diagnostics, bus);
  }

  const params = analytical.params;
  const topology = createSurfaceTopologySpec(params.n);
  const glueMap =
    input.glueMap ??
    buildGlueMapForTopology(params.nu, params.nv, topology);
  const seamGluing =
    input.seamGluing ?? createMobiusSurfaceEvaluator(params).seamGluing;

  const baseTol = defaultTolerances(params);
  const tol: SeamAuditTolerances = {
    ...baseTol,
    ...input.tolerances,
  };

  const descriptors =
    input.seamDescriptors ?? buildDefaultDescriptors(params, glueMap, seamGluing);
  const expectedPairCount = params.nv + 1;

  // --------------------------------------------------------------------------
  // A. MATERIAL IDENTITY
  // --------------------------------------------------------------------------
  let missingPairCount = Math.max(0, expectedPairCount - descriptors.length);
  if (descriptors.length < expectedPairCount) {
    diagnostics.push({
      group: 'MATERIAL_IDENTITY',
      code: 'MISSING_SEAM_PAIR',
      severity: 'ERROR',
      message: `Обнаружена потеря пар шва: передано ${descriptors.length} из ожидаемых ${expectedPairCount}.`,
    });
  }

  let duplicatePairCount = 0;
  let nodeIdMismatchCount = 0;
  let addressMismatchCount = 0;
  let transverseMappingMismatchCount = 0;
  let involutionValid = true;

  if (input.seamGlueTable) {
    involutionValid = input.seamGlueTable.verifyInvolution();
    if (!involutionValid) {
      diagnostics.push({
        group: 'MATERIAL_IDENTITY',
        code: 'GLUE_TABLE_INVOLUTION_BROKEN',
        severity: 'ERROR',
        message: 'MobiusSeamGlueTable не удовлетворяет свойству инволюции на активных парах шва.',
      });
    }
    const activePairs = input.seamGlueTable.getActivePairs();
    if (activePairs.length < expectedPairCount * 2) {
      const missingInTable = Math.max(
        1,
        Math.ceil((expectedPairCount * 2 - activePairs.length) / 2)
      );
      missingPairCount = Math.max(missingPairCount, missingInTable);
      diagnostics.push({
        group: 'MATERIAL_IDENTITY',
        code: 'GLUE_TABLE_MISSING_ACTIVE_PAIR',
        severity: 'ERROR',
        message: `В MobiusSeamGlueTable активно ${activePairs.length} записей вместо ожидаемых ${expectedPairCount * 2}.`,
      });
    }
    for (const rec of activePairs) {
      const expectedTargetV = seamGluing.mapV(rec.vVal);
      if (Math.abs(rec.targetVVal - expectedTargetV) > tol.vCoordTol) {
        transverseMappingMismatchCount++;
        diagnostics.push({
          group: 'MATERIAL_IDENTITY',
          code: 'WRONG_TRANSVERSE_MAPPING',
          severity: 'ERROR',
          elementId: rec.id,
          message: `В таблице шва для v=${rec.vVal} задано targetV=${rec.targetVVal} вместо ожидаемого ${expectedTargetV}.`,
        });
      }
      if (rec.orientationSign !== seamGluing.vGlueJacobianSign) {
        transverseMappingMismatchCount++;
        diagnostics.push({
          group: 'MATERIAL_IDENTITY',
          code: 'WRONG_ORIENTATION_SIGN_IN_TABLE',
          severity: 'ERROR',
          elementId: rec.id,
          message: `Знак ориентации шва ${rec.orientationSign} не согласован с vGlueJacobianSign=${seamGluing.vGlueJacobianSign}.`,
        });
      }
    }
  }

  const seenIndices = new Set<number>();
  const seenU0Nodes = new Set<MaterialNodeId>();

  const pairBindings: Array<{
    desc: SeamPairDescriptor;
    u0Binding: SpatialVertexBinding | null;
    u2piBinding: SpatialVertexBinding | null;
    allBindings: SpatialVertexBinding[];
  }> = [];

  for (const desc of descriptors) {
    if (seenIndices.has(desc.pairIndex) || seenU0Nodes.has(desc.u0NodeId)) {
      duplicatePairCount++;
      diagnostics.push({
        group: 'MATERIAL_IDENTITY',
        code: 'DUPLICATE_SEAM_PAIR',
        severity: 'ERROR',
        pairIndex: desc.pairIndex,
        elementId: desc.u0NodeId,
        message: `Дублирующая запись пары шва для индекса j=${desc.pairIndex} (${desc.u0NodeId}).`,
      });
    }
    seenIndices.add(desc.pairIndex);
    seenU0Nodes.add(desc.u0NodeId);

    // Проверка поперечной координаты v -> -v (через seamGluing.mapV)
    const expectedV2pi = seamGluing.mapV(desc.v0Expected);
    if (
      Math.abs(desc.v2piExpected - expectedV2pi) > tol.vCoordTol ||
      desc.expectedOrientationSign !== seamGluing.vGlueJacobianSign
    ) {
      transverseMappingMismatchCount++;
      diagnostics.push({
        group: 'MATERIAL_IDENTITY',
        code: 'WRONG_TRANSVERSE_MAPPING',
        severity: 'ERROR',
        pairIndex: desc.pairIndex,
        elementId: desc.u0NodeId,
        message: `Нарушено правило склейки поперечной координаты v=${desc.v0Expected} -> ${desc.v2piExpected} (ожидалось ${expectedV2pi}).`,
      });
    }

    const matRes0 = bus.resolveMaterialAddress({ materialNodeId: desc.u0NodeId });
    const matRes2pi = bus.resolveMaterialAddress({ materialNodeId: desc.u2piNodeId });

    if (matRes0.status === 'NOT_FOUND' || matRes2pi.status === 'NOT_FOUND') {
      missingPairCount++;
      diagnostics.push({
        group: 'MATERIAL_IDENTITY',
        code: 'MISSING_SEAM_NODE_IN_BUS',
        severity: 'ERROR',
        pairIndex: desc.pairIndex,
        elementId: matRes0.status === 'NOT_FOUND' ? desc.u0NodeId : desc.u2piNodeId,
        message: `Материальный узел пары шва j=${desc.pairIndex} отсутствует в Representation Bus.`,
      });
      pairBindings.push({ desc, u0Binding: null, u2piBinding: null, allBindings: [] });
      continue;
    }

    if (desc.u0NodeId !== desc.u2piNodeId) {
      nodeIdMismatchCount++;
      diagnostics.push({
        group: 'MATERIAL_IDENTITY',
        code: 'SEAM_MATERIAL_NODE_MISMATCH',
        severity: 'ERROR',
        pairIndex: desc.pairIndex,
        elementId: `${desc.u0NodeId} vs ${desc.u2piNodeId}`,
        message: `Несовпадение MaterialNodeID на паре шва j=${desc.pairIndex}: ${desc.u0NodeId} != ${desc.u2piNodeId}.`,
      });
    }

    // Проверка канонического MaterialAddress обоих берегов через canonicalizePoint
    const expectedAddrU0: MaterialAddress = {
      canonicalPoint: canonicalizePoint(0, desc.v0Expected, params.n),
      simplicialCharts: [],
    };
    const expectedAddrU2pi: MaterialAddress = {
      canonicalPoint: canonicalizePoint(2 * Math.PI, desc.v2piExpected, params.n),
      simplicialCharts: [],
    };

    const spaRes0 = bus.resolveSpatialPoint(desc.u0NodeId);
    const allBindings = spaRes0.data?.spatialBindings ?? [];
    const u0Binding =
      allBindings.find((b) => b.sideTag === 'seam-u0') ?? allBindings[0] ?? null;
    const u2piBinding =
      allBindings.find((b) => b.sideTag === 'seam-u2pi') ??
      (allBindings.length > 1 ? allBindings[1] : allBindings[0] ?? null);

    if (matRes0.data?.materialAddress) {
      if (!isSameMaterialPoint(matRes0.data.materialAddress, expectedAddrU0, 1e-12)) {
        addressMismatchCount++;
        diagnostics.push({
          group: 'MATERIAL_IDENTITY',
          code: 'MATERIAL_ADDRESS_MISMATCH',
          severity: 'ERROR',
          pairIndex: desc.pairIndex,
          elementId: desc.u0NodeId,
          message: `MaterialAddress узла ${desc.u0NodeId} не соответствует канонической точке (0, ${desc.v0Expected}).`,
        });
      }
    }

    if (u2piBinding) {
      const rev2 = bus.resolveSpatialPoint(u2piBinding.spatialVertexId);
      if (rev2.data?.materialAddress) {
        if (!isSameMaterialPoint(rev2.data.materialAddress, expectedAddrU2pi, 1e-12)) {
          addressMismatchCount++;
          diagnostics.push({
            group: 'MATERIAL_IDENTITY',
            code: 'SEAM_U2PI_ADDRESS_MISMATCH',
            severity: 'ERROR',
            pairIndex: desc.pairIndex,
            elementId: u2piBinding.spatialVertexId,
            message: `MaterialAddress стороны u=2pi (${u2piBinding.spatialVertexId}) не согласован с отражением (2pi, ${desc.v2piExpected}).`,
          });
        }
      }
    }

    pairBindings.push({ desc, u0Binding, u2piBinding, allBindings });
  }

  const materialIdentityStatus: SeamGroupStatus =
    missingPairCount === 0 &&
    duplicatePairCount === 0 &&
    nodeIdMismatchCount === 0 &&
    addressMismatchCount === 0 &&
    transverseMappingMismatchCount === 0 &&
    involutionValid
      ? 'PASSED'
      : 'FAILED';

  // --------------------------------------------------------------------------
  // B. SPATIAL POSITION
  // --------------------------------------------------------------------------
  let spatialFiniteCount = 0;
  let spatialNonFiniteCount = 0;
  let maxPositionGap = 0;
  let sumPositionGap = 0;
  let unexpectedGapCount = 0;
  let splitBindingsCount = 0;

  for (const pb of pairBindings) {
    if (!pb.u0Binding || !pb.u2piBinding) {
      continue;
    }

    const p0 = pb.u0Binding.positionR3;
    const p1 = pb.u2piBinding.positionR3;

    // Если u0NodeId != u2piNodeId, берём позицию u2pi из второго узла
    let p2pi = p1;
    if (pb.desc.u0NodeId !== pb.desc.u2piNodeId) {
      const r2 = bus.resolveSpatialPoint(pb.desc.u2piNodeId);
      const b2 = r2.data?.spatialBindings[0];
      p2pi = b2 ? b2.positionR3 : { x: NaN, y: NaN, z: NaN };
    }

    if (!isFinitePt(p0) || !isFinitePt(p2pi)) {
      spatialNonFiniteCount++;
      diagnostics.push({
        group: 'SPATIAL_POSITION',
        code: 'NON_FINITE_SPATIAL_COORD',
        severity: 'ERROR',
        pairIndex: pb.desc.pairIndex,
        elementId: pb.desc.u0NodeId,
        message: `Неконечные пространственные координаты R3 в паре шва j=${pb.desc.pairIndex}.`,
      });
      continue;
    }

    if (
      pb.u0Binding.spatialVertexId !== pb.u2piBinding.spatialVertexId &&
      pb.u0Binding.sideTag === 'seam-u0' &&
      pb.u2piBinding.sideTag === 'seam-u2pi'
    ) {
      splitBindingsCount++;
    }

    const gap =
      pb.u0Binding.spatialVertexId === pb.u2piBinding.spatialVertexId &&
      pb.desc.u0NodeId === pb.desc.u2piNodeId
        ? 0
        : dist3(p0, p2pi);

    spatialFiniteCount++;
    sumPositionGap += gap;
    if (gap > maxPositionGap) maxPositionGap = gap;

    if (seamMode === 'CLOSED_SEAM' && gap > tol.positionGapTol) {
      unexpectedGapCount++;
      diagnostics.push({
        group: 'SPATIAL_POSITION',
        code: 'UNEXPECTED_POSITION_GAP',
        severity: 'ERROR',
        pairIndex: pb.desc.pairIndex,
        elementId: pb.desc.u0NodeId,
        message: `Неожиданный пространственный разрыв в замкнутом шве j=${pb.desc.pairIndex}: gap=${gap.toExponential(3)} > tol=${tol.positionGapTol.toExponential(3)}.`,
      });
    }
  }

  const meanPositionGap =
    spatialFiniteCount > 0 ? sumPositionGap / spatialFiniteCount : NaN;
  const cutExplicitlyRegistered = splitBindingsCount >= expectedPairCount;
  const intentionalCutGapObserved =
    seamMode === 'INTENTIONAL_CUT' &&
    cutExplicitlyRegistered &&
    Number.isFinite(maxPositionGap) &&
    maxPositionGap > tol.positionGapTol;

  if (seamMode === 'INTENTIONAL_CUT' && !cutExplicitlyRegistered) {
    diagnostics.push({
      group: 'SPATIAL_POSITION',
      code: 'UNREGISTERED_INTENTIONAL_CUT',
      severity: 'ERROR',
      message: `Режим INTENTIONAL_CUT заявлен, но разделённые стороны (seam-u0 / seam-u2pi) зарегистрированы только для ${splitBindingsCount} из ${expectedPairCount} узлов шва.`,
    });
  }

  const spatialPositionStatus: SeamGroupStatus =
    spatialNonFiniteCount === 0 &&
    missingPairCount === 0 &&
    (seamMode === 'CLOSED_SEAM'
      ? unexpectedGapCount === 0
      : cutExplicitlyRegistered)
      ? 'PASSED'
      : 'FAILED';

  // --------------------------------------------------------------------------
  // C & D. MATERIAL METRIC И DISCRETE ELEMENTS (по рёбрам шва j = 0 .. nv - 1)
  // --------------------------------------------------------------------------
  const matChannel = bus.getMaterialChannelReport();
  const spaChannel = bus.getSpatialChannelReport();

  let checkedEdgeCount = 0;
  let maxReferenceEdgeMismatch = 0;
  let maxMaterialEdgeMismatch = 0;
  let maxEdgeRelativeStrain = 0;
  let maxAreaMismatch = 0;
  let maxAreaRatioDeviation = 0;
  let nonFiniteMetricCount = 0;

  let missingElementCount = 0;
  let duplicateOrNonManifoldCount = 0;
  let inconsistentBindingCount = 0;

  // Для группы E
  let orientationCheckedEdges = 0;
  let normalReversalCount = 0;
  let maxAlignedNormalAngleRad = 0;
  let maxDihedralAngleRad = 0;
  let degenerateFaceCount = 0;
  let quotientSignMismatchCount = 0;
  let transverseInversionValid = transverseMappingMismatchCount === 0;

  // Проверяем монотонную инверсию v -> -v вдоль шва (j -> j+1)
  for (let idx = 0; idx + 1 < descriptors.length; idx++) {
    const dv0 = descriptors[idx + 1].v0Expected - descriptors[idx].v0Expected;
    const dv2pi = descriptors[idx + 1].v2piExpected - descriptors[idx].v2piExpected;
    if (dv0 * dv2pi * seamGluing.vGlueJacobianSign <= 0) {
      transverseInversionValid = false;
      diagnostics.push({
        group: 'ORIENTATION_GEOMETRY',
        code: 'TRANSVERSE_INVERSION_SIGN_BROKEN',
        severity: 'ERROR',
        pairIndex: idx,
        message: `Нарушено направление поперечной координаты вдоль шва на сегменте ${idx}..${idx + 1}.`,
      });
    }
  }

  for (let j = 0; j < descriptors.length - 1; j++) {
    const d0 = descriptors[j];
    const d1 = descriptors[j + 1];
    const matEdgeKey = undirectedKey(d0.u0NodeId, d1.u0NodeId);
    const matEdgeId: MaterialEdgeId | undefined = material.edgeKeyToId.get(matEdgeKey);

    if (!matEdgeId) {
      missingElementCount++;
      diagnostics.push({
        group: 'DISCRETE_ELEMENTS',
        code: 'MISSING_SEAM_MATERIAL_EDGE',
        severity: 'ERROR',
        pairIndex: j,
        elementId: matEdgeKey,
        message: `Отсутствует материальное ребро шва между ${d0.u0NodeId} и ${d1.u0NodeId}.`,
      });
      continue;
    }

    const edgeRec = material.edgeById.get(matEdgeId)!;
    const meshEdgeRes = bus.resolveMeshElement(matEdgeId);
    const meshEdgeIds = meshEdgeRes.data?.meshEdgeIds ?? [];

    if (meshEdgeIds.length === 0) {
      missingElementCount++;
      diagnostics.push({
        group: 'DISCRETE_ELEMENTS',
        code: 'MISSING_DISCRETE_SEAM_EDGE',
        severity: 'ERROR',
        pairIndex: j,
        elementId: matEdgeId,
        message: `Для материального ребра шва ${matEdgeId} не найдено ни одного MeshEdgeID.`,
      });
      continue;
    }

    // Собираем все дискретные грани, прилегающие к этому ребру шва
    const seamMeshFaceIndices: number[] = [];
    for (const meId of meshEdgeIds) {
      const dEdge = discreteMesh.edgeById.get(meId);
      if (!dEdge) {
        missingElementCount++;
        continue;
      }
      if (dEdge.faceIndices.length === 0) {
        missingElementCount++;
      } else if (dEdge.faceIndices.length > 2) {
        duplicateOrNonManifoldCount++;
        diagnostics.push({
          group: 'DISCRETE_ELEMENTS',
          code: 'NON_MANIFOLD_SEAM_EDGE',
          severity: 'ERROR',
          pairIndex: j,
          elementId: meId,
          message: `Немногообразное ребро шва ${meId}: степень по граням = ${dEdge.faceIndices.length}.`,
        });
      }
      for (const fIdx of dEdge.faceIndices) {
        seamMeshFaceIndices.push(fIdx);
      }
    }

    if (seamMeshFaceIndices.length < 2) {
      missingElementCount++;
      diagnostics.push({
        group: 'DISCRETE_ELEMENTS',
        code: 'MISSING_ADJACENT_SEAM_FACE',
        severity: 'ERROR',
        pairIndex: j,
        elementId: matEdgeId,
        message: `У ребра шва ${matEdgeId} найдено ${seamMeshFaceIndices.length} прилегающих граней вместо 2.`,
      });
    } else if (seamMeshFaceIndices.length > 2) {
      duplicateOrNonManifoldCount++;
      diagnostics.push({
        group: 'DISCRETE_ELEMENTS',
        code: 'DUPLICATE_SEAM_FACES',
        severity: 'ERROR',
        pairIndex: j,
        elementId: matEdgeId,
        message: `У ребра шва ${matEdgeId} найдено избыточное число прилегающих граней: ${seamMeshFaceIndices.length}.`,
      });
    }

    // Проверяем двустороннюю привязку MeshFace <-> MaterialFace и соседство
    for (const fIdx of seamMeshFaceIndices) {
      const mfId = discreteMesh.meshFaceIds[fIdx];
      const mfCheck = bus.resolveMeshElement(mfId);
      if (mfCheck.status !== 'RESOLVED' || !mfCheck.data?.materialFaceId) {
        inconsistentBindingCount++;
        diagnostics.push({
          group: 'DISCRETE_ELEMENTS',
          code: 'INCONSISTENT_SEAM_FACE_BINDING',
          severity: 'ERROR',
          pairIndex: j,
          elementId: mfId,
          message: `Дискретная грань ${mfId} у шва имеет рассинхронизированную материальную связь.`,
        });
      } else {
        const adj = bus.getAdjacentElements(mfCheck.data.materialFaceId as MaterialFaceId);
        if (adj.status !== 'RESOLVED') {
          inconsistentBindingCount++;
        }
      }
    }

    // Группа C: материальные метрики по обе стороны ребра шва
    const refEdgeLengthsOnEdge: number[] = [];
    const currEdgeLengthsOnEdge: number[] = [];

    for (const fIdx of seamMeshFaceIndices) {
      const refEl = material.reference.elements[fIdx];
      const defEl = matChannel?.value.elements[fIdx];
      if (!refEl || !defEl) {
        nonFiniteMetricCount++;
        continue;
      }

      const localEdgeIdx = findLocalEdgeIndexInFace(
        refEl.vertexNodeIds,
        d0.u0NodeId,
        d1.u0NodeId
      );
      if (localEdgeIdx === -1) {
        inconsistentBindingCount++;
        continue;
      }

      const refLen = refEl.referenceEdgeLengths[localEdgeIdx];
      const currLen = defEl.value.currentEdgeLengths[localEdgeIdx];
      const relStrain = Math.abs(defEl.value.edgeRelativeStrains[localEdgeIdx]);

      if (!Number.isFinite(refLen) || !Number.isFinite(currLen) || !Number.isFinite(defEl.value.currentArea)) {
        nonFiniteMetricCount++;
        diagnostics.push({
          group: 'MATERIAL_METRIC',
          code: 'NON_FINITE_SEAM_METRIC',
          severity: 'ERROR',
          pairIndex: j,
          elementId: refEl.materialFaceId,
          message: `Неконечная метрика материального элемента ${refEl.materialFaceId} у шва.`,
        });
        continue;
      }

      refEdgeLengthsOnEdge.push(refLen);
      currEdgeLengthsOnEdge.push(currLen);

      const lenMismatch = Math.abs(currLen - refLen);
      if (lenMismatch > maxMaterialEdgeMismatch) maxMaterialEdgeMismatch = lenMismatch;
      if (relStrain > maxEdgeRelativeStrain) maxEdgeRelativeStrain = relStrain;

      const areaMismatch = Math.abs(defEl.value.currentArea - refEl.referenceArea);
      if (areaMismatch > maxAreaMismatch) maxAreaMismatch = areaMismatch;

      const areaRatioDev = Math.abs(defEl.value.areaRatioJ - 1);
      if (areaRatioDev > maxAreaRatioDeviation) maxAreaRatioDeviation = areaRatioDev;
    }

    if (refEdgeLengthsOnEdge.length === 2) {
      const refDiff = Math.abs(refEdgeLengthsOnEdge[0] - refEdgeLengthsOnEdge[1]);
      if (refDiff > maxReferenceEdgeMismatch) maxReferenceEdgeMismatch = refDiff;
      const edgeRefRecDiff = Math.max(
        Math.abs(refEdgeLengthsOnEdge[0] - edgeRec.referenceLength),
        Math.abs(refEdgeLengthsOnEdge[1] - edgeRec.referenceLength)
      );
      if (edgeRefRecDiff > maxReferenceEdgeMismatch) maxReferenceEdgeMismatch = edgeRefRecDiff;
    }

    if (currEdgeLengthsOnEdge.length === 2) {
      const currSideDiff = Math.abs(currEdgeLengthsOnEdge[0] - currEdgeLengthsOnEdge[1]);
      if (currSideDiff > maxMaterialEdgeMismatch) maxMaterialEdgeMismatch = currSideDiff;
    }

    checkedEdgeCount++;

    // Группа E: ориентация, нормали и двугранные углы через шов
    if (seamMeshFaceIndices.length >= 2 && spaChannel) {
      const fA = seamMeshFaceIndices[0];
      const fB = seamMeshFaceIndices[1];
      const spaA = spaChannel.value.elements[fA];
      const spaB = spaChannel.value.elements[fB];
      const refElA = material.reference.elements[fA];
      const refElB = material.reference.elements[fB];

      if (
        !spaA ||
        !spaB ||
        spaA.diagnosticStatus !== 'OK' ||
        spaB.diagnosticStatus !== 'OK' ||
        !refElA?.localBasis2D ||
        !refElB?.localBasis2D
      ) {
        degenerateFaceCount++;
        diagnostics.push({
          group: 'ORIENTATION_GEOMETRY',
          code: 'DEGENERATE_SEAM_FACE',
          severity: 'ERROR',
          pairIndex: j,
          elementId: matEdgeId,
          message: `Вырожденная грань или некорректный локальный базис на ребре шва ${matEdgeId}.`,
        });
      } else {
        orientationCheckedEdges++;
        const nA = spaA.value.normal;
        const nB = spaB.value.normal;
        const rawDot = dot3(nA, nB);
        if (rawDot < 0) {
          normalReversalCount++;
        }

        const tau = seamGluing.vGlueJacobianSign;
        const angle = alignedAngleRad(nA, nB, tau);
        if (angle > maxAlignedNormalAngleRad) maxAlignedNormalAngleRad = angle;

        // Если сетка фактор-склеена по ребру, сверяемся также с dihedralEdges из SpatialChannel
        if (meshEdgeIds.length === 1) {
          const dih = spaChannel.value.dihedralEdges.find(
            (e) =>
              (e.adjacentFaces[0] === fA && e.adjacentFaces[1] === fB) ||
              (e.adjacentFaces[0] === fB && e.adjacentFaces[1] === fA)
          );
          if (dih) {
            if (dih.value.orientationTransitionSign !== tau) {
              quotientSignMismatchCount++;
              diagnostics.push({
                group: 'ORIENTATION_GEOMETRY',
                code: 'DIHEDRAL_ORIENTATION_SIGN_MISMATCH',
                severity: 'ERROR',
                pairIndex: j,
                elementId: dih.elementId,
                message: `Знак перехода ориентации на ребре ${dih.elementId} (${dih.value.orientationTransitionSign}) не равен ${tau}.`,
              });
            }
            if (dih.value.dihedralAngleRad > maxDihedralAngleRad) {
              maxDihedralAngleRad = dih.value.dihedralAngleRad;
            }
          }
        } else {
          if (angle > maxDihedralAngleRad) {
            maxDihedralAngleRad = angle;
          }
        }

        if (seamMode === 'CLOSED_SEAM' && angle > tol.seamDihedralTolRad) {
          diagnostics.push({
            group: 'ORIENTATION_GEOMETRY',
            code: 'SEAM_NORMAL_DISCONTINUITY',
            severity: 'ERROR',
            pairIndex: j,
            elementId: matEdgeId,
            message: `Разрыв согласованной нормали через замкнутый шов ${matEdgeId}: угол=${angle.toFixed(4)} рад > ${tol.seamDihedralTolRad.toFixed(4)} рад.`,
          });
        }
      }
    }
  }

  if (maxReferenceEdgeMismatch > tol.materialEdgeTol) {
    diagnostics.push({
      group: 'MATERIAL_METRIC',
      code: 'REFERENCE_METRIC_MISMATCH',
      severity: 'ERROR',
      message: `Несогласованность эталонных длин рёбер шва: ${maxReferenceEdgeMismatch.toExponential(3)} > ${tol.materialEdgeTol.toExponential(3)}.`,
    });
  }
  if (maxMaterialEdgeMismatch > tol.materialEdgeTol) {
    diagnostics.push({
      group: 'MATERIAL_METRIC',
      code: 'MATERIAL_EDGE_LENGTH_MISMATCH',
      severity: 'ERROR',
      message: `Нарушено соответствие длин граничных рёбер шва: ${maxMaterialEdgeMismatch.toExponential(3)} > ${tol.materialEdgeTol.toExponential(3)}.`,
    });
  }
  if (seamMode === 'CLOSED_SEAM' && maxAreaMismatch > tol.areaMismatchTol) {
    diagnostics.push({
      group: 'MATERIAL_METRIC',
      code: 'SEAM_ADJACENT_AREA_MISMATCH',
      severity: 'ERROR',
      message: `Деформация площади прилегающих к замкнутому шву треугольников: ${maxAreaMismatch.toExponential(3)} > ${tol.areaMismatchTol.toExponential(3)}.`,
    });
  }

  const materialMetricStatus: SeamGroupStatus =
    nonFiniteMetricCount === 0 &&
    missingElementCount === 0 &&
    checkedEdgeCount === Math.max(0, expectedPairCount - 1) &&
    maxReferenceEdgeMismatch <= tol.materialEdgeTol &&
    maxMaterialEdgeMismatch <= tol.materialEdgeTol &&
    (seamMode === 'INTENTIONAL_CUT' || maxAreaMismatch <= tol.areaMismatchTol)
      ? 'PASSED'
      : 'FAILED';

  const adjacentElementConsistency =
    missingPairCount === 0 &&
    missingElementCount === 0 &&
    duplicateOrNonManifoldCount === 0 &&
    inconsistentBindingCount === 0 &&
    checkedEdgeCount === Math.max(0, expectedPairCount - 1) &&
    discreteMesh.topology.meshValidation === 'OK';

  const discreteElementsStatus: SeamGroupStatus = adjacentElementConsistency
    ? 'PASSED'
    : 'FAILED';

  const orientationConsistency =
    transverseInversionValid &&
    degenerateFaceCount === 0 &&
    quotientSignMismatchCount === 0 &&
    orientationCheckedEdges > 0;

  const normalConsistency =
    degenerateFaceCount === 0 &&
    orientationCheckedEdges > 0 &&
    (seamMode === 'INTENTIONAL_CUT' ||
      (maxAlignedNormalAngleRad <= tol.seamDihedralTolRad &&
        maxDihedralAngleRad <= tol.seamDihedralTolRad));

  const orientationGeometryStatus: SeamGroupStatus =
    orientationConsistency && normalConsistency ? 'PASSED' : 'FAILED';

  // --------------------------------------------------------------------------
  // ИТОГОВЫЙ СТАТУС И PROVENANCE (MMGV-SEAM-01)
  // --------------------------------------------------------------------------
  const allGroupsPassed =
    materialIdentityStatus === 'PASSED' &&
    spatialPositionStatus === 'PASSED' &&
    materialMetricStatus === 'PASSED' &&
    discreteElementsStatus === 'PASSED' &&
    orientationGeometryStatus === 'PASSED';

  const verificationStatus: VerificationStatus = allGroupsPassed ? 'PASSED' : 'FAILED';

  const residual =
    seamMode === 'CLOSED_SEAM'
      ? Math.max(
          Number.isFinite(maxPositionGap) ? maxPositionGap : Infinity,
          maxMaterialEdgeMismatch
        )
      : maxMaterialEdgeMismatch;

  const existingEntries = bus.getProvenanceReport().entries;
  const seamEntry: VerificationProvenance = {
    checkId: 'MMGV-SEAM-01',
    name: `Deformed Mobius Seam Audit (${seamMode})`,
    sourceModule: 'src/mmgv/seamAudit.ts',
    sourceSymbol: 'auditMobiusSeam',
    inputsOrigin: ['MATERIAL', 'DISCRETE_MESH', 'SPATIAL_R3'],
    referenceOrigin: ['ANALYTICAL', 'MATERIAL'],
    targetSubjectOrigin: 'SPATIAL_R3',
    mathModel:
      'Дискретно-пространственный аудит шва R2.1 (0, v) ~ (2pi, -v): идентичность узлов, позиционный зазор, длины граничных рёбер и согласованность нормалей с учётом tau = -1',
    referenceMathModel: 'GlueMap / SeamGluingSpec / MobiusSeamGlueTable',
    methodId: 'mmgv.seamAudit',
    referenceMethodId: 'topology.buildGlueMap + holonomy.SeamGluingSpec',
    domainOfValidity:
      'Замкнутый фактор-комплекс или явно зарегистрированный разрез шва с валидной триангуляцией и конечными координатами R3',
    primaryRouteNodes: [
      'bus.resolveSpatialPoint',
      'bus.resolveMeshElement',
      'mmgv.computeMaterialChannelMetrics',
      'mmgv.computeSpatialChannelMetrics',
    ],
    referenceRouteNodes: [
      'topology.buildGlueMap',
      'holonomy.createMobiusSurfaceEvaluator',
      'cutting.canonicalizePoint',
    ],
    sharedObjectRootNodes: ['params:MobiusParams', 'mesh:quotient-uv-grid'],
    dependsOn: existingEntries.some((e) => e.checkId === 'MMGV-BUS-02')
      ? ['MMGV-MAT-01', 'MMGV-SPA-01', 'MMGV-BUS-02']
      : [],
    claimedClass: 'CROSS_ORIGIN',
    isIndependentProven: true,
    coverageRatio: descriptors.length > 0 ? Math.min(1, descriptors.length / expectedPairCount) : 0,
    epistemicTag: 'VERIFIED-NUM',
    tolerance: seamMode === 'CLOSED_SEAM' ? tol.positionGapTol : tol.materialEdgeTol,
    residual: Number.isFinite(residual) ? residual : null,
    rawTestStatus: verificationStatus,
  };

  const registryReport = auditProvenanceRegistry([...existingEntries, seamEntry]);
  const audit = registryReport.audits.get('MMGV-SEAM-01')!;

  return {
    seamMode,
    checkedPairCount: descriptors.length,
    missingPairCount,
    maxPositionGap,
    meanPositionGap,
    maxMaterialEdgeMismatch,
    maxAreaMismatch,
    orientationConsistency,
    normalConsistency,
    adjacentElementConsistency,
    groups: {
      materialIdentity: {
        status: materialIdentityStatus,
        checkedPairCount: descriptors.length,
        missingPairCount,
        duplicatePairCount,
        nodeIdMismatchCount,
        addressMismatchCount,
        transverseMappingMismatchCount,
        involutionValid,
      },
      spatialPosition: {
        status: spatialPositionStatus,
        checkedPairCount: descriptors.length,
        finitePairCount: spatialFiniteCount,
        nonFiniteCount: spatialNonFiniteCount,
        maxPositionGap,
        meanPositionGap,
        unexpectedGapCount,
        intentionalCutGapObserved,
        cutExplicitlyRegistered,
      },
      materialMetric: {
        status: materialMetricStatus,
        checkedEdgeCount,
        maxReferenceEdgeMismatch,
        maxMaterialEdgeMismatch,
        maxEdgeRelativeStrain,
        maxAreaMismatch,
        maxAreaRatioDeviation,
      },
      discreteElements: {
        status: discreteElementsStatus,
        checkedEdgeCount,
        missingElementCount,
        duplicateOrNonManifoldCount,
        inconsistentBindingCount,
        adjacentElementConsistency,
        topologyValidation: discreteMesh.topology.meshValidation,
      },
      orientationAndGeometry: {
        status: orientationGeometryStatus,
        checkedEdgeCount: orientationCheckedEdges,
        orientationConsistency,
        normalConsistency,
        transverseInversionValid,
        normalReversalCount,
        maxAlignedNormalAngleRad,
        maxDihedralAngleRad,
        degenerateFaceCount,
      },
    },
    diagnostics,
    verificationStatus,
    provenance: {
      entry: seamEntry,
      audit,
      registryReport,
    },
  };
}
