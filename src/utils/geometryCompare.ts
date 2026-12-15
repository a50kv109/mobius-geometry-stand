/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { MobiusCanonicalState, MobiusParams, Point2D } from '../types';
import type { TranslationDictionary } from '../locales/types';
import { computeLocalMetrics, validateInputs } from '../math/mobius';

export interface SliceSampleNode {
  param: number;
  u: number;
  v: number;
  x: number;
  y: number;
  z: number;
  K: number;
  absH: number;
  H: number;
  jacobian: number;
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
 * Formats a finite number to fixed decimals for display while eliminating
 * IEEE-754 negative zero ("-0", "-0.000", etc.) without altering underlying math values.
 */
export function formatFixedNoNegZero(value: number, decimals: number): string {
  if (!Number.isFinite(value)) return String(value);
  const formatted = value.toFixed(decimals);
  if (/^-0(?:\.0+)?$/.test(formatted)) {
    return formatted.slice(1);
  }
  return formatted;
}

export interface SectionChartLabels {
  profileLabel: string;
  zTitle: string;
  kTitle: string;
  hTitle: string;
  axisLabel: string;
}

export function getSectionChartLabels(
  mode: 'u' | 'v',
  sections: TranslationDictionary['console']['sections']
): SectionChartLabels {
  if (mode === 'u') {
    return {
      profileLabel: sections.fixedUProfile,
      zTitle: sections.sliceZLabelU,
      kTitle: sections.sliceKLabelU,
      hTitle: sections.sliceHLabelU,
      axisLabel: sections.axisV,
    };
  }
  return {
    profileLabel: sections.fixedVProfile,
    zTitle: sections.sliceZLabelV,
    kTitle: sections.sliceKLabelV,
    hTitle: sections.sliceHLabelV,
    axisLabel: sections.axisU,
  };
}

export function mapSliceParamToPoint2D(
  mode: 'u' | 'v',
  fixedValue: number,
  param: number
): Point2D {
  const clampU = (u: number) => Math.max(0, Math.min(2 * Math.PI, u));
  const clampV = (v: number) => Math.max(-1, Math.min(1, v));
  if (mode === 'u') {
    return { u: clampU(fixedValue), v: clampV(param) };
  }
  return { u: clampU(param), v: clampV(fixedValue) };
}

export function findNearestSliceNodeIndex(nodes: SliceSampleNode[], param: number): number {
  if (nodes.length === 0) return -1;
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < nodes.length; i++) {
    const d = Math.abs(nodes[i].param - param);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export function computeChartCursorParamFromSvgX(
  clientX: number,
  rectLeft: number,
  rectWidth: number,
  viewBoxWidth: number,
  padX: number,
  mode: 'u' | 'v'
): number {
  const safeRectW = Math.max(1, rectWidth);
  const xSvg = ((clientX - rectLeft) / safeRectW) * viewBoxWidth;
  const plotSpan = Math.max(1, viewBoxWidth - 2 * padX);
  const frac = Math.max(0, Math.min(1, (xSvg - padX) / plotSpan));
  return mode === 'u' ? -1 + 2 * frac : frac * 2 * Math.PI;
}

export function findSelectedNodeIndexOnSlice(
  selectedPoint: Point2D | null,
  profile: SliceProfileData | null,
  tolerance = 1e-2
): { index: number | null; isOnSlice: boolean } {
  if (!selectedPoint || !profile || profile.nodes.length === 0) {
    return { index: null, isOnSlice: false };
  }
  const fixedCoord = profile.mode === 'u' ? selectedPoint.u : selectedPoint.v;
  const freeCoord = profile.mode === 'u' ? selectedPoint.v : selectedPoint.u;
  const isOnSlice = Math.abs(fixedCoord - profile.fixedValue) <= tolerance;
  if (!isOnSlice) {
    return { index: null, isOnSlice: false };
  }
  const idx = findNearestSliceNodeIndex(profile.nodes, freeCoord);
  return { index: idx >= 0 ? idx : null, isOnSlice: true };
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
      u: m.u,
      v: m.v,
      x: m.pos.x,
      y: m.pos.y,
      z,
      K,
      absH,
      H: m.H,
      jacobian: m.jacobian,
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
