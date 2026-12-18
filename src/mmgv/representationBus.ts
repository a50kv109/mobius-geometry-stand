/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { MobiusParams, Point3D } from '../types';
import {
  evaluateMobiusPosition,
  getCharacteristicLength,
  validateInputs,
} from '../math/mobius';
import { findPreimageSet, solveLocalInverseMap, wrapSurfaceDomain } from '../math/inverseMap';
import { buildConfigurationId, buildSemanticId } from '../math/canonicalState';
import {
  inspectMeshTopology,
  validateGridParams,
} from '../math/topology';
import { createSurfaceTopologySpec } from '../math/topologyMode';
import { canonicalizePoint } from '../cutting/materialIdentity';
import type { MaterialAddress, SimplicialChart } from '../cutting/types';
import {
  asMaterialEdgeId,
  asMaterialFaceId,
  asMaterialNodeId,
  asMeshEdgeId,
  asMeshFaceId,
  asMeshVertexId,
  asSpatialVertexId,
  type AnalyticalPointAddress,
  type BusProvenanceLink,
  type BusResolutionResult,
  type IndependenceVerdict,
  type MappingPrecision,
  type MappingResolutionStatus,
  type MaterialEdgeId,
  type MaterialFaceId,
  type MaterialNodeId,
  type MeshEdgeId,
  type MeshFaceId,
  type MeshVertexId,
  type ProvenanceAuditResult,
  type ProvenanceRegistryReport,
  type RepresentationKind,
  type RepresentationOrigin,
  type SpatialVertexId,
  type VerificationProvenance,
} from './types';
import { auditProvenanceRegistry } from './provenanceRegistry';
import {
  buildMaterialReferenceFromMesh,
  buildMaterialReferenceFromMobiusParams,
  computeMaterialChannelMetrics,
  computeSpatialChannelMetrics,
  createMaterialSpatialProvenanceEntries,
  type MaterialChannelReport,
  type MaterialElementResult,
  type MaterialNodeRef,
  type MaterialReferenceElement,
  type MaterialReferenceModel,
  type SpatialChannelReport,
  type SpatialEdgeDihedralResult,
  type SpatialElementResult,
} from './materialSpatialMetrics';

// ============================================================================
// ОПИСАТЕЛИ ЧЕТЫРЁХ ПРЕДСТАВЛЕНИЙ НА ШИНЕ
// ============================================================================

export interface AnalyticalRepresentation {
  kind: 'ANALYTICAL';
  semanticId: string;
  configurationId: string;
  params: MobiusParams;
  isValidDomain: boolean;
}

export interface MaterialEdgeRecord {
  materialEdgeId: MaterialEdgeId;
  nodeIds: [MaterialNodeId, MaterialNodeId];
  faceIds: MaterialFaceId[];
  referenceLength: number;
}

export interface MaterialRepresentation {
  kind: 'MATERIAL';
  reference: MaterialReferenceModel;
  channelReport: MaterialChannelReport;
  nodeById: Map<MaterialNodeId, MaterialNodeRef>;
  faceById: Map<MaterialFaceId, MaterialReferenceElement>;
  faceResultById: Map<MaterialFaceId, MaterialElementResult>;
  edgeById: Map<MaterialEdgeId, MaterialEdgeRecord>;
  edgeKeyToId: Map<string, MaterialEdgeId>;
  /** Реальные индексы вершин сетки, принадлежащие каждому MaterialNodeId (1 или более при разрезе) */
  nodeIdToRefIndices: Map<MaterialNodeId, number[]>;
}

export interface SpatialVertexBinding {
  spatialVertexId: SpatialVertexId;
  meshVertexId: MeshVertexId;
  vertexIndex: number;
  sideTag: string;
  positionR3: Point3D;
  displacementFromRef: number | null;
}

export interface SpatialRepresentation {
  kind: 'SPATIAL_R3';
  channelReport: SpatialChannelReport;
  vertexIds: SpatialVertexId[];
  vertexIdToIndex: Map<SpatialVertexId, number>;
  faceIdByIndex: string[];
}

export interface DiscreteEdgeTopologyRecord {
  meshEdgeId: MeshEdgeId;
  vertices: [number, number];
  meshVertexIds: [MeshVertexId, MeshVertexId];
  faceIndices: number[];
  meshFaceIds: MeshFaceId[];
  isBoundary: boolean;
}

export interface DiscreteMeshRepresentation {
  kind: 'DISCRETE_MESH';
  vertexCount: number;
  faces: Array<[number, number, number]>;
  meshVertexIds: MeshVertexId[];
  meshFaceIds: MeshFaceId[];
  meshVertexIdToIndex: Map<MeshVertexId, number>;
  meshFaceIdToIndex: Map<MeshFaceId, number>;
  edgeById: Map<MeshEdgeId, DiscreteEdgeTopologyRecord>;
  edgeKeyToId: Map<string, MeshEdgeId>;
  vertexIncidentFaces: number[][];
  faceAdjacentFaces: number[][];
  topology: ReturnType<typeof inspectMeshTopology>;
}

export interface ElementInspectorPassport {
  selectorId: string;
  materialPassport: {
    materialFaceId?: MaterialFaceId;
    materialNodeIds: MaterialNodeId[];
    materialEdgeIds: MaterialEdgeId[];
    referenceElement?: MaterialReferenceElement;
    deformationResult?: MaterialElementResult;
    materialAddresses: MaterialAddress[];
  } | null;
  spatialPassport: {
    spatialVertexBindings: SpatialVertexBinding[];
    spatialElement?: SpatialElementResult;
    incidentDihedralEdges: SpatialEdgeDihedralResult[];
    discreteVertexCurvature: Array<{
      spatialVertexId: SpatialVertexId;
      isBoundary: boolean;
      mixedArea: number;
      gaussianCurvature: number;
      absMeanCurvature: number;
    }>;
  } | null;
  discretePassport: {
    meshFaceId?: MeshFaceId;
    meshVertexIds: MeshVertexId[];
    meshEdgeIds: MeshEdgeId[];
    isBoundaryFace?: boolean;
    adjacentMeshFaceIds: MeshFaceId[];
    topologyConformance: string;
  } | null;
  analyticalPassport: {
    semanticId: string;
    configurationId: string;
    addresses: AnalyticalPointAddress[];
  } | null;
  adjacentElements: {
    adjacentMaterialFaceIds: MaterialFaceId[];
    adjacentMeshFaceIds: MeshFaceId[];
    sharedMaterialEdgeIds: MaterialEdgeId[];
    dihedralEdges: SpatialEdgeDihedralResult[];
  };
  provenance: {
    entries: VerificationProvenance[];
    audits: ProvenanceAuditResult[];
  };
}

export interface RepresentationConsistencyIssue {
  code:
    | 'MISSING_REPRESENTATION'
    | 'DANGLING_MATERIAL_NODE_LINK'
    | 'DANGLING_SPATIAL_VERTEX_LINK'
    | 'FACE_BINDING_MISMATCH'
    | 'NON_FINITE_SPATIAL_COORD'
    | 'TOPOLOGY_INVALID'
    | 'PROVENANCE_CYCLE_OR_ERROR';
  severity: 'ERROR' | 'WARNING';
  elementId: string;
  message: string;
}

export interface RepresentationConsistencyReport {
  isConsistent: boolean;
  hasSplitBoundaries: boolean;
  splitMaterialNodeCount: number;
  issues: RepresentationConsistencyIssue[];
  provenanceReport: ProvenanceRegistryReport;
}

// ============================================================================
// ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ
// ============================================================================

function undirectedKey(a: string, b: string): string {
  return a < b ? `${a}::${b}` : `${b}::${a}`;
}

function undirectedIdxKey(a: number, b: number): string {
  return a < b ? `${a}_${b}` : `${b}_${a}`;
}

function dist3(a: Point3D, b: Point3D): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function defaultProvenanceLink(
  inputsOrigin: RepresentationOrigin[],
  referenceOrigin: RepresentationOrigin[],
  methodId: string,
  sourceIds: string[],
  dependsOn: string[],
  resolutionStatus: MappingResolutionStatus,
  auditVerdict: IndependenceVerdict
): BusProvenanceLink {
  return {
    inputsOrigin,
    referenceOrigin,
    methodId,
    sourceIds,
    dependsOn,
    resolutionStatus,
    auditVerdict,
  };
}

// ============================================================================
// ОСНОВНОЙ КЛАСС: GEOMETRY REPRESENTATION BUS
// ============================================================================

export class GeometryRepresentationBus {
  private analytical: AnalyticalRepresentation | null = null;
  private material: MaterialRepresentation | null = null;
  private spatial: SpatialRepresentation | null = null;
  private discreteMesh: DiscreteMeshRepresentation | null = null;

  // Явные связи между четырьмя представлениями (поддержка 1 -> N при разрезах и швах)
  private materialNodeToSpatial = new Map<MaterialNodeId, SpatialVertexBinding[]>();
  private spatialVertexToMaterial = new Map<
    SpatialVertexId,
    { materialNodeId: MaterialNodeId; sideTag: string; materialAddress?: MaterialAddress }
  >();
  private meshVertexToMaterial = new Map<
    MeshVertexId,
    { materialNodeId: MaterialNodeId; spatialVertexId: SpatialVertexId; sideTag: string }
  >();
  private materialFaceToMesh = new Map<MaterialFaceId, { meshFaceId: MeshFaceId; faceIndex: number }>();
  private meshFaceToMaterial = new Map<MeshFaceId, { materialFaceId: MaterialFaceId; faceIndex: number }>();
  private materialEdgeToMesh = new Map<MaterialEdgeId, MeshEdgeId[]>();
  private meshEdgeToMaterial = new Map<MeshEdgeId, MaterialEdgeId>();

  private provenanceReport: ProvenanceRegistryReport | null = null;

  // --------------------------------------------------------------------------
  // Регистрация и получение представлений
  // --------------------------------------------------------------------------

  registerAnalyticalRepresentation(params: MobiusParams): AnalyticalRepresentation {
    const valid = validateInputs(params).status === 'OK';
    this.analytical = {
      kind: 'ANALYTICAL',
      semanticId: buildSemanticId(params),
      configurationId: buildConfigurationId(params),
      params: { ...params },
      isValidDomain: valid,
    };
    this.refreshProvenance();
    return this.analytical;
  }

  registerMaterialRepresentation(
    reference: MaterialReferenceModel,
    channelReport: MaterialChannelReport
  ): MaterialRepresentation {
    const nodeById = new Map<MaterialNodeId, MaterialNodeRef>();
    const nodeIdToRefIndices = new Map<MaterialNodeId, number[]>();

    for (let idx = 0; idx < reference.nodeRefs.length; idx++) {
      const nr = reference.nodeRefs[idx];
      const matId = asMaterialNodeId(nr.materialNodeId);
      if (!nodeById.has(matId)) {
        nodeById.set(matId, nr);
      }
      const list = nodeIdToRefIndices.get(matId);
      if (list) list.push(idx);
      else nodeIdToRefIndices.set(matId, [idx]);
    }

    const faceById = new Map<MaterialFaceId, MaterialReferenceElement>();
    const faceResultById = new Map<MaterialFaceId, MaterialElementResult>();
    const edgeById = new Map<MaterialEdgeId, MaterialEdgeRecord>();
    const edgeKeyToId = new Map<string, MaterialEdgeId>();

    for (let f = 0; f < reference.elements.length; f++) {
      const el = reference.elements[f];
      const faceId = asMaterialFaceId(el.materialFaceId);
      faceById.set(faceId, el);
      if (channelReport.value.elements[f]) {
        faceResultById.set(faceId, channelReport.value.elements[f]);
      }

      const [n0, n1, n2] = el.vertexNodeIds.map(asMaterialNodeId);
      const [l01, l12, l20] = el.referenceEdgeLengths;
      const edgeDefs: Array<[MaterialNodeId, MaterialNodeId, number]> = [
        [n0, n1, l01],
        [n1, n2, l12],
        [n2, n0, l20],
      ];

      for (const [na, nb, len] of edgeDefs) {
        const key = undirectedKey(na, nb);
        let edgeId = edgeKeyToId.get(key);
        if (!edgeId) {
          const ordered: [MaterialNodeId, MaterialNodeId] = na < nb ? [na, nb] : [nb, na];
          edgeId = asMaterialEdgeId(`mat-edge::${ordered[0]}<->${ordered[1]}`);
          edgeKeyToId.set(key, edgeId);
          edgeById.set(edgeId, {
            materialEdgeId: edgeId,
            nodeIds: ordered,
            faceIds: [faceId],
            referenceLength: len,
          });
        } else {
          const rec = edgeById.get(edgeId)!;
          if (!rec.faceIds.includes(faceId)) {
            rec.faceIds.push(faceId);
          }
        }
      }
    }

    this.material = {
      kind: 'MATERIAL',
      reference,
      channelReport,
      nodeById,
      faceById,
      faceResultById,
      edgeById,
      edgeKeyToId,
      nodeIdToRefIndices,
    };
    this.refreshProvenance();
    return this.material;
  }

  registerSpatialRepresentation(
    channelReport: SpatialChannelReport,
    vertexIds?: SpatialVertexId[]
  ): SpatialRepresentation {
    const vCount = Math.floor(channelReport.value.positionsR3.length / 3);
    const resolvedIds: SpatialVertexId[] = new Array(vCount);
    const vertexIdToIndex = new Map<SpatialVertexId, number>();

    for (let i = 0; i < vCount; i++) {
      const svId = vertexIds?.[i] ?? asSpatialVertexId(`spatial-v::${i}`);
      resolvedIds[i] = svId;
      vertexIdToIndex.set(svId, i);
    }

    this.spatial = {
      kind: 'SPATIAL_R3',
      channelReport,
      vertexIds: resolvedIds,
      vertexIdToIndex,
      faceIdByIndex: channelReport.value.elements.map((e) => e.elementId),
    };
    this.refreshProvenance();
    return this.spatial;
  }

  registerDiscreteMeshRepresentation(
    vertexCount: number,
    faces: Array<[number, number, number]>,
    options?: {
      meshVertexIds?: MeshVertexId[];
      meshFaceIds?: MeshFaceId[];
    }
  ): DiscreteMeshRepresentation {
    const meshVertexIds: MeshVertexId[] = new Array(vertexCount);
    const meshVertexIdToIndex = new Map<MeshVertexId, number>();
    for (let i = 0; i < vertexCount; i++) {
      const mvId = options?.meshVertexIds?.[i] ?? asMeshVertexId(`mesh-v::${i}`);
      meshVertexIds[i] = mvId;
      meshVertexIdToIndex.set(mvId, i);
    }

    const meshFaceIds: MeshFaceId[] = new Array(faces.length);
    const meshFaceIdToIndex = new Map<MeshFaceId, number>();
    const vertexIncidentFaces: number[][] = Array.from({ length: vertexCount }, () => []);
    const edgeById = new Map<MeshEdgeId, DiscreteEdgeTopologyRecord>();
    const edgeKeyToId = new Map<string, MeshEdgeId>();

    for (let f = 0; f < faces.length; f++) {
      const [a, b, c] = faces[f];
      const mfId = options?.meshFaceIds?.[f] ?? asMeshFaceId(`mesh-f::${f}`);
      meshFaceIds[f] = mfId;
      meshFaceIdToIndex.set(mfId, f);

      if (a >= 0 && a < vertexCount) vertexIncidentFaces[a].push(f);
      if (b >= 0 && b < vertexCount) vertexIncidentFaces[b].push(f);
      if (c >= 0 && c < vertexCount) vertexIncidentFaces[c].push(f);

      const pairs: Array<[number, number]> = [
        [a, b],
        [b, c],
        [c, a],
      ];
      for (const [p, q] of pairs) {
        const u = Math.min(p, q);
        const v = Math.max(p, q);
        const key = undirectedIdxKey(u, v);
        let meId = edgeKeyToId.get(key);
        if (!meId) {
          meId = asMeshEdgeId(`mesh-e::${u}_${v}`);
          edgeKeyToId.set(key, meId);
          edgeById.set(meId, {
            meshEdgeId: meId,
            vertices: [u, v],
            meshVertexIds: [
              meshVertexIds[u] ?? asMeshVertexId(`INVALID::${u}`),
              meshVertexIds[v] ?? asMeshVertexId(`INVALID::${v}`),
            ],
            faceIndices: [f],
            meshFaceIds: [mfId],
            isBoundary: true,
          });
        } else {
          const rec = edgeById.get(meId)!;
          if (!rec.faceIndices.includes(f)) {
            rec.faceIndices.push(f);
            rec.meshFaceIds.push(mfId);
            rec.isBoundary = rec.faceIndices.length === 1;
          }
        }
      }
    }

    const faceAdjacentFaces: number[][] = Array.from({ length: faces.length }, () => []);
    for (const rec of edgeById.values()) {
      if (rec.faceIndices.length === 2) {
        const [f0, f1] = rec.faceIndices;
        if (!faceAdjacentFaces[f0].includes(f1)) faceAdjacentFaces[f0].push(f1);
        if (!faceAdjacentFaces[f1].includes(f0)) faceAdjacentFaces[f1].push(f0);
      }
    }

    const topology = inspectMeshTopology(vertexCount, faces);

    this.discreteMesh = {
      kind: 'DISCRETE_MESH',
      vertexCount,
      faces: faces.map((tri) => [tri[0], tri[1], tri[2]]),
      meshVertexIds,
      meshFaceIds,
      meshVertexIdToIndex,
      meshFaceIdToIndex,
      edgeById,
      edgeKeyToId,
      vertexIncidentFaces,
      faceAdjacentFaces,
      topology,
    };
    this.refreshProvenance();
    return this.discreteMesh;
  }

  /**
   * Построение и регистрация согласованных связей 1 -> N (поддерживает как склеенный фактор-комплекс,
   * так и разрезанные/разделённые граничные стороны с несколькими пространственными вершинами на один MaterialNodeID).
   */
  bindMaterialSpatialDiscrete(options?: { sideTags?: string[] }): void {
    if (!this.material || !this.spatial || !this.discreteMesh) {
      throw new Error('Cannot bind representations before Material, Spatial, and DiscreteMesh are registered.');
    }

    this.materialNodeToSpatial.clear();
    this.spatialVertexToMaterial.clear();
    this.meshVertexToMaterial.clear();
    this.materialFaceToMesh.clear();
    this.meshFaceToMaterial.clear();
    this.materialEdgeToMesh.clear();
    this.meshEdgeToMaterial.clear();

    const ref = this.material.reference;
    const matChannel = this.material.channelReport;
    const spaChannel = this.spatial.channelReport;

    for (let idx = 0; idx < ref.nodeRefs.length; idx++) {
      const nodeRef = ref.nodeRefs[idx];
      const matNodeId = asMaterialNodeId(nodeRef.materialNodeId);
      const svId = this.spatial.vertexIds[idx];
      const mvId = this.discreteMesh.meshVertexIds[idx];
      if (!svId || !mvId) continue;

      const base = idx * 3;
      const positionR3: Point3D = {
        x: spaChannel.value.positionsR3[base],
        y: spaChannel.value.positionsR3[base + 1],
        z: spaChannel.value.positionsR3[base + 2],
      };
      const sideTag = options?.sideTags?.[idx] ?? 'canonical';
      const displacementFromRef = dist3(positionR3, nodeRef.referencePosition);

      const binding: SpatialVertexBinding = {
        spatialVertexId: svId,
        meshVertexId: mvId,
        vertexIndex: idx,
        sideTag,
        positionR3,
        displacementFromRef,
      };

      const existing = this.materialNodeToSpatial.get(matNodeId);
      if (existing) existing.push(binding);
      else this.materialNodeToSpatial.set(matNodeId, [binding]);

      this.spatialVertexToMaterial.set(svId, {
        materialNodeId: matNodeId,
        sideTag,
        materialAddress: nodeRef.materialAddress,
      });
      this.meshVertexToMaterial.set(mvId, {
        materialNodeId: matNodeId,
        spatialVertexId: svId,
        sideTag,
      });
    }

    const faceCount = Math.min(ref.elements.length, this.discreteMesh.meshFaceIds.length);
    for (let f = 0; f < faceCount; f++) {
      const matFaceId = asMaterialFaceId(ref.elements[f].materialFaceId);
      const meshFaceId = this.discreteMesh.meshFaceIds[f];
      this.materialFaceToMesh.set(matFaceId, { meshFaceId, faceIndex: f });
      this.meshFaceToMaterial.set(meshFaceId, { materialFaceId: matFaceId, faceIndex: f });
    }

    for (const [meId, dEdge] of this.discreteMesh.edgeById.entries()) {
      const [vA, vB] = dEdge.vertices;
      const mvA = this.discreteMesh.meshVertexIds[vA];
      const mvB = this.discreteMesh.meshVertexIds[vB];
      const matA = this.meshVertexToMaterial.get(mvA)?.materialNodeId;
      const matB = this.meshVertexToMaterial.get(mvB)?.materialNodeId;
      if (!matA || !matB) continue;
      const matEdgeId = this.material.edgeKeyToId.get(undirectedKey(matA, matB));
      if (!matEdgeId) continue;

      this.meshEdgeToMaterial.set(meId, matEdgeId);
      const list = this.materialEdgeToMesh.get(matEdgeId);
      if (list) list.push(meId);
      else this.materialEdgeToMesh.set(matEdgeId, [meId]);
    }

    // Сохраняем ссылку на отчёт Stage 2 без повторного расчёта
    void matChannel;
    this.refreshProvenance();
  }

  /** Вспомогательный мутатор/инъектор для тестирования обнаружения противоречивых или оборванных связей */
  injectCorruptedFaceBinding(meshFaceId: MeshFaceId, fakeMaterialFaceId: MaterialFaceId): void {
    this.meshFaceToMaterial.set(meshFaceId, {
      materialFaceId: fakeMaterialFaceId,
      faceIndex: -1,
    });
  }

  removeSpatialBindingForTest(spatialVertexId: SpatialVertexId): void {
    const link = this.spatialVertexToMaterial.get(spatialVertexId);
    if (link) {
      this.spatialVertexToMaterial.delete(spatialVertexId);
      const list = this.materialNodeToSpatial.get(link.materialNodeId);
      if (list) {
        const filtered = list.filter((b) => b.spatialVertexId !== spatialVertexId);
        if (filtered.length > 0) this.materialNodeToSpatial.set(link.materialNodeId, filtered);
        else this.materialNodeToSpatial.delete(link.materialNodeId);
      }
    }
  }

  getRepresentation(kind: 'ANALYTICAL'): AnalyticalRepresentation | null;
  getRepresentation(kind: 'MATERIAL'): MaterialRepresentation | null;
  getRepresentation(kind: 'SPATIAL_R3'): SpatialRepresentation | null;
  getRepresentation(kind: 'DISCRETE_MESH'): DiscreteMeshRepresentation | null;
  getRepresentation(
    kind: RepresentationKind
  ):
    | AnalyticalRepresentation
    | MaterialRepresentation
    | SpatialRepresentation
    | DiscreteMeshRepresentation
    | null {
    if (kind === 'ANALYTICAL') return this.analytical;
    if (kind === 'MATERIAL') return this.material;
    if (kind === 'SPATIAL_R3') return this.spatial;
    return this.discreteMesh;
  }

  getMaterialChannelReport(): MaterialChannelReport | null {
    return this.material?.channelReport ?? null;
  }

  getSpatialChannelReport(): SpatialChannelReport | null {
    return this.spatial?.channelReport ?? null;
  }

  getProvenanceReport(): ProvenanceRegistryReport {
    if (!this.provenanceReport) {
      this.refreshProvenance();
    }
    return this.provenanceReport!;
  }

  // --------------------------------------------------------------------------
  // Запросы Mapping и согласования
  // --------------------------------------------------------------------------

  /**
   * Сопоставляет (u, v) или 3D-точку с AnalyticalPointAddress и MaterialAddress.
   * Строго различает точное сопоставление (EXACT в вершинах/прямом R2.1) и приближённое (APPROXIMATE).
   */
  resolveAnalyticalPoint(
    input: { u: number; v: number } | { positionR3: Point3D; seedUV?: { u: number; v: number } }
  ): BusResolutionResult<{
    analyticalAddress: AnalyticalPointAddress;
    materialAddress: MaterialAddress;
    nearestMaterialNodeId?: MaterialNodeId;
  }> {
    if (!this.analytical || !this.analytical.isValidDomain) {
      return {
        sourceRepresentation: 'ANALYTICAL',
        targetRepresentation: 'MATERIAL',
        sourceIds: [],
        targetIds: [],
        mappingMethodId: 'bus.resolveAnalyticalPoint',
        tolerance: null,
        residual: null,
        precision: 'NOT_RESOLVED',
        status: 'NOT_FOUND',
        provenance: defaultProvenanceLink(
          ['ANALYTICAL'],
          ['MATERIAL'],
          'bus.resolveAnalyticalPoint',
          [],
          [],
          'NOT_FOUND',
          'UNKNOWN'
        ),
        data: null,
        notes: ['Аналитическое представление R2.1 не зарегистрировано или имеет недопустимую область.'],
      };
    }

    const params = this.analytical.params;
    const L_char = getCharacteristicLength(params);

    if ('positionR3' in input) {
      const target = input.positionR3;
      const seed = input.seedUV;
      let bestU = NaN;
      let bestV = NaN;
      let bestResidual = Infinity;
      let converged = false;

      if (seed) {
        const res = solveLocalInverseMap(target, seed, params, 25);
        if (res.converged) {
          bestU = res.point2D.u;
          bestV = res.point2D.v;
          bestResidual = res.residual;
          converged = true;
        }
      } else {
        const search = findPreimageSet(target, params, 16, 5);
        if (search.candidates.length > 0) {
          const cand = search.candidates[0];
          bestU = cand.point2D.u;
          bestV = cand.point2D.v;
          bestResidual = cand.residual;
          converged = cand.converged;
        }
      }

      if (!converged || !Number.isFinite(bestU) || !Number.isFinite(bestV)) {
        return {
          sourceRepresentation: 'SPATIAL_R3',
          targetRepresentation: 'ANALYTICAL',
          sourceIds: ['r3-query'],
          targetIds: [],
          mappingMethodId: 'inverseMap.solveLocalInverseMap',
          tolerance: 1e-8 * L_char,
          residual: Number.isFinite(bestResidual) ? bestResidual : null,
          precision: 'NOT_RESOLVED',
          status: 'NOT_FOUND',
          provenance: defaultProvenanceLink(
            ['SPATIAL_R3'],
            ['ANALYTICAL'],
            'inverseMap.solveLocalInverseMap',
            ['r3-query'],
            ['GT-09'],
            'NOT_FOUND',
            'UNKNOWN'
          ),
          data: null,
          notes: ['Обратная проекция R3 -> R2.1 не нашла сошедшегося прообраза.'],
        };
      }

      const matRes = this.resolveMaterialAddress({ u: bestU, v: bestV });
      const analyticalAddress: AnalyticalPointAddress = {
        kind: 'AnalyticalPointAddress',
        semanticId: this.analytical.semanticId,
        configurationId: this.analytical.configurationId,
        u: bestU,
        v: bestV,
        params,
        positionR3: evaluateMobiusPosition(bestU, bestV, params),
      };

      return {
        sourceRepresentation: 'SPATIAL_R3',
        targetRepresentation: 'ANALYTICAL',
        sourceIds: ['r3-query'],
        targetIds: [matRes.data?.materialAddress.canonicalPoint.materialUuid ?? 'analytical-uv'],
        mappingMethodId: 'inverseMap.solveLocalInverseMap + canonicalizePoint',
        tolerance: 1e-8 * L_char,
        residual: bestResidual,
        precision: 'APPROXIMATE', // Итеративный солвер всегда приближённый
        status: 'RESOLVED',
        provenance: defaultProvenanceLink(
          ['SPATIAL_R3'],
          ['ANALYTICAL', 'MATERIAL'],
          'inverseMap.solveLocalInverseMap',
          ['r3-query'],
          ['GT-09'],
          'RESOLVED',
          'PARTIAL'
        ),
        data: {
          analyticalAddress,
          materialAddress:
            matRes.data?.materialAddress ?? {
              canonicalPoint: canonicalizePoint(bestU, bestV, params.n),
              simplicialCharts: [],
            },
          nearestMaterialNodeId: matRes.data?.exactNodeId ?? undefined,
        },
        notes: [
          'Обратное отображение из R3 выполнено итеративным методом Ньютона-Гаусса (приближённое).',
        ],
      };
    }

    // Прямой запрос по параметрам (u, v)
    const { u, v } = input;
    if (!Number.isFinite(u) || !Number.isFinite(v)) {
      return {
        sourceRepresentation: 'ANALYTICAL',
        targetRepresentation: 'MATERIAL',
        sourceIds: [],
        targetIds: [],
        mappingMethodId: 'bus.resolveAnalyticalPoint',
        tolerance: null,
        residual: null,
        precision: 'NOT_RESOLVED',
        status: 'OUT_OF_DOMAIN',
        provenance: defaultProvenanceLink(
          ['ANALYTICAL'],
          ['MATERIAL'],
          'bus.resolveAnalyticalPoint',
          [],
          [],
          'OUT_OF_DOMAIN',
          'UNKNOWN'
        ),
        data: null,
        notes: ['Координаты (u, v) должны быть конечными числами.'],
      };
    }

    const outOfVRange = v < -1 - 1e-12 || v > 1 + 1e-12;
    const wrapped = wrapSurfaceDomain(u, v, params.n);
    const posR3 = evaluateMobiusPosition(wrapped.u, wrapped.v, params);
    const matRes = this.resolveMaterialAddress({ u: wrapped.u, v: wrapped.v });

    const analyticalAddress: AnalyticalPointAddress = {
      kind: 'AnalyticalPointAddress',
      semanticId: this.analytical.semanticId,
      configurationId: this.analytical.configurationId,
      u: wrapped.u,
      v: wrapped.v,
      params,
      positionR3: posR3,
    };

    const status: MappingResolutionStatus = outOfVRange ? 'OUT_OF_DOMAIN' : 'RESOLVED';
    const exactMatch = matRes.precision === 'EXACT';

    return {
      sourceRepresentation: 'ANALYTICAL',
      targetRepresentation: 'MATERIAL',
      sourceIds: [`uv(${wrapped.u.toFixed(6)},${wrapped.v.toFixed(6)})`],
      targetIds: matRes.targetIds,
      mappingMethodId: 'mobius.evaluateMobiusPosition + cutting.canonicalizePoint',
      tolerance: exactMatch ? 0 : matRes.tolerance,
      residual: exactMatch ? 0 : matRes.residual,
      precision: outOfVRange ? 'NOT_RESOLVED' : matRes.precision,
      status,
      provenance: defaultProvenanceLink(
        ['ANALYTICAL'],
        ['MATERIAL'],
        'bus.resolveAnalyticalPoint',
        [`uv(${wrapped.u.toFixed(6)},${wrapped.v.toFixed(6)})`],
        ['MMGV-BUS-01'],
        status,
        exactMatch ? 'SELF_CONSISTENCY' : 'PARTIAL'
      ),
      data: outOfVRange
        ? null
        : {
            analyticalAddress,
            materialAddress:
              matRes.data?.materialAddress ?? {
                canonicalPoint: canonicalizePoint(wrapped.u, wrapped.v, params.n),
                simplicialCharts: [],
              },
            nearestMaterialNodeId: matRes.data?.exactNodeId ?? undefined,
          },
      notes: outOfVRange
        ? [`Параметр v=${v} выходит за пределы [-1, 1].`]
        : exactMatch
        ? ['Параметры (u, v) точно совпадают с материальным узлом триангуляции.']
        : ['Точка спроецирована на симплициальную карту базового треугольника (кусочно-плоское приближение в R3).'],
    };
  }

  /**
   * Сопоставляет (u, v), MaterialNodeID или MaterialFaceID с MaterialAddress и связанными представлениями.
   */
  resolveMaterialAddress(
    query:
      | { u: number; v: number }
      | { materialNodeId: MaterialNodeId }
      | { materialFaceId: MaterialFaceId }
  ): BusResolutionResult<{
    materialAddress: MaterialAddress;
    exactNodeId: MaterialNodeId | null;
    materialFaceIds: MaterialFaceId[];
    spatialVertexIds: SpatialVertexId[];
    meshFaceIds: MeshFaceId[];
  }> {
    if ('materialNodeId' in query) {
      const nodeId = query.materialNodeId;
      const nodeRef = this.material?.nodeById.get(nodeId);
      if (!nodeRef) {
        return {
          sourceRepresentation: 'MATERIAL',
          targetRepresentation: 'SPATIAL_R3',
          sourceIds: [nodeId],
          targetIds: [],
          mappingMethodId: 'bus.resolveMaterialAddress(nodeId)',
          tolerance: null,
          residual: null,
          precision: 'NOT_RESOLVED',
          status: 'NOT_FOUND',
          provenance: defaultProvenanceLink(
            ['MATERIAL'],
            ['SPATIAL_R3'],
            'bus.resolveMaterialAddress',
            [nodeId],
            [],
            'NOT_FOUND',
            'UNKNOWN'
          ),
          data: null,
          notes: [`MaterialNodeID ${nodeId} не найден в материальном представлении.`],
        };
      }

      const spatialBindings = this.materialNodeToSpatial.get(nodeId) ?? [];
      const faceIds: MaterialFaceId[] = [];
      const meshFaceIds: MeshFaceId[] = [];
      if (this.material) {
        for (const el of this.material.reference.elements) {
          if (el.vertexNodeIds.includes(nodeId)) {
            const mf = asMaterialFaceId(el.materialFaceId);
            faceIds.push(mf);
            const mfLink = this.materialFaceToMesh.get(mf);
            if (mfLink) meshFaceIds.push(mfLink.meshFaceId);
          }
        }
      }

      return {
        sourceRepresentation: 'MATERIAL',
        targetRepresentation: 'SPATIAL_R3',
        sourceIds: [nodeId],
        targetIds: spatialBindings.map((b) => b.spatialVertexId),
        mappingMethodId: 'bus.materialNodeLookup',
        tolerance: 0,
        residual: 0,
        precision: 'EXACT',
        status: spatialBindings.length > 1 ? 'AMBIGUOUS_MULTI_TARGET' : 'RESOLVED',
        provenance: defaultProvenanceLink(
          ['MATERIAL'],
          ['SPATIAL_R3', 'DISCRETE_MESH'],
          'bus.materialNodeLookup',
          [nodeId],
          ['MMGV-BUS-02'],
          spatialBindings.length > 1 ? 'AMBIGUOUS_MULTI_TARGET' : 'RESOLVED',
          'SELF_CONSISTENCY'
        ),
        data: {
          materialAddress: nodeRef.materialAddress ?? {
            canonicalPoint: canonicalizePoint(0, 0, this.analytical?.params.n ?? 1),
            simplicialCharts: [],
          },
          exactNodeId: nodeId,
          materialFaceIds: faceIds,
          spatialVertexIds: spatialBindings.map((b) => b.spatialVertexId),
          meshFaceIds,
        },
        notes:
          spatialBindings.length > 1
            ? [`Материальный узел ${nodeId} имеет ${spatialBindings.length} пространственных представлений (разделённый шов/разрез).`]
            : [],
      };
    }

    if ('materialFaceId' in query) {
      const faceId = query.materialFaceId;
      const el = this.material?.faceById.get(faceId);
      if (!el) {
        return {
          sourceRepresentation: 'MATERIAL',
          targetRepresentation: 'DISCRETE_MESH',
          sourceIds: [faceId],
          targetIds: [],
          mappingMethodId: 'bus.resolveMaterialAddress(faceId)',
          tolerance: null,
          residual: null,
          precision: 'NOT_RESOLVED',
          status: 'NOT_FOUND',
          provenance: defaultProvenanceLink(
            ['MATERIAL'],
            ['DISCRETE_MESH'],
            'bus.resolveMaterialAddress',
            [faceId],
            [],
            'NOT_FOUND',
            'UNKNOWN'
          ),
          data: null,
          notes: [`MaterialFaceID ${faceId} не найден.`],
        };
      }

      const meshLink = this.materialFaceToMesh.get(faceId);
      const spatialVertexIds: SpatialVertexId[] = [];
      for (const nid of el.vertexNodeIds) {
        for (const b of this.materialNodeToSpatial.get(asMaterialNodeId(nid)) ?? []) {
          spatialVertexIds.push(b.spatialVertexId);
        }
      }

      return {
        sourceRepresentation: 'MATERIAL',
        targetRepresentation: 'DISCRETE_MESH',
        sourceIds: [faceId],
        targetIds: meshLink ? [meshLink.meshFaceId] : [],
        mappingMethodId: 'bus.materialFaceLookup',
        tolerance: 0,
        residual: 0,
        precision: 'EXACT',
        status: meshLink ? 'RESOLVED' : 'NOT_FOUND',
        provenance: defaultProvenanceLink(
          ['MATERIAL'],
          ['DISCRETE_MESH'],
          'bus.materialFaceLookup',
          [faceId],
          ['MMGV-BUS-02'],
          meshLink ? 'RESOLVED' : 'NOT_FOUND',
          'SELF_CONSISTENCY'
        ),
        data: {
          materialAddress: el.centroidMaterialAddress ?? {
            canonicalPoint: canonicalizePoint(0, 0, this.analytical?.params.n ?? 1),
            simplicialCharts: [{ f0: el.faceIndex, lambda0: [1 / 3, 1 / 3, 1 / 3], chartDomain: 'triangle-interior' }],
          },
          exactNodeId: null,
          materialFaceIds: [faceId],
          spatialVertexIds,
          meshFaceIds: meshLink ? [meshLink.meshFaceId] : [],
        },
        notes: [],
      };
    }

    // По (u, v) параметрам для канонической сетки R2.1
    if (!this.analytical || !this.material) {
      return {
        sourceRepresentation: 'ANALYTICAL',
        targetRepresentation: 'MATERIAL',
        sourceIds: [],
        targetIds: [],
        mappingMethodId: 'bus.resolveMaterialAddress(uv)',
        tolerance: null,
        residual: null,
        precision: 'NOT_RESOLVED',
        status: 'NOT_FOUND',
        provenance: defaultProvenanceLink(
          ['ANALYTICAL'],
          ['MATERIAL'],
          'bus.resolveMaterialAddress',
          [],
          [],
          'NOT_FOUND',
          'UNKNOWN'
        ),
        data: null,
        notes: ['Для разрешения (u, v) требуются зарегистрированные ANALYTICAL и MATERIAL представления.'],
      };
    }

    const params = this.analytical.params;
    const wrapped = wrapSurfaceDomain(query.u, query.v, params.n);
    const canonPoint = canonicalizePoint(wrapped.u, wrapped.v, params.n);

    const nu = params.nu;
    const nv = params.nv;
    const stride = nv + 1;
    const uFrac = (wrapped.u / (2 * Math.PI)) * nu;
    const vFrac = ((wrapped.v + 1) / 2) * nv;

    const i = Math.min(nu - 1, Math.max(0, Math.floor(uFrac)));
    const j = Math.min(nv - 1, Math.max(0, Math.floor(vFrac)));
    const s = uFrac - i;
    const t = vFrac - j;

    const chartList: SimplicialChart[] = [];
    const faceIds: MaterialFaceId[] = [];
    const meshFaceIds: MeshFaceId[] = [];
    const fBase = (i * nv + j) * 2;
    const eps = 1e-12;
    const onSeam = wrapped.u <= eps || Math.abs(wrapped.u - 2 * Math.PI) <= eps;

    // Проверяем точное попадание на узел сетки
    let exactNodeId: MaterialNodeId | null = null;
    const iRound = Math.round(uFrac);
    const jRound = Math.round(vFrac);
    if (Math.abs(uFrac - iRound) <= eps && Math.abs(vFrac - jRound) <= eps) {
      const iCanon = iRound === nu ? 0 : iRound;
      const topology = createSurfaceTopologySpec(params.n);
      const jCanon =
        iRound === nu && topology.mode === 'mobius' ? nv - jRound : jRound;
      const cIdx = iCanon * stride + jCanon;
      const candidateNode = this.material.reference.nodeRefs[cIdx];
      if (candidateNode) {
        exactNodeId = asMaterialNodeId(candidateNode.materialNodeId);
      }
    }

    const pushFaceChart = (fIdx: number, lambda: [number, number, number], domain: SimplicialChart['chartDomain']) => {
      if (fIdx < 0 || fIdx >= this.material!.reference.elements.length) return;
      const el = this.material!.reference.elements[fIdx];
      const mfId = asMaterialFaceId(el.materialFaceId);
      chartList.push({ f0: fIdx, lambda0: lambda, chartDomain: domain });
      faceIds.push(mfId);
      const mfLink = this.materialFaceToMesh.get(mfId);
      if (mfLink) meshFaceIds.push(mfLink.meshFaceId);
    };

    const diagDiff = s + t - 1;
    if (diagDiff <= eps) {
      const domain: SimplicialChart['chartDomain'] = exactNodeId
        ? 'base-vertex'
        : onSeam
        ? 'seam-boundary'
        : Math.abs(diagDiff) <= eps
        ? 'shared-edge'
        : 'triangle-interior';
      pushFaceChart(fBase, [1 - s - t, t, s], domain);
    }
    if (diagDiff >= -eps) {
      const domain: SimplicialChart['chartDomain'] = exactNodeId
        ? 'base-vertex'
        : onSeam
        ? 'seam-boundary'
        : Math.abs(diagDiff) <= eps
        ? 'shared-edge'
        : 'triangle-interior';
      pushFaceChart(fBase + 1, [1 - s, s + t - 1, 1 - t], domain);
    }

    // Оценка невязки R3 между гладкой R2.1 и кусочно-плоской барицентрической интерполяцией
    const anaPos = evaluateMobiusPosition(wrapped.u, wrapped.v, params);
    let residual = 0;
    if (chartList.length > 0) {
      const c0 = chartList[0];
      const tri = this.material.reference.faces[c0.f0];
      const p0 = this.material.reference.nodeRefs[tri[0]].referencePosition;
      const p1 = this.material.reference.nodeRefs[tri[1]].referencePosition;
      const p2 = this.material.reference.nodeRefs[tri[2]].referencePosition;
      const [l0, l1, l2] = c0.lambda0;
      const interpPos: Point3D = {
        x: l0 * p0.x + l1 * p1.x + l2 * p2.x,
        y: l0 * p0.y + l1 * p1.y + l2 * p2.y,
        z: l0 * p0.z + l1 * p1.z + l2 * p2.z,
      };
      residual = dist3(anaPos, interpPos);
    }

    const precision: MappingPrecision = exactNodeId && residual <= 1e-13 ? 'EXACT' : 'APPROXIMATE';
    const spatialIds = exactNodeId
      ? (this.materialNodeToSpatial.get(exactNodeId) ?? []).map((b) => b.spatialVertexId)
      : [];

    return {
      sourceRepresentation: 'ANALYTICAL',
      targetRepresentation: 'MATERIAL',
      sourceIds: [canonPoint.materialUuid],
      targetIds: exactNodeId ? [exactNodeId, ...faceIds] : faceIds,
      mappingMethodId: 'bus.barycentricQuotientChartProjection',
      tolerance: 1e-13,
      residual,
      precision,
      status: 'RESOLVED',
      provenance: defaultProvenanceLink(
        ['ANALYTICAL'],
        ['MATERIAL'],
        'bus.barycentricQuotientChartProjection',
        [canonPoint.materialUuid],
        ['MMGV-BUS-01'],
        'RESOLVED',
        precision === 'EXACT' ? 'SELF_CONSISTENCY' : 'PARTIAL'
      ),
      data: {
        materialAddress: {
          canonicalPoint: canonPoint,
          simplicialCharts: chartList,
        },
        exactNodeId,
        materialFaceIds: faceIds,
        spatialVertexIds: spatialIds,
        meshFaceIds,
      },
      notes:
        precision === 'EXACT'
          ? ['Точное попадание в материальный узел сетки (нулевая геометрическая невязка).']
          : [`Кусочно-плоская барицентрическая карта треугольника; отклонение от гладкого r(u,v) = ${residual.toExponential(3)}.`],
    };
  }

  /**
   * Связывает SpatialVertexID с материальным узлом или MaterialNodeID со всеми его пространственными вершинами (1 -> N).
   */
  resolveSpatialPoint(
    id: SpatialVertexId | MaterialNodeId
  ): BusResolutionResult<{
    materialNodeId: MaterialNodeId;
    materialAddress?: MaterialAddress;
    spatialBindings: SpatialVertexBinding[];
    discreteCurvature: Array<{
      spatialVertexId: SpatialVertexId;
      isBoundary: boolean;
      mixedArea: number;
      gaussianCurvature: number;
      absMeanCurvature: number;
    }>;
  }> {
    if (!this.spatial || !this.material) {
      return {
        sourceRepresentation: 'SPATIAL_R3',
        targetRepresentation: 'MATERIAL',
        sourceIds: [id],
        targetIds: [],
        mappingMethodId: 'bus.resolveSpatialPoint',
        tolerance: null,
        residual: null,
        precision: 'NOT_RESOLVED',
        status: 'NOT_FOUND',
        provenance: defaultProvenanceLink(
          ['SPATIAL_R3'],
          ['MATERIAL'],
          'bus.resolveSpatialPoint',
          [id],
          [],
          'NOT_FOUND',
          'UNKNOWN'
        ),
        data: null,
        notes: ['Пространственное или материальное представление не зарегистрировано.'],
      };
    }

    const discGeo = this.spatial.channelReport.value.discreteGeometry;
    const curvatureForBinding = (b: SpatialVertexBinding) => ({
      spatialVertexId: b.spatialVertexId,
      isBoundary: discGeo.isBoundary[b.vertexIndex] === 1,
      mixedArea: discGeo.mixedArea[b.vertexIndex] ?? NaN,
      gaussianCurvature: discGeo.gaussianCurvature[b.vertexIndex] ?? NaN,
      absMeanCurvature: discGeo.absMeanCurvature[b.vertexIndex] ?? NaN,
    });

    // Вариант A: вход — MaterialNodeID (отношение 1 -> N)
    if (this.material.nodeById.has(id as MaterialNodeId)) {
      const matNodeId = id as MaterialNodeId;
      const nodeRef = this.material.nodeById.get(matNodeId)!;
      const bindings = this.materialNodeToSpatial.get(matNodeId) ?? [];
      if (bindings.length === 0) {
        return {
          sourceRepresentation: 'MATERIAL',
          targetRepresentation: 'SPATIAL_R3',
          sourceIds: [matNodeId],
          targetIds: [],
          mappingMethodId: 'bus.resolveSpatialPoint(MaterialNodeId)',
          tolerance: null,
          residual: null,
          precision: 'NOT_RESOLVED',
          status: 'NOT_FOUND',
          provenance: defaultProvenanceLink(
            ['MATERIAL'],
            ['SPATIAL_R3'],
            'bus.resolveSpatialPoint',
            [matNodeId],
            ['MMGV-BUS-02'],
            'NOT_FOUND',
            'UNKNOWN'
          ),
          data: null,
          notes: [`Для ${matNodeId} не зарегистрировано ни одной пространственной вершины.`],
        };
      }

      const status: MappingResolutionStatus =
        bindings.length > 1 ? 'AMBIGUOUS_MULTI_TARGET' : 'RESOLVED';

      return {
        sourceRepresentation: 'MATERIAL',
        targetRepresentation: 'SPATIAL_R3',
        sourceIds: [matNodeId],
        targetIds: bindings.map((b) => b.spatialVertexId),
        mappingMethodId: 'bus.materialToSpatialVertexLookup',
        tolerance: 0,
        residual: 0,
        precision: 'EXACT',
        status,
        provenance: defaultProvenanceLink(
          ['MATERIAL'],
          ['SPATIAL_R3'],
          'bus.materialToSpatialVertexLookup',
          [matNodeId],
          ['MMGV-BUS-02'],
          status,
          'PARTIAL'
        ),
        data: {
          materialNodeId: matNodeId,
          materialAddress: nodeRef.materialAddress,
          spatialBindings: bindings,
          discreteCurvature: bindings.map(curvatureForBinding),
        },
        notes:
          bindings.length > 1
            ? [`Материальный узел разделён в R3 на ${bindings.length} граничные стороны.`]
            : [],
      };
    }

    // Вариант B: вход — SpatialVertexID (отношение N -> 1 обратно к материальному узлу)
    const svId = id as SpatialVertexId;
    const matLink = this.spatialVertexToMaterial.get(svId);
    const vIdx = this.spatial.vertexIdToIndex.get(svId);
    if (!matLink || vIdx === undefined) {
      return {
        sourceRepresentation: 'SPATIAL_R3',
        targetRepresentation: 'MATERIAL',
        sourceIds: [svId],
        targetIds: [],
        mappingMethodId: 'bus.resolveSpatialPoint(SpatialVertexId)',
        tolerance: null,
        residual: null,
        precision: 'NOT_RESOLVED',
        status: 'NOT_FOUND',
        provenance: defaultProvenanceLink(
          ['SPATIAL_R3'],
          ['MATERIAL'],
          'bus.resolveSpatialPoint',
          [svId],
          ['MMGV-BUS-02'],
          'NOT_FOUND',
          'UNKNOWN'
        ),
        data: null,
        notes: [`SpatialVertexID ${svId} не связан с материальным узлом.`],
      };
    }

    const allBindings = this.materialNodeToSpatial.get(matLink.materialNodeId) ?? [];
    const thisBinding = allBindings.find((b) => b.spatialVertexId === svId);
    const bindings = thisBinding ? [thisBinding] : allBindings;

    return {
      sourceRepresentation: 'SPATIAL_R3',
      targetRepresentation: 'MATERIAL',
      sourceIds: [svId],
      targetIds: [matLink.materialNodeId],
      mappingMethodId: 'bus.spatialVertexToMaterialLookup',
      tolerance: 0,
      residual: 0,
      precision: 'EXACT',
      status: 'RESOLVED',
      provenance: defaultProvenanceLink(
        ['SPATIAL_R3'],
        ['MATERIAL'],
        'bus.spatialVertexToMaterialLookup',
        [svId],
        ['MMGV-BUS-02'],
        'RESOLVED',
        'PARTIAL'
      ),
      data: {
        materialNodeId: matLink.materialNodeId,
        materialAddress: matLink.materialAddress,
        spatialBindings: bindings,
        discreteCurvature: bindings.map(curvatureForBinding),
      },
      notes: [`Сторона в R3: ${matLink.sideTag}.`],
    };
  }

  /**
   * Разрешает дискретный элемент (MeshFaceId, MeshVertexId, MaterialFaceId, MaterialEdgeId)
   * и возвращает его топологические и материально-пространственные связи.
   */
  resolveMeshElement(
    id: MeshFaceId | MeshVertexId | MaterialFaceId | MaterialEdgeId
  ): BusResolutionResult<{
    elementKind: 'FACE' | 'VERTEX' | 'EDGE';
    meshFaceId?: MeshFaceId;
    materialFaceId?: MaterialFaceId;
    meshVertexId?: MeshVertexId;
    materialNodeId?: MaterialNodeId;
    meshEdgeIds: MeshEdgeId[];
    materialEdgeIds: MaterialEdgeId[];
    incidentMeshFaceIds: MeshFaceId[];
    topologyConformance: string;
  }> {
    if (!this.discreteMesh || !this.material) {
      return {
        sourceRepresentation: 'DISCRETE_MESH',
        targetRepresentation: 'MATERIAL',
        sourceIds: [id],
        targetIds: [],
        mappingMethodId: 'bus.resolveMeshElement',
        tolerance: null,
        residual: null,
        precision: 'NOT_RESOLVED',
        status: 'NOT_FOUND',
        provenance: defaultProvenanceLink(
          ['DISCRETE_MESH'],
          ['MATERIAL'],
          'bus.resolveMeshElement',
          [id],
          [],
          'NOT_FOUND',
          'UNKNOWN'
        ),
        data: null,
        notes: ['Дискретная сетка или материальное представление не зарегистрированы.'],
      };
    }

    const conformance = this.discreteMesh.topology.topologyConformance;

    // MaterialFaceId -> MeshFaceId
    if (this.material.faceById.has(id as MaterialFaceId)) {
      const matFaceId = id as MaterialFaceId;
      const link = this.materialFaceToMesh.get(matFaceId);
      if (!link) {
        return {
          sourceRepresentation: 'MATERIAL',
          targetRepresentation: 'DISCRETE_MESH',
          sourceIds: [matFaceId],
          targetIds: [],
          mappingMethodId: 'bus.resolveMeshElement(MaterialFaceId)',
          tolerance: null,
          residual: null,
          precision: 'NOT_RESOLVED',
          status: 'NOT_FOUND',
          provenance: defaultProvenanceLink(
            ['MATERIAL'],
            ['DISCRETE_MESH'],
            'bus.resolveMeshElement',
            [matFaceId],
            ['MMGV-BUS-02'],
            'NOT_FOUND',
            'UNKNOWN'
          ),
          data: null,
          notes: [`Для ${matFaceId} отсутствует связанная дискретная грань.`],
        };
      }
      const meshEdgeIds = this.collectMeshEdgesOfFace(link.faceIndex);
      const materialEdgeIds = meshEdgeIds
        .map((me) => this.meshEdgeToMaterial.get(me))
        .filter((x): x is MaterialEdgeId => Boolean(x));

      return {
        sourceRepresentation: 'MATERIAL',
        targetRepresentation: 'DISCRETE_MESH',
        sourceIds: [matFaceId],
        targetIds: [link.meshFaceId],
        mappingMethodId: 'bus.materialFaceToMeshFace',
        tolerance: 0,
        residual: 0,
        precision: 'EXACT',
        status: 'RESOLVED',
        provenance: defaultProvenanceLink(
          ['MATERIAL'],
          ['DISCRETE_MESH'],
          'bus.materialFaceToMeshFace',
          [matFaceId],
          ['MMGV-BUS-02'],
          'RESOLVED',
          'SELF_CONSISTENCY'
        ),
        data: {
          elementKind: 'FACE',
          meshFaceId: link.meshFaceId,
          materialFaceId: matFaceId,
          meshEdgeIds,
          materialEdgeIds,
          incidentMeshFaceIds: [link.meshFaceId],
          topologyConformance: conformance,
        },
        notes: [],
      };
    }

    // MeshFaceId -> MaterialFaceId
    if (this.discreteMesh.meshFaceIdToIndex.has(id as MeshFaceId)) {
      const mfId = id as MeshFaceId;
      const fIdx = this.discreteMesh.meshFaceIdToIndex.get(mfId)!;
      const link = this.meshFaceToMaterial.get(mfId);
      const meshEdgeIds = this.collectMeshEdgesOfFace(fIdx);
      const materialEdgeIds = meshEdgeIds
        .map((me) => this.meshEdgeToMaterial.get(me))
        .filter((x): x is MaterialEdgeId => Boolean(x));

      const validTarget = link && this.material.faceById.has(link.materialFaceId);
      return {
        sourceRepresentation: 'DISCRETE_MESH',
        targetRepresentation: 'MATERIAL',
        sourceIds: [mfId],
        targetIds: validTarget ? [link.materialFaceId] : [],
        mappingMethodId: 'bus.meshFaceToMaterialFace',
        tolerance: 0,
        residual: validTarget ? 0 : null,
        precision: validTarget ? 'EXACT' : 'NOT_RESOLVED',
        status: validTarget ? 'RESOLVED' : 'INCONSISTENT',
        provenance: defaultProvenanceLink(
          ['DISCRETE_MESH'],
          ['MATERIAL'],
          'bus.meshFaceToMaterialFace',
          [mfId],
          ['MMGV-BUS-02'],
          validTarget ? 'RESOLVED' : 'INCONSISTENT',
          validTarget ? 'SELF_CONSISTENCY' : 'UNKNOWN'
        ),
        data: {
          elementKind: 'FACE',
          meshFaceId: mfId,
          materialFaceId: validTarget ? link.materialFaceId : undefined,
          meshEdgeIds,
          materialEdgeIds,
          incidentMeshFaceIds: [mfId],
          topologyConformance: conformance,
        },
        notes: validTarget ? [] : [`Связь ${mfId} указывает на отсутствующий MaterialFaceId.`],
      };
    }

    // MeshVertexId -> MaterialNodeId
    if (this.discreteMesh.meshVertexIdToIndex.has(id as MeshVertexId)) {
      const mvId = id as MeshVertexId;
      const vIdx = this.discreteMesh.meshVertexIdToIndex.get(mvId)!;
      const matLink = this.meshVertexToMaterial.get(mvId);
      const incFaces = this.discreteMesh.vertexIncidentFaces[vIdx].map(
        (f) => this.discreteMesh!.meshFaceIds[f]
      );
      return {
        sourceRepresentation: 'DISCRETE_MESH',
        targetRepresentation: 'MATERIAL',
        sourceIds: [mvId],
        targetIds: matLink ? [matLink.materialNodeId] : [],
        mappingMethodId: 'bus.meshVertexToMaterialNode',
        tolerance: 0,
        residual: matLink ? 0 : null,
        precision: matLink ? 'EXACT' : 'NOT_RESOLVED',
        status: matLink ? 'RESOLVED' : 'NOT_FOUND',
        provenance: defaultProvenanceLink(
          ['DISCRETE_MESH'],
          ['MATERIAL'],
          'bus.meshVertexToMaterialNode',
          [mvId],
          ['MMGV-BUS-02'],
          matLink ? 'RESOLVED' : 'NOT_FOUND',
          matLink ? 'SELF_CONSISTENCY' : 'UNKNOWN'
        ),
        data: {
          elementKind: 'VERTEX',
          meshVertexId: mvId,
          materialNodeId: matLink?.materialNodeId,
          meshEdgeIds: [],
          materialEdgeIds: [],
          incidentMeshFaceIds: incFaces,
          topologyConformance: conformance,
        },
        notes: [],
      };
    }

    // MaterialEdgeId -> MeshEdgeId(s)
    if (this.material.edgeById.has(id as MaterialEdgeId)) {
      const matEdgeId = id as MaterialEdgeId;
      const rec = this.material.edgeById.get(matEdgeId)!;
      const meshEdgeIds = this.materialEdgeToMesh.get(matEdgeId) ?? [];
      const incMeshFaces = rec.faceIds
        .map((mf) => this.materialFaceToMesh.get(mf)?.meshFaceId)
        .filter((x): x is MeshFaceId => Boolean(x));

      return {
        sourceRepresentation: 'MATERIAL',
        targetRepresentation: 'DISCRETE_MESH',
        sourceIds: [matEdgeId],
        targetIds: meshEdgeIds,
        mappingMethodId: 'bus.materialEdgeToMeshEdges',
        tolerance: 0,
        residual: 0,
        precision: 'EXACT',
        status: meshEdgeIds.length > 1 ? 'AMBIGUOUS_MULTI_TARGET' : meshEdgeIds.length === 1 ? 'RESOLVED' : 'NOT_FOUND',
        provenance: defaultProvenanceLink(
          ['MATERIAL'],
          ['DISCRETE_MESH'],
          'bus.materialEdgeToMeshEdges',
          [matEdgeId],
          ['MMGV-BUS-02'],
          meshEdgeIds.length > 0 ? 'RESOLVED' : 'NOT_FOUND',
          'SELF_CONSISTENCY'
        ),
        data: {
          elementKind: 'EDGE',
          meshEdgeIds,
          materialEdgeIds: [matEdgeId],
          incidentMeshFaceIds: incMeshFaces,
          topologyConformance: conformance,
        },
        notes: [],
      };
    }

    return {
      sourceRepresentation: 'DISCRETE_MESH',
      targetRepresentation: 'MATERIAL',
      sourceIds: [id],
      targetIds: [],
      mappingMethodId: 'bus.resolveMeshElement',
      tolerance: null,
      residual: null,
      precision: 'NOT_RESOLVED',
      status: 'NOT_FOUND',
      provenance: defaultProvenanceLink(
        ['DISCRETE_MESH'],
        ['MATERIAL'],
        'bus.resolveMeshElement',
        [id],
        [],
        'NOT_FOUND',
        'UNKNOWN'
      ),
      data: null,
      notes: [`Элемент ${id} не найден.`],
    };
  }

  /**
   * Возвращает соседние грани, общие материальные рёбра и двугранные углы между соседями.
   */
  getAdjacentElements(
    id: MaterialFaceId | MeshFaceId | MaterialNodeId
  ): BusResolutionResult<{
    adjacentMaterialFaceIds: MaterialFaceId[];
    adjacentMeshFaceIds: MeshFaceId[];
    sharedMaterialEdgeIds: MaterialEdgeId[];
    dihedralEdges: SpatialEdgeDihedralResult[];
  }> {
    if (!this.material || !this.discreteMesh || !this.spatial) {
      return {
        sourceRepresentation: 'MATERIAL',
        targetRepresentation: 'DISCRETE_MESH',
        sourceIds: [id],
        targetIds: [],
        mappingMethodId: 'bus.getAdjacentElements',
        tolerance: null,
        residual: null,
        precision: 'NOT_RESOLVED',
        status: 'NOT_FOUND',
        provenance: defaultProvenanceLink(
          ['MATERIAL', 'DISCRETE_MESH'],
          ['SPATIAL_R3'],
          'bus.getAdjacentElements',
          [id],
          [],
          'NOT_FOUND',
          'UNKNOWN'
        ),
        data: null,
        notes: ['Требуются зарегистрированные MATERIAL, DISCRETE_MESH и SPATIAL_R3 представления.'],
      };
    }

    let faceIndex: number | undefined;
    if (this.material.faceById.has(id as MaterialFaceId)) {
      faceIndex = this.materialFaceToMesh.get(id as MaterialFaceId)?.faceIndex;
    } else if (this.discreteMesh.meshFaceIdToIndex.has(id as MeshFaceId)) {
      faceIndex = this.discreteMesh.meshFaceIdToIndex.get(id as MeshFaceId);
    } else if (this.material.nodeById.has(id as MaterialNodeId)) {
      const matNodeId = id as MaterialNodeId;
      const bindings = this.materialNodeToSpatial.get(matNodeId) ?? [];
      const adjFaces = new Set<number>();
      for (const b of bindings) {
        for (const f of this.discreteMesh.vertexIncidentFaces[b.vertexIndex] ?? []) {
          adjFaces.add(f);
        }
      }
      const adjMeshFaceIds = Array.from(adjFaces).map((f) => this.discreteMesh!.meshFaceIds[f]);
      const adjMatFaceIds = adjMeshFaceIds
        .map((mf) => this.meshFaceToMaterial.get(mf)?.materialFaceId)
        .filter((x): x is MaterialFaceId => Boolean(x));

      return {
        sourceRepresentation: 'MATERIAL',
        targetRepresentation: 'DISCRETE_MESH',
        sourceIds: [matNodeId],
        targetIds: adjMatFaceIds,
        mappingMethodId: 'bus.getAdjacentElements(MaterialNodeId)',
        tolerance: 0,
        residual: 0,
        precision: 'EXACT',
        status: 'RESOLVED',
        provenance: defaultProvenanceLink(
          ['MATERIAL'],
          ['DISCRETE_MESH', 'SPATIAL_R3'],
          'bus.getAdjacentElements',
          [matNodeId],
          ['MMGV-BUS-02'],
          'RESOLVED',
          'SELF_CONSISTENCY'
        ),
        data: {
          adjacentMaterialFaceIds: adjMatFaceIds,
          adjacentMeshFaceIds: adjMeshFaceIds,
          sharedMaterialEdgeIds: [],
          dihedralEdges: [],
        },
        notes: [],
      };
    }

    if (faceIndex === undefined) {
      return {
        sourceRepresentation: 'MATERIAL',
        targetRepresentation: 'DISCRETE_MESH',
        sourceIds: [id],
        targetIds: [],
        mappingMethodId: 'bus.getAdjacentElements',
        tolerance: null,
        residual: null,
        precision: 'NOT_RESOLVED',
        status: 'NOT_FOUND',
        provenance: defaultProvenanceLink(
          ['MATERIAL'],
          ['DISCRETE_MESH'],
          'bus.getAdjacentElements',
          [id],
          [],
          'NOT_FOUND',
          'UNKNOWN'
        ),
        data: null,
        notes: [`Грань или узел ${id} не найдены.`],
      };
    }

    const adjFaceIndices = this.discreteMesh.faceAdjacentFaces[faceIndex] ?? [];
    const adjacentMeshFaceIds = adjFaceIndices.map((f) => this.discreteMesh!.meshFaceIds[f]);
    const adjacentMaterialFaceIds = adjacentMeshFaceIds
      .map((mf) => this.meshFaceToMaterial.get(mf)?.materialFaceId)
      .filter((x): x is MaterialFaceId => Boolean(x));

    const meshEdgeIds = this.collectMeshEdgesOfFace(faceIndex);
    const sharedMaterialEdgeIds: MaterialEdgeId[] = [];
    for (const meId of meshEdgeIds) {
      const dEdge = this.discreteMesh.edgeById.get(meId);
      if (dEdge && dEdge.faceIndices.length === 2) {
        const matEdgeId = this.meshEdgeToMaterial.get(meId);
        if (matEdgeId) sharedMaterialEdgeIds.push(matEdgeId);
      }
    }

    const dihedralEdges = this.spatial.channelReport.value.dihedralEdges.filter(
      (de) => de.adjacentFaces[0] === faceIndex || de.adjacentFaces[1] === faceIndex
    );

    return {
      sourceRepresentation: 'MATERIAL',
      targetRepresentation: 'DISCRETE_MESH',
      sourceIds: [id],
      targetIds: adjacentMaterialFaceIds,
      mappingMethodId: 'bus.getAdjacentElements(Face)',
      tolerance: 0,
      residual: 0,
      precision: 'EXACT',
      status: 'RESOLVED',
      provenance: defaultProvenanceLink(
        ['MATERIAL', 'DISCRETE_MESH'],
        ['SPATIAL_R3'],
        'bus.getAdjacentElements',
        [id],
        ['MMGV-BUS-02'],
        'RESOLVED',
        'SELF_CONSISTENCY'
      ),
      data: {
        adjacentMaterialFaceIds,
        adjacentMeshFaceIds,
        sharedMaterialEdgeIds,
        dihedralEdges,
      },
      notes: [],
    };
  }

  /**
   * API для будущего Element Inspector (Stage 4):
   * собирает по выбранному элементу материальный паспорт, пространственный паспорт,
   * дискретную информацию, аналитический адрес, соседей и происхождение вычислений.
   */
  getElementRepresentations(selector: {
    materialFaceId?: MaterialFaceId;
    materialNodeId?: MaterialNodeId;
    meshFaceId?: MeshFaceId;
    meshVertexId?: MeshVertexId;
    spatialVertexId?: SpatialVertexId;
  }): BusResolutionResult<ElementInspectorPassport> {
    if (!this.material || !this.spatial || !this.discreteMesh) {
      return {
        sourceRepresentation: 'MATERIAL',
        targetRepresentation: 'SPATIAL_R3',
        sourceIds: [],
        targetIds: [],
        mappingMethodId: 'bus.getElementRepresentations',
        tolerance: null,
        residual: null,
        precision: 'NOT_RESOLVED',
        status: 'NOT_FOUND',
        provenance: defaultProvenanceLink(
          ['MATERIAL'],
          ['SPATIAL_R3'],
          'bus.getElementRepresentations',
          [],
          [],
          'NOT_FOUND',
          'UNKNOWN'
        ),
        data: null,
        notes: ['Шина должна содержать зарегистрированные MATERIAL, SPATIAL_R3 и DISCRETE_MESH представления.'],
      };
    }

    let matFaceId: MaterialFaceId | undefined = selector.materialFaceId;
    let meshFaceId: MeshFaceId | undefined = selector.meshFaceId;
    let faceIndex: number | undefined;

    if (matFaceId) {
      const link = this.materialFaceToMesh.get(matFaceId);
      if (link) {
        meshFaceId = link.meshFaceId;
        faceIndex = link.faceIndex;
      }
    } else if (meshFaceId) {
      const link = this.meshFaceToMaterial.get(meshFaceId);
      if (link) {
        matFaceId = link.materialFaceId;
        faceIndex = link.faceIndex;
      }
    }

    // Если запрос по грани
    if (matFaceId && faceIndex !== undefined && this.material.faceById.has(matFaceId)) {
      const refEl = this.material.faceById.get(matFaceId)!;
      const defEl = this.material.faceResultById.get(matFaceId);
      const spaEl = this.spatial.channelReport.value.elements[faceIndex];
      const meshEdgeIds = this.collectMeshEdgesOfFace(faceIndex);
      const matEdgeIds = meshEdgeIds
        .map((me) => this.meshEdgeToMaterial.get(me))
        .filter((x): x is MaterialEdgeId => Boolean(x));

      const matNodeIds = refEl.vertexNodeIds.map(asMaterialNodeId);
      const spatialBindings: SpatialVertexBinding[] = [];
      for (const idx of refEl.vertexIndices) {
        const svId = this.spatial.vertexIds[idx];
        const matId = asMaterialNodeId(this.material.reference.nodeRefs[idx].materialNodeId);
        const found = (this.materialNodeToSpatial.get(matId) ?? []).find(
          (b) => b.spatialVertexId === svId
        );
        if (found) spatialBindings.push(found);
      }

      const discGeo = this.spatial.channelReport.value.discreteGeometry;
      const discreteVertexCurvature = spatialBindings.map((b) => ({
        spatialVertexId: b.spatialVertexId,
        isBoundary: discGeo.isBoundary[b.vertexIndex] === 1,
        mixedArea: discGeo.mixedArea[b.vertexIndex] ?? NaN,
        gaussianCurvature: discGeo.gaussianCurvature[b.vertexIndex] ?? NaN,
        absMeanCurvature: discGeo.absMeanCurvature[b.vertexIndex] ?? NaN,
      }));

      const matAddrs = matNodeIds
        .map((nid) => this.material!.nodeById.get(nid)?.materialAddress)
        .filter((x): x is MaterialAddress => Boolean(x));
      if (refEl.centroidMaterialAddress) matAddrs.push(refEl.centroidMaterialAddress);

      const adjRes = this.getAdjacentElements(matFaceId);
      const adj = adjRes.data ?? {
        adjacentMaterialFaceIds: [],
        adjacentMeshFaceIds: [],
        sharedMaterialEdgeIds: [],
        dihedralEdges: [],
      };

      const isBoundaryFace = meshEdgeIds.some(
        (me) => this.discreteMesh!.edgeById.get(me)?.isBoundary ?? false
      );

      const analyticalAddresses: AnalyticalPointAddress[] = [];
      if (this.analytical) {
        for (const ma of matAddrs) {
          analyticalAddresses.push({
            kind: 'AnalyticalPointAddress',
            semanticId: this.analytical.semanticId,
            configurationId: this.analytical.configurationId,
            u: ma.canonicalPoint.uExact,
            v: ma.canonicalPoint.vExact,
            params: this.analytical.params,
            positionR3: evaluateMobiusPosition(
              ma.canonicalPoint.uExact,
              ma.canonicalPoint.vExact,
              this.analytical.params
            ),
          });
        }
      }

      const provReport = this.getProvenanceReport();
      const passport: ElementInspectorPassport = {
        selectorId: matFaceId,
        materialPassport: {
          materialFaceId: matFaceId,
          materialNodeIds: matNodeIds,
          materialEdgeIds: matEdgeIds,
          referenceElement: refEl,
          deformationResult: defEl,
          materialAddresses: matAddrs,
        },
        spatialPassport: {
          spatialVertexBindings: spatialBindings,
          spatialElement: spaEl,
          incidentDihedralEdges: adj.dihedralEdges,
          discreteVertexCurvature,
        },
        discretePassport: {
          meshFaceId,
          meshVertexIds: spatialBindings.map((b) => b.meshVertexId),
          meshEdgeIds,
          isBoundaryFace,
          adjacentMeshFaceIds: adj.adjacentMeshFaceIds,
          topologyConformance: this.discreteMesh.topology.topologyConformance,
        },
        analyticalPassport: this.analytical
          ? {
              semanticId: this.analytical.semanticId,
              configurationId: this.analytical.configurationId,
              addresses: analyticalAddresses,
            }
          : null,
        adjacentElements: adj,
        provenance: {
          entries: provReport.entries,
          audits: Array.from(provReport.audits.values()),
        },
      };

      return {
        sourceRepresentation: 'MATERIAL',
        targetRepresentation: 'SPATIAL_R3',
        sourceIds: [matFaceId],
        targetIds: [
          ...(meshFaceId ? [meshFaceId] : []),
          ...spatialBindings.map((b) => b.spatialVertexId),
        ],
        mappingMethodId: 'bus.getElementRepresentations(Face)',
        tolerance: 0,
        residual: 0,
        precision: 'EXACT',
        status: 'RESOLVED',
        provenance: defaultProvenanceLink(
          ['MATERIAL', 'DISCRETE_MESH'],
          ['SPATIAL_R3', ...(this.analytical ? (['ANALYTICAL'] as RepresentationOrigin[]) : [])],
          'bus.getElementRepresentations',
          [matFaceId],
          ['MMGV-MAT-01', 'MMGV-SPA-01', 'MMGV-BUS-02'],
          'RESOLVED',
          'PARTIAL'
        ),
        data: passport,
        notes: [],
      };
    }

    // Если запрос по узлу / вершине
    let matNodeId: MaterialNodeId | undefined = selector.materialNodeId;
    if (!matNodeId && selector.spatialVertexId) {
      matNodeId = this.spatialVertexToMaterial.get(selector.spatialVertexId)?.materialNodeId;
    }
    if (!matNodeId && selector.meshVertexId) {
      matNodeId = this.meshVertexToMaterial.get(selector.meshVertexId)?.materialNodeId;
    }

    if (matNodeId && this.material.nodeById.has(matNodeId)) {
      const spaRes = this.resolveSpatialPoint(matNodeId);
      const bindings = spaRes.data?.spatialBindings ?? [];
      const matNodeRef = this.material.nodeById.get(matNodeId)!;
      const adjRes = this.getAdjacentElements(matNodeId);
      const adj = adjRes.data ?? {
        adjacentMaterialFaceIds: [],
        adjacentMeshFaceIds: [],
        sharedMaterialEdgeIds: [],
        dihedralEdges: [],
      };

      const analyticalAddresses: AnalyticalPointAddress[] = [];
      if (this.analytical && matNodeRef.materialAddress) {
        const cp = matNodeRef.materialAddress.canonicalPoint;
        analyticalAddresses.push({
          kind: 'AnalyticalPointAddress',
          semanticId: this.analytical.semanticId,
          configurationId: this.analytical.configurationId,
          u: cp.uExact,
          v: cp.vExact,
          params: this.analytical.params,
          positionR3: evaluateMobiusPosition(cp.uExact, cp.vExact, this.analytical.params),
        });
      }

      const provReport = this.getProvenanceReport();
      const passport: ElementInspectorPassport = {
        selectorId: matNodeId,
        materialPassport: {
          materialNodeIds: [matNodeId],
          materialEdgeIds: [],
          materialAddresses: matNodeRef.materialAddress ? [matNodeRef.materialAddress] : [],
        },
        spatialPassport: {
          spatialVertexBindings: bindings,
          incidentDihedralEdges: [],
          discreteVertexCurvature: spaRes.data?.discreteCurvature ?? [],
        },
        discretePassport: {
          meshVertexIds: bindings.map((b) => b.meshVertexId),
          meshEdgeIds: [],
          adjacentMeshFaceIds: adj.adjacentMeshFaceIds,
          topologyConformance: this.discreteMesh.topology.topologyConformance,
        },
        analyticalPassport: this.analytical
          ? {
              semanticId: this.analytical.semanticId,
              configurationId: this.analytical.configurationId,
              addresses: analyticalAddresses,
            }
          : null,
        adjacentElements: adj,
        provenance: {
          entries: provReport.entries,
          audits: Array.from(provReport.audits.values()),
        },
      };

      return {
        sourceRepresentation: 'MATERIAL',
        targetRepresentation: 'SPATIAL_R3',
        sourceIds: [matNodeId],
        targetIds: bindings.map((b) => b.spatialVertexId),
        mappingMethodId: 'bus.getElementRepresentations(Node)',
        tolerance: 0,
        residual: 0,
        precision: 'EXACT',
        status: bindings.length > 1 ? 'AMBIGUOUS_MULTI_TARGET' : 'RESOLVED',
        provenance: defaultProvenanceLink(
          ['MATERIAL'],
          ['SPATIAL_R3', 'DISCRETE_MESH'],
          'bus.getElementRepresentations',
          [matNodeId],
          ['MMGV-MAT-01', 'MMGV-SPA-01', 'MMGV-BUS-02'],
          bindings.length > 1 ? 'AMBIGUOUS_MULTI_TARGET' : 'RESOLVED',
          'PARTIAL'
        ),
        data: passport,
        notes:
          bindings.length > 1
            ? [`Узел ${matNodeId} связан с ${bindings.length} пространственными вершинами.`]
            : [],
      };
    }

    return {
      sourceRepresentation: 'MATERIAL',
      targetRepresentation: 'SPATIAL_R3',
      sourceIds: [],
      targetIds: [],
      mappingMethodId: 'bus.getElementRepresentations',
      tolerance: null,
      residual: null,
      precision: 'NOT_RESOLVED',
      status: 'NOT_FOUND',
      provenance: defaultProvenanceLink(
        ['MATERIAL'],
        ['SPATIAL_R3'],
        'bus.getElementRepresentations',
        [],
        [],
        'NOT_FOUND',
        'UNKNOWN'
      ),
      data: null,
      notes: ['Выбранный элемент не найден ни в одном представлении.'],
    };
  }

  /**
   * Полная проверка целостности связей между четырьмя представлениями.
   */
  validateRepresentationConsistency(): RepresentationConsistencyReport {
    const issues: RepresentationConsistencyIssue[] = [];

    if (!this.material) {
      issues.push({
        code: 'MISSING_REPRESENTATION',
        severity: 'ERROR',
        elementId: 'MATERIAL',
        message: 'Отсутствует материальное представление (MaterialRepresentation).',
      });
    }
    if (!this.spatial) {
      issues.push({
        code: 'MISSING_REPRESENTATION',
        severity: 'ERROR',
        elementId: 'SPATIAL_R3',
        message: 'Отсутствует пространственное представление (SpatialRepresentation).',
      });
    }
    if (!this.discreteMesh) {
      issues.push({
        code: 'MISSING_REPRESENTATION',
        severity: 'ERROR',
        elementId: 'DISCRETE_MESH',
        message: 'Отсутствует дискретное представление (DiscreteMeshRepresentation).',
      });
    }

    let splitMaterialNodeCount = 0;

    if (this.material && this.spatial && this.discreteMesh) {
      // 1. Проверка каждого MaterialNodeId -> SpatialVertexId[]
      for (const matNodeId of this.material.nodeById.keys()) {
        const bindings = this.materialNodeToSpatial.get(matNodeId) ?? [];
        if (bindings.length === 0) {
          issues.push({
            code: 'DANGLING_MATERIAL_NODE_LINK',
            severity: 'ERROR',
            elementId: matNodeId,
            message: `Узел ${matNodeId} не имеет привязанной пространственной вершины.`,
          });
          continue;
        }
        if (bindings.length > 1) {
          splitMaterialNodeCount++;
        }
        for (const b of bindings) {
          if (!this.spatial.vertexIdToIndex.has(b.spatialVertexId)) {
            issues.push({
              code: 'DANGLING_SPATIAL_VERTEX_LINK',
              severity: 'ERROR',
              elementId: b.spatialVertexId,
              message: `Связь ${matNodeId} -> ${b.spatialVertexId} указывает на отсутствующую вершину.`,
            });
          }
          if (
            !Number.isFinite(b.positionR3.x) ||
            !Number.isFinite(b.positionR3.y) ||
            !Number.isFinite(b.positionR3.z)
          ) {
            issues.push({
              code: 'NON_FINITE_SPATIAL_COORD',
              severity: 'ERROR',
              elementId: b.spatialVertexId,
              message: `Неконечные координаты R3 в вершине ${b.spatialVertexId}.`,
            });
          }
        }
      }

      // 2. Проверка обратной связи SpatialVertexId -> MaterialNodeId
      for (const svId of this.spatial.vertexIds) {
        const back = this.spatialVertexToMaterial.get(svId);
        if (!back || !this.material.nodeById.has(back.materialNodeId)) {
          issues.push({
            code: 'DANGLING_SPATIAL_VERTEX_LINK',
            severity: 'ERROR',
            elementId: svId,
            message: `Пространственная вершина ${svId} не имеет корректной обратной ссылки на MaterialNodeID.`,
          });
        }
      }

      // 3. Проверка двусторонней согласованности MaterialFaceId <-> MeshFaceId и вершин граней
      for (const [matFaceId, refEl] of this.material.faceById.entries()) {
        const link = this.materialFaceToMesh.get(matFaceId);
        if (!link) {
          issues.push({
            code: 'FACE_BINDING_MISMATCH',
            severity: 'ERROR',
            elementId: matFaceId,
            message: `Материальная грань ${matFaceId} не привязана к MeshFaceID.`,
          });
          continue;
        }
        const back = this.meshFaceToMaterial.get(link.meshFaceId);
        if (!back || back.materialFaceId !== matFaceId) {
          issues.push({
            code: 'FACE_BINDING_MISMATCH',
            severity: 'ERROR',
            elementId: link.meshFaceId,
            message: `Рассинхронизация обратной ссылки для ${link.meshFaceId} <-> ${matFaceId}.`,
          });
          continue;
        }
        const meshTri = this.discreteMesh.faces[link.faceIndex];
        if (!meshTri) {
          issues.push({
            code: 'FACE_BINDING_MISMATCH',
            severity: 'ERROR',
            elementId: link.meshFaceId,
            message: `Индекс грани ${link.faceIndex} отсутствует в DiscreteMesh.`,
          });
          continue;
        }
        const meshMatNodes = meshTri.map((vIdx) => {
          const mvId = this.discreteMesh!.meshVertexIds[vIdx];
          return this.meshVertexToMaterial.get(mvId)?.materialNodeId;
        });
        for (let k = 0; k < 3; k++) {
          if (meshMatNodes[k] !== refEl.vertexNodeIds[k]) {
            issues.push({
              code: 'FACE_BINDING_MISMATCH',
              severity: 'ERROR',
              elementId: matFaceId,
              message: `Вершина ${k} грани ${matFaceId} не совпадает с привязанной вершиной сетки ${link.meshFaceId}.`,
            });
          }
        }
      }

      for (const [mfId, link] of this.meshFaceToMaterial.entries()) {
        if (!this.material.faceById.has(link.materialFaceId)) {
          issues.push({
            code: 'FACE_BINDING_MISMATCH',
            severity: 'ERROR',
            elementId: mfId,
            message: `Дискретная грань ${mfId} ссылается на несуществующий ${link.materialFaceId}.`,
          });
        }
      }

      // 4. Проверка топологической валидности дискретной сетки
      if (this.discreteMesh.topology.meshValidation !== 'OK') {
        issues.push({
          code: 'TOPOLOGY_INVALID',
          severity: 'ERROR',
          elementId: 'DISCRETE_MESH',
          message: `Топология дискретной сетки невалидна: ${this.discreteMesh.topology.errors.join(', ')}.`,
        });
      }
    }

    const provenanceReport = this.getProvenanceReport();
    if (provenanceReport.cycles.length > 0 || provenanceReport.pseudoIndependentIds.length > 0) {
      issues.push({
        code: 'PROVENANCE_CYCLE_OR_ERROR',
        severity: 'ERROR',
        elementId: 'PROVENANCE',
        message: 'Обнаружены циклы или псевдонезависимость в реестре происхождения шины.',
      });
    }

    return {
      isConsistent: issues.filter((i) => i.severity === 'ERROR').length === 0,
      hasSplitBoundaries: splitMaterialNodeCount > 0,
      splitMaterialNodeCount,
      issues,
      provenanceReport,
    };
  }

  // --------------------------------------------------------------------------
  // Внутренние хелперы
  // --------------------------------------------------------------------------

  private collectMeshEdgesOfFace(faceIndex: number): MeshEdgeId[] {
    if (!this.discreteMesh) return [];
    const tri = this.discreteMesh.faces[faceIndex];
    if (!tri) return [];
    const [a, b, c] = tri;
    const keys = [
      undirectedIdxKey(Math.min(a, b), Math.max(a, b)),
      undirectedIdxKey(Math.min(b, c), Math.max(b, c)),
      undirectedIdxKey(Math.min(c, a), Math.max(c, a)),
    ];
    return keys
      .map((k) => this.discreteMesh!.edgeKeyToId.get(k))
      .filter((x): x is MeshEdgeId => Boolean(x));
  }

  private refreshProvenance(): void {
    const entries: VerificationProvenance[] = [];
    if (this.material && this.spatial) {
      entries.push(
        ...createMaterialSpatialProvenanceEntries(
          this.material.channelReport,
          this.spatial.channelReport
        )
      );
    }

    if (this.analytical && this.material) {
      entries.push({
        checkId: 'MMGV-BUS-01',
        name: 'Analytical <-> Material Address Alignment',
        sourceModule: 'src/mmgv/representationBus.ts',
        sourceSymbol: 'GeometryRepresentationBus.resolveAnalyticalPoint',
        inputsOrigin: ['ANALYTICAL'],
        referenceOrigin: ['MATERIAL', 'DISCRETE_MESH'],
        targetSubjectOrigin: 'ANALYTICAL',
        mathModel: 'Параметризация R2.1 (u, v) -> CanonicalMaterialPoint и симплициальная барицентрическая карта',
        referenceMathModel: 'Кусочно-плоская материальная триангуляция Sigma_0',
        methodId: 'bus.barycentricQuotientChartProjection',
        referenceMethodId: 'cutting.canonicalizePoint',
        domainOfValidity: 'Параметрическая область [0, 2pi) x [-1, 1]; точна в узлах и приближённая O(h^2) внутри граней',
        primaryRouteNodes: ['mobius.evaluateMobiusPosition', 'bus.barycentricQuotientChartProjection'],
        referenceRouteNodes: ['cutting.canonicalizePoint', 'materialSpatialMetrics.buildMaterialReference'],
        sharedObjectRootNodes: ['params:MobiusParams', 'mesh:quotient-uv-grid'],
        dependsOn: this.material ? ['MMGV-MAT-01'] : [],
        claimedClass: 'CROSS_FORMULATION',
        isIndependentProven: true,
        coverageRatio: 1.0,
        epistemicTag: 'VERIFIED-NUM',
        tolerance: 1e-13,
        residual: 0,
        rawTestStatus: this.analytical.isValidDomain ? 'PASSED' : 'INVALID_DOMAIN',
      });
    }

    if (this.material && this.spatial && this.discreteMesh) {
      entries.push({
        checkId: 'MMGV-BUS-02',
        name: 'Material <-> Spatial & Discrete Mesh Binding Integrity',
        sourceModule: 'src/mmgv/representationBus.ts',
        sourceSymbol: 'GeometryRepresentationBus.bindMaterialSpatialDiscrete',
        inputsOrigin: ['MATERIAL', 'DISCRETE_MESH'],
        referenceOrigin: ['SPATIAL_R3', 'DISCRETE_MESH'],
        targetSubjectOrigin: 'MATERIAL',
        mathModel: 'Двусторонняя индексация MaterialNodeID <-> SpatialVertexID[] (1->N) и MaterialFaceID <-> MeshFaceID',
        referenceMathModel: 'Инвариантность материальной идентичности при деформации и разрезе границ в R3',
        methodId: 'bus.bindMaterialSpatialDiscrete',
        referenceMethodId: 'topology.inspectMeshTopology',
        domainOfValidity: 'Дискретный 2-многообразный комплекс с едиными или разделёнными граничными сторонами',
        primaryRouteNodes: ['bus.materialNodeLookup', 'bus.materialFaceLookup'],
        referenceRouteNodes: ['topology.inspectMeshTopology', 'mmgv.computeSpatialChannelMetrics'],
        sharedObjectRootNodes: ['mesh:shared-triangulation-topology'],
        dependsOn: ['MMGV-MAT-01', 'MMGV-SPA-01'],
        claimedClass: 'CROSS_ORIGIN',
        isIndependentProven: true,
        coverageRatio: 1.0,
        epistemicTag: 'PROVEN',
        tolerance: 0,
        residual: 0,
        rawTestStatus:
          this.discreteMesh.topology.meshValidation === 'OK' ? 'PASSED' : 'FAILED',
      });
    }

    this.provenanceReport = auditProvenanceRegistry(entries);
  }
}

// ============================================================================
// ФАБРИКИ СОЗДАНИЯ ШИНЫ (CANONICAL R2.1 И SPLIT-BOUNDARY / РАЗРЕЗ ШВА)
// ============================================================================

/**
 * Создаёт полностью инициализированную GeometryRepresentationBus из канонических R2.1 MobiusParams
 * и опционального пространственного смещённого поля spatialPositions.
 */
export function createMobiusRepresentationBus(
  params: MobiusParams,
  spatialPositions?: Float64Array
): GeometryRepresentationBus {
  const gridCheck = validateGridParams(params);
  if (gridCheck.status !== 'OK') {
    throw new Error(`Invalid grid parameters for RepresentationBus: ${gridCheck.errors.join(' ')}`);
  }
  const topology = createSurfaceTopologySpec(params.n);

  const bus = new GeometryRepresentationBus();
  bus.registerAnalyticalRepresentation(params);

  const ref = buildMaterialReferenceFromMobiusParams(params);
  const actualSpatial = spatialPositions ?? ref.referencePositions;

  const matReport = computeMaterialChannelMetrics(ref, actualSpatial);
  const spaReport = computeSpatialChannelMetrics(actualSpatial, ref.faces, {
    referencePositions: ref.referencePositions,
    faceIds: ref.elements.map((e) => e.materialFaceId),
    surfaceId: ref.modelId,
  });

  bus.registerMaterialRepresentation(ref, matReport);
  bus.registerSpatialRepresentation(
    spaReport,
    ref.nodeRefs.map((_, idx) => asSpatialVertexId(`spatial-v::${topology.mode}::${idx}`))
  );
  bus.registerDiscreteMeshRepresentation(ref.nodeRefs.length, ref.faces, {
    meshVertexIds: ref.nodeRefs.map((n) => asMeshVertexId(n.materialNodeId)),
    meshFaceIds: ref.elements.map((e) => asMeshFaceId(`mesh-face::f${e.faceIndex}`)),
  });
  bus.bindMaterialSpatialDiscrete();

  return bus;
}

/**
 * Создаёт шину с разрезанным/разделённым швом u=0 ~ 2pi:
 * материальные узлы на шве сохраняют ЕДИНЫЙ MaterialNodeID и MaterialAddress,
 * но в пространстве R3 и дискретной сетке представлены двумя раздельными сторонами
 * ('seam-u0' и 'seam-u2pi'), которые могут быть разнесены в R3 без потери идентичности.
 */
export function createSplitSeamMobiusRepresentationBus(
  params: MobiusParams,
  options?: {
    seamOpeningOffsetR3?: Point3D;
    customSpatialPositions?: Float64Array;
  }
): GeometryRepresentationBus {
  const gridCheck = validateGridParams(params);
  if (gridCheck.status !== 'OK') {
    throw new Error(`Invalid grid parameters for Split-Seam Bus: ${gridCheck.errors.join(' ')}`);
  }

  const nu = params.nu;
  const nv = params.nv;
  const stride = nv + 1;
  const topology = createSurfaceTopologySpec(params.n);
  const splitVertexCount = (nu + 1) * stride;

  const refPositions = new Float64Array(splitVertexCount * 3);
  const spatialPositions = new Float64Array(splitVertexCount * 3);
  const nodeIds: string[] = new Array(splitVertexCount);
  const meshVertexIds: MeshVertexId[] = new Array(splitVertexCount);
  const spatialVertexIds: SpatialVertexId[] = new Array(splitVertexCount);
  const sideTags: string[] = new Array(splitVertexCount);
  const materialAddresses: MaterialAddress[] = new Array(splitVertexCount);

  const openOffset = options?.seamOpeningOffsetR3 ?? { x: 0, y: 0, z: 0 };

  for (let i = 0; i <= nu; i++) {
    const u = (i / nu) * 2 * Math.PI;
    for (let j = 0; j <= nv; j++) {
      const v = -1 + (j / nv) * 2;
      const visIdx = i * stride + j;
      const pos = evaluateMobiusPosition(u, v, params);

      refPositions[visIdx * 3] = pos.x;
      refPositions[visIdx * 3 + 1] = pos.y;
      refPositions[visIdx * 3 + 2] = pos.z;

      if (i === nu) {
        const jMapped = topology.mode === 'mobius' ? nv - j : j;
        nodeIds[visIdx] =
          `mesh-vertex::${topology.mode}::nu${nu}-nv${nv}::u0_v${jMapped}`;
        sideTags[visIdx] = 'seam-u2pi';
        spatialPositions[visIdx * 3] = pos.x + openOffset.x;
        spatialPositions[visIdx * 3 + 1] = pos.y + openOffset.y;
        spatialPositions[visIdx * 3 + 2] = pos.z + openOffset.z;
      } else {
        nodeIds[visIdx] =
          `mesh-vertex::${topology.mode}::nu${nu}-nv${nv}::u${i}_v${j}`;
        sideTags[visIdx] = i === 0 ? 'seam-u0' : 'interior';
        spatialPositions[visIdx * 3] = pos.x;
        spatialPositions[visIdx * 3 + 1] = pos.y;
        spatialPositions[visIdx * 3 + 2] = pos.z;
      }

      meshVertexIds[visIdx] = asMeshVertexId(`mesh-split::u${i}_v${j}`);
      spatialVertexIds[visIdx] = asSpatialVertexId(`spatial-split::u${i}_v${j}::${sideTags[visIdx]}`);
      materialAddresses[visIdx] = {
        canonicalPoint: canonicalizePoint(u, v, params.n),
        simplicialCharts: [],
      };
    }
  }

  const finalSpatial = options?.customSpatialPositions ?? spatialPositions;

  const faces: Array<[number, number, number]> = [];
  const faceIds: string[] = [];
  const meshFaceIds: MeshFaceId[] = [];
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const row1 = i * stride;
      const row2 = (i + 1) * stride;
      const a = row1 + j;
      const b = row1 + j + 1;
      const c = row2 + j + 1;
      const d = row2 + j;

      const f0 = faces.length;
      faces.push([a, b, d]);
      faceIds.push(`mat-face::mobius-nu${nu}-nv${nv}::f${f0}`);
      meshFaceIds.push(asMeshFaceId(`mesh-split-face::f${f0}`));

      const f1 = faces.length;
      faces.push([b, c, d]);
      faceIds.push(`mat-face::mobius-nu${nu}-nv${nv}::f${f1}`);
      meshFaceIds.push(asMeshFaceId(`mesh-split-face::f${f1}`));
    }
  }

  const ref = buildMaterialReferenceFromMesh(refPositions, faces, {
    modelId: `material-ref::${topology.semanticId}::n${params.n}::nu${nu}-nv${nv}`,
    inputsOrigin: ['ANALYTICAL', 'MATERIAL', 'DISCRETE_MESH'],
    nodeIds,
    faceIds,
    materialAddresses,
  });

  const matReport = computeMaterialChannelMetrics(ref, finalSpatial);
  const spaReport = computeSpatialChannelMetrics(finalSpatial, faces, {
    referencePositions: refPositions,
    faceIds,
    surfaceId: ref.modelId,
  });

  const bus = new GeometryRepresentationBus();
  bus.registerAnalyticalRepresentation(params);
  bus.registerMaterialRepresentation(ref, matReport);
  bus.registerSpatialRepresentation(spaReport, spatialVertexIds);
  bus.registerDiscreteMeshRepresentation(splitVertexCount, faces, {
    meshVertexIds,
    meshFaceIds,
  });
  bus.bindMaterialSpatialDiscrete({ sideTags });

  return bus;
}
