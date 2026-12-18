/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CanonicalMaterialPoint, MaterialAddress, SimplicialChart } from './types';
import { wrapSurfaceDomain } from '../math/inverseMap';

/**
 * Quantization factor strictly for candidate bucket lookup heuristics (not strict identity).
 */
const CANDIDATE_QUANTIZATION_FACTOR = 1e8;

export function quantizeCandidate(val: number): number {
  return Math.round(val * CANDIDATE_QUANTIZATION_FACTOR);
}

/**
 * Robustly canonicalizes (u, v) into a canonical representative in [0, 2pi) x [-1, 1]
 * using the shared topology-specific domain wrapper, separating candidate bucket lookup from strict exact identity.
 */
export function canonicalizePoint(u: number, v: number, n = 1): CanonicalMaterialPoint {
  const wrapped = wrapSurfaceDomain(u, v, n);
  let uExact = wrapped.u;
  let vExact = wrapped.v;
  const twoPi = 2 * Math.PI;

  if (uExact < 0) {
    uExact += twoPi * Math.ceil(-uExact / twoPi);
  }
  uExact = uExact % twoPi;
  if (uExact < 0) uExact += twoPi;

  const uBucket = quantizeCandidate(uExact);
  const vBucket = quantizeCandidate(vExact);

  const candidateBucketKey = `bucket::u${uBucket}::v${vPrecisionKey(uExact, vExact)}::n${n}`;
  const materialUuid = `mat-uuid::${uExact.toFixed(14)}::${vExact.toFixed(14)}::n${n}`;

  return {
    candidateBucketKey,
    uExact,
    vExact,
    materialUuid,
  };
}

function vPrecisionKey(u: number, v: number): string {
  return `${quantizeCandidate(u)}_${quantizeCandidate(v)}`;
}

/**
 * Strict material identity comparison that does NOT rely on bucket quantization rounding.
 * Compares exact coordinates within a strict geometric tolerance (e.g. 1e-14).
 */
export function isSameMaterialPoint(
  addr1: MaterialAddress,
  addr2: MaterialAddress,
  exactTolerance = 1e-14
): boolean {
  const p1 = addr1.canonicalPoint;
  const p2 = addr2.canonicalPoint;
  const du = Math.abs(p1.uExact - p2.uExact);
  const dv = Math.abs(p1.vExact - p2.vExact);
  return du <= exactTolerance && dv <= exactTolerance;
}

/**
 * Creates a MaterialAddress with multiple simplicial charts supporting shared edges and vertices.
 */
export function createMaterialAddress(
  u: number,
  v: number,
  n: number,
  simplicialCharts: SimplicialChart[]
): MaterialAddress {
  const canonicalPoint = canonicalizePoint(u, v, n);
  return {
    canonicalPoint,
    simplicialCharts: [...simplicialCharts],
  };
}

/**
 * Computes base triangle transition rules when crossing from base triangle f0_src
 * across edge shared with f0_dst, including antiperiodic seam transition when crossing u=0 ~ 2pi.
 */
export function transitionChartAcrossEdge(
  chart: SimplicialChart,
  f0Dst: number,
  transitionLambda: [number, number, number],
  domain: SimplicialChart['chartDomain']
): SimplicialChart {
  return {
    f0: f0Dst,
    lambda0: [...transitionLambda] as [number, number, number],
    chartDomain: domain,
  };
}
