/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { EpistemicTag, GoldenTestResult, MobiusParams, Point3D } from '../types';

/**
 * Категория происхождения входных данных и представления геометрии.
 */
export type RepresentationOrigin =
  | 'ANALYTICAL'
  | 'MATERIAL'
  | 'SPATIAL_R3'
  | 'DISCRETE_MESH'
  | 'UNKNOWN';

/**
 * Заявляемый класс проверки с точки зрения независимости маршрутов.
 */
export type IndependenceClass =
  | 'CROSS_ORIGIN'
  | 'CROSS_FORMULATION'
  | 'SELF_CONSISTENCY';

/**
 * Статус A: результат вычислительной проверки (не смешивается с независимостью).
 */
export type VerificationStatus =
  | 'PASSED'
  | 'FAILED'
  | 'PENDING'
  | 'INVALID_DOMAIN';

/**
 * Статус B: степень независимости проверки (не смешивается с PASS/FAIL).
 */
export type IndependenceVerdict =
  | 'PROVEN_INDEPENDENT'
  | 'PARTIAL'
  | 'SELF_CONSISTENCY'
  | 'UNKNOWN'
  | 'PSEUDO_INDEPENDENT';

/**
 * Причина снижения, уточнения или отклонения статуса независимости.
 */
export type ProvenanceDiagnosticCode =
  | 'MISSING_ORIGIN'
  | 'UNKNOWN_ORIGIN'
  | 'INDEPENDENCE_NOT_PROVEN'
  | 'EMPTY_COMPUTATION_ROUTE'
  | 'SAME_ORIGIN_FOR_CROSS_ORIGIN'
  | 'SHARED_INTERMEDIATE_DEPENDENCY'
  | 'SHARED_OBJECT_ROOT_OR_HARNESS'
  | 'BLIND_TO_TARGET_ORIGIN'
  | 'CYCLIC_DEPENDENCY'
  | 'MISSING_DEPENDENCY_REF'
  | 'LOW_COVERAGE_SELECTION_BIAS';

/**
 * Паспорт происхождения вычислительной проверки (MMGV Stage 1 / 1.1).
 */
export interface VerificationProvenance {
  checkId: string;
  name: string;
  sourceModule: string;
  sourceSymbol: string;
  /** Происхождение данных основного проверяемого маршрута */
  inputsOrigin: RepresentationOrigin[];
  /** Происхождение данных эталонного маршрута (если есть сравнение) */
  referenceOrigin: RepresentationOrigin[];
  /** Заявляемый целевой объект аудита (если проверка обязана видеть конкретное представление, напр. SPATIAL_R3) */
  targetSubjectOrigin?: RepresentationOrigin;
  /** Математическая модель основного маршрута */
  mathModel: string;
  /** Математическая модель эталона (если применимо) */
  referenceMathModel?: string;
  /** Идентификатор вычислительного метода */
  methodId: string;
  /** Идентификатор эталонного метода (если применимо) */
  referenceMethodId?: string;
  /** Область применимости и ограничения метода */
  domainOfValidity: string;
  /** Узлы вычислительного графа основного маршрута */
  primaryRouteNodes: string[];
  /** Узлы вычислительного графа эталонного маршрута */
  referenceRouteNodes: string[];
  /**
   * Явно задекларированный общий корень исходного объекта / координат
   * (напр. базовые MobiusParams или вершины, сэмплированные из evaluateMobiusPosition),
   * но НЕ скрытые промежуточные вычисляемые поля.
   */
  sharedObjectRootNodes?: string[];
  /**
   * Явно задекларированный общий вычислительный интегратор/харнесс,
   * используемый обеими ветвями сравнения (снижает вердикт до PARTIAL).
   */
  sharedHarnessNodes?: string[];
  /** Зависимости от других проверок checkId */
  dependsOn: string[];
  /** Заявленный класс проверки */
  claimedClass: IndependenceClass;
  /** Явное подтверждение доказанности фактической независимости */
  isIndependentProven: boolean;
  /** Доля покрытых элементов [0..1] (для выявления смещённых фильтров выборки) */
  coverageRatio?: number;
  /** Эпистемический тег */
  epistemicTag: EpistemicTag;
  /** Допуск и невязка (заполняются при связывании с фактическим прогоном) */
  tolerance: number | null;
  residual: number | null;
  rawTestStatus: GoldenTestResult['status'] | 'INVALID_DOMAIN' | 'NOT_RUN';
}

/**
 * Результат автоматического аудита паспорта происхождения и графа зависимостей.
 * Два статуса строго разделены: verificationStatus (A) и independenceVerdict (B).
 */
export interface ProvenanceAuditResult {
  checkId: string;
  claimedClass: IndependenceClass;
  effectiveClass: IndependenceClass | 'UNCLASSIFIED';
  /** Статус A: результат вычислительной проверки */
  verificationStatus: VerificationStatus;
  /** Статус B: степень независимости */
  independenceVerdict: IndependenceVerdict;
  /** Алиас совместимости (= independenceVerdict) */
  verdict: IndependenceVerdict;
  /** Скрытые / недекларированные общие промежуточные узлы */
  sharedIntermediates: string[];
  /** Явно задекларированные общие корни координат / харнессы (кроме чисто входных params:*) */
  sharedCouplingNodes: string[];
  cyclePath: string[] | null;
  missingDependencies: string[];
  diagnosticCodes: ProvenanceDiagnosticCode[];
  notes: string[];
}

/**
 * Сводный отчёт по всему реестру происхождения.
 */
export interface ProvenanceRegistryReport {
  entries: VerificationProvenance[];
  audits: Map<string, ProvenanceAuditResult>;
  cycles: string[][];
  pseudoIndependentIds: string[];
  unprovenIds: string[];
  partialIds: string[];
  selfConsistencyIds: string[];
  provenIndependentIds: string[];
  allAlignedWithGoldenTests: boolean;
  alignmentErrors: string[];
}

// ============================================================================
// STAGE 3: GEOMETRY REPRESENTATION BUS — РАЗДЕЛЬНЫЕ ТИПИЗИРОВАННЫЕ ИДЕНТИФИКАТОРЫ
// ============================================================================

export type RepresentationKind = 'ANALYTICAL' | 'MATERIAL' | 'SPATIAL_R3' | 'DISCRETE_MESH';

/** Необъединяемые брендированные идентификаторы четырёх представлений */
export type MaterialNodeId = string & { readonly __mmgvBrand: 'MaterialNodeId' };
export type MaterialEdgeId = string & { readonly __mmgvBrand: 'MaterialEdgeId' };
export type MaterialFaceId = string & { readonly __mmgvBrand: 'MaterialFaceId' };
export type SpatialVertexId = string & { readonly __mmgvBrand: 'SpatialVertexId' };
export type MeshVertexId = string & { readonly __mmgvBrand: 'MeshVertexId' };
export type MeshFaceId = string & { readonly __mmgvBrand: 'MeshFaceId' };
export type MeshEdgeId = string & { readonly __mmgvBrand: 'MeshEdgeId' };

export function asMaterialNodeId(id: string): MaterialNodeId {
  return id as MaterialNodeId;
}
export function asMaterialEdgeId(id: string): MaterialEdgeId {
  return id as MaterialEdgeId;
}
export function asMaterialFaceId(id: string): MaterialFaceId {
  return id as MaterialFaceId;
}
export function asSpatialVertexId(id: string): SpatialVertexId {
  return id as SpatialVertexId;
}
export function asMeshVertexId(id: string): MeshVertexId {
  return id as MeshVertexId;
}
export function asMeshFaceId(id: string): MeshFaceId {
  return id as MeshFaceId;
}
export function asMeshEdgeId(id: string): MeshEdgeId {
  return id as MeshEdgeId;
}

/**
 * Явный адрес точки на аналитической параметрической поверхности R2.1.
 */
export interface AnalyticalPointAddress {
  kind: 'AnalyticalPointAddress';
  semanticId: string;
  configurationId: string;
  u: number;
  v: number;
  params: MobiusParams;
  positionR3?: Point3D;
}

export type MappingPrecision = 'EXACT' | 'APPROXIMATE' | 'NOT_RESOLVED';

export type MappingResolutionStatus =
  | 'RESOLVED'
  | 'AMBIGUOUS_MULTI_TARGET'
  | 'NOT_FOUND'
  | 'INCONSISTENT'
  | 'OUT_OF_DOMAIN';

export interface BusProvenanceLink {
  inputsOrigin: RepresentationOrigin[];
  referenceOrigin: RepresentationOrigin[];
  methodId: string;
  sourceIds: string[];
  dependsOn: string[];
  resolutionStatus: MappingResolutionStatus;
  auditVerdict: IndependenceVerdict;
}

export interface BusResolutionResult<T> {
  sourceRepresentation: RepresentationKind;
  targetRepresentation: RepresentationKind;
  sourceIds: string[];
  targetIds: string[];
  mappingMethodId: string;
  tolerance: number | null;
  residual: number | null;
  precision: MappingPrecision;
  status: MappingResolutionStatus;
  provenance: BusProvenanceLink;
  data: T | null;
  notes: string[];
}

