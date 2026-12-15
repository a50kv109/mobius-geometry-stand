/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { MobiusCanonicalState, MobiusParams } from '../types';
import { computeLocalMetrics, validateInputs } from '../math/mobius';

export interface SliceSampleNode {
  param: number;
  z: number;
  K: number;
  absH: number;
  H: number;
  isRegular: boolean;
}

export interface SliceProfileData {
  mode: 'u' | 'v';
  fixedValue: number;
  nodes: SliceSampleNode[];
  zMin: number;
  zMax: number;
  kMin: number;
  kMax: number;
  absHMin: number;
  absHMax: number;
}

/**
 * Evaluates a parametric cross-section along v in [-1, 1] at fixed u0,
 * or along u in [0, 2pi] at fixed v0, strictly from canonical computeLocalMetrics.
 */
export function buildSliceProfile(
  params: MobiusParams,
  mode: 'u' | 'v',
  fixedValue: number,
  sampleCount = 65
): SliceProfileData | null {
  if (validateInputs(params).status !== 'OK' || sampleCount < 2) {
    return null;
  }

  const nodes: SliceSampleNode[] = [];
  let zMin = Infinity;
  let zMax = -Infinity;
  let kMin = Infinity;
  let kMax = -Infinity;
  let absHMin = Infinity;
  let absHMax = -Infinity;

  for (let i = 0; i < sampleCount; i++) {
    const t = i / (sampleCount - 1);
    const param = mode === 'u' ? -1 + 2 * t : t * 2 * Math.PI;
    const u = mode === 'u' ? fixedValue : param;
    const v = mode === 'u' ? param : fixedValue;

    const m = computeLocalMetrics(u, v, params);
    const z = m.pos.z;
    const K = m.K;
    const absH = m.absH;

    if (Number.isFinite(z)) {
      if (z < zMin) zMin = z;
      if (z > zMax) zMax = z;
    }
    if (Number.isFinite(K)) {
      if (K < kMin) kMin = K;
      if (K > kMax) kMax = K;
    }
    if (Number.isFinite(absH)) {
      if (absH < absHMin) absHMin = absH;
      if (absH > absHMax) absHMax = absH;
    }

    nodes.push({
      param,
      z,
      K,
      absH,
      H: m.H,
      isRegular: m.isRegular,
    });
  }

  return {
    mode,
    fixedValue,
    nodes,
    zMin: Number.isFinite(zMin) ? zMin : 0,
    zMax: Number.isFinite(zMax) ? zMax : 0,
    kMin: Number.isFinite(kMin) ? kMin : 0,
    kMax: Number.isFinite(kMax) ? kMax : 0,
    absHMin: Number.isFinite(absHMin) ? absHMin : 0,
    absHMax: Number.isFinite(absHMax) ? absHMax : 0,
  };
}

export interface CanonicalComparisonDelta {
  areIdenticalConfig: boolean;
  areaDelta: number | null;
  bendingDelta: number | null;
  minJacobianDelta: number | null;
  seamResidualDelta: number | null;
  discreteAreaDiffDelta: number | null;
  stateChanged: boolean;
}

export function compareCanonicalStates(
  reference: MobiusCanonicalState,
  active: MobiusCanonicalState
): CanonicalComparisonDelta {
  const areIdenticalConfig =
    reference.identity.configurationId === active.identity.configurationId;

  const refStats = reference.stats;
  const actStats = active.stats;

  const diffNum = (a: number | undefined | null, b: number | undefined | null): number | null => {
    if (typeof a !== 'number' || typeof b !== 'number') return null;
    if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
    return a - b;
  };

  return {
    areIdenticalConfig,
    areaDelta: diffNum(actStats?.quadratureArea, refStats?.quadratureArea),
    bendingDelta: diffNum(actStats?.quadratureBendingEnergy, refStats?.quadratureBendingEnergy),
    minJacobianDelta: diffNum(actStats?.minJacobian, refStats?.minJacobian),
    seamResidualDelta: diffNum(actStats?.seamMaxResidual, refStats?.seamMaxResidual),
    discreteAreaDiffDelta: diffNum(
      active.discreteComparison?.comparison.areaRelativeDiff,
      reference.discreteComparison?.comparison.areaRelativeDiff
    ),
    stateChanged: reference.geometryState !== active.geometryState,
  };
}
