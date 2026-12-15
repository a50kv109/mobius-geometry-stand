/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { MobiusParams, Point3D } from '../types';

export interface CanonicalMaterialPoint {
  /** Quantized bucket key for fast candidate indexing (not strict identity) */
  candidateBucketKey: string;
  /** Exact float evaluation for geometry and strict identity comparison */
  uExact: number;
  vExact: number;
  /** Unique stable material identifier derived from exact canonical representation */
  materialUuid: string;
}

export interface SimplicialChart {
  /** Index of the base triangle in initial mesh Sigma_0 */
  f0: number;
  /** Barycentric coordinates [l0, l1, l2] summing to 1.0 within base triangle f0 */
  lambda0: [number, number, number];
  /** Domain classification */
  chartDomain: 'triangle-interior' | 'shared-edge' | 'base-vertex' | 'seam-boundary';
}

export interface MaterialAddress {
  canonicalPoint: CanonicalMaterialPoint;
  simplicialCharts: SimplicialChart[];
}

export type SeamOrientationSign = 1 | -1;

export interface SeamPairRecord {
  id: string;
  sourceVertexIndex: number;
  targetVertexIndex: number;
  uVal: number;
  vVal: number;
  targetUVal: number;
  targetVVal: number;
  orientationSign: SeamOrientationSign;
  isSubdivided: boolean;
  generation: number;
}

export interface DynamicSeamGlueTable {
  uMax: number;
  vMax: number;
  seamSign: SeamOrientationSign;
  pairs: Map<number, SeamPairRecord>;
  addEdgePair(v1: number, v2: number, u1: number, v1Val: number, u2: number, v2Val: number, sign: SeamOrientationSign, generation?: number): void;
  lookupSeam(vertexIdx: number): { targetIdx: number; sign: SeamOrientationSign } | null;
  getActivePairs(): SeamPairRecord[];
  getHistoricalPairs(): SeamPairRecord[];
  verifyInvolution(): boolean;
}

export interface CuttingState {
  version: string;
  params: MobiusParams;
  vertexMaterialAddresses: MaterialAddress[];
  positions: Float64Array;
  faces: Array<[number, number, number]>;
  glueTable: DynamicSeamGlueTable;
  componentIds: Int32Array;
}
