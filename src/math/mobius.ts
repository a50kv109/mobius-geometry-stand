/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  MobiusParams,
  Point3D,
  LocalDifferentialMetrics,
  GlobalGeometryStats,
  GeometryState,
  InputValidationStatus,
  NumericalConditionStatus,
  QuadratureEnergySummary,
} from '../types';
import { createSurfaceTopologySpec } from './topologyMode';

export const CRITICAL_RATIO_TOLERANCE = 1e-6;
export const ILL_CONDITIONED_KAPPA_THRESHOLD = 1e10;
export const SEAM_REL_TOLERANCE = 1e-14;

/**
 * Validates continuous domain parameters according to Phase 2.3 Errata 2.
 */
export function validateInputs(params: MobiusParams): {
  status: InputValidationStatus;
  errors: string[];
} {
  const errors: string[] = [];
  const numericFields: Array<[keyof MobiusParams, number]> = [
    ['R', params.R],
    ['W', params.W],
    ['n', params.n],
    ['nu', params.nu],
    ['nv', params.nv],
    ['scaleX', params.scaleX],
    ['scaleY', params.scaleY],
    ['scaleZ', params.scaleZ],
    ['twistOffset', params.twistOffset],
  ];

  for (const [name, value] of numericFields) {
    if (!Number.isFinite(value)) {
      errors.push(`Parameter ${name} must be finite.`);
    }
  }

  if (params.R <= 0) errors.push('Major radius R must be > 0.');
  if (params.W <= 0) errors.push('Strip width W must be > 0.');
  if (params.scaleX <= 0 || params.scaleY <= 0 || params.scaleZ <= 0) {
    errors.push('Scale factors scaleX, scaleY, scaleZ must all be > 0.');
  }
  if (!Number.isInteger(params.n) || params.n < 1) {
    errors.push('Half-twist count n must be a positive integer.');
  } else if (params.n === 2) {
    if (params.topologyMode !== 'orientable-annulus') {
      errors.push('n=2 requires topologyMode="orientable-annulus".');
    }
  } else if (params.n % 2 === 0) {
    errors.push('Only n=2 is supported in orientable-annulus production runtime.');
  } else if (
    params.topologyMode !== undefined &&
    params.topologyMode !== 'mobius'
  ) {
    errors.push('Odd n requires topologyMode="mobius" or no explicit topologyMode.');
  }

  return {
    status: errors.length === 0 ? 'OK' : 'INVALID_DOMAIN',
    errors,
  };
}

/**
 * Characteristic length scale for scale-invariant tolerances.
 */
export function getCharacteristicLength(params: MobiusParams): number {
  const maxScale = Math.max(Math.abs(params.scaleX), Math.abs(params.scaleY), Math.abs(params.scaleZ), 1e-12);
  return Math.max(params.R, params.W, 1e-12) * maxScale;
}

/**
 * Evaluates parametric position r(u, v) for u in [0, 2pi], dimensionless v in [-1, 1].
 * Classical MVP parameterization uses n = 1, w = W / 2, q = w * v.
 */
export function evaluateMobiusPosition(u: number, v: number, params: MobiusParams): Point3D {
  const { R, W, n, scaleX, scaleY, scaleZ, twistOffset } = params;
  const w = W / 2;
  const q = w * v;
  const k = n / 2;
  const theta = k * (u + twistOffset);

  const cosU = Math.cos(u);
  const sinU = Math.sin(u);
  const cosTheta = Math.cos(theta);
  const sinTheta = Math.sin(theta);

  const A = R + q * cosTheta;

  return {
    x: scaleX * A * cosU,
    y: scaleY * A * sinU,
    z: scaleZ * q * sinTheta,
  };
}

/**
 * Exact analytical partial derivatives r_u, r_v, r_uu, r_uv, r_vv
 * with respect to (u, v) where u in [0, 2pi] and dimensionless v in [-1, 1].
 */
export function evaluateMobiusDerivatives(u: number, v: number, params: MobiusParams) {
  const { R, W, n, scaleX, scaleY, scaleZ, twistOffset } = params;
  const w = W / 2;
  const q = w * v;
  const k = n / 2;
  const theta = k * (u + twistOffset);

  const cosU = Math.cos(u);
  const sinU = Math.sin(u);
  const cosTheta = Math.cos(theta);
  const sinTheta = Math.sin(theta);

  const A = R + q * cosTheta;
  const Au = -q * k * sinTheta;
  const Av = w * cosTheta;
  const Auu = -q * k * k * cosTheta;
  const Auv = -w * k * sinTheta;

  const p0: Point3D = {
    x: scaleX * A * cosU,
    y: scaleY * A * sinU,
    z: scaleZ * q * sinTheta,
  };

  const ru: Point3D = {
    x: scaleX * (Au * cosU - A * sinU),
    y: scaleY * (Au * sinU + A * cosU),
    z: scaleZ * q * k * cosTheta,
  };

  const rv: Point3D = {
    x: scaleX * Av * cosU,
    y: scaleY * Av * sinU,
    z: scaleZ * w * sinTheta,
  };

  const ruu: Point3D = {
    x: scaleX * (Auu * cosU - 2 * Au * sinU - A * cosU),
    y: scaleY * (Auu * sinU + 2 * Au * cosU - A * sinU),
    z: -scaleZ * q * k * k * sinTheta,
  };

  const ruv: Point3D = {
    x: scaleX * (Auv * cosU - Av * sinU),
    y: scaleY * (Auv * sinU + Av * cosU),
    z: scaleZ * w * k * cosTheta,
  };

  const rvv: Point3D = { x: 0, y: 0, z: 0 };

  return { p0, ru, rv, ruu, ruv, rvv };
}

function dot(a: Point3D, b: Point3D): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function cross(a: Point3D, b: Point3D): Point3D {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

/**
 * Computes local differential geometry metrics at (u, v) using exact analytical derivatives.
 * Never fabricates a fallback (0,0,1) normal when surface regularity is lost.
 */
export function computeLocalMetrics(u: number, v: number, params: MobiusParams): LocalDifferentialMetrics {
  const { p0, ru, rv, ruu, ruv, rvv } = evaluateMobiusDerivatives(u, v, params);

  const E = dot(ru, ru);
  const F = dot(ru, rv);
  const G = dot(rv, rv);

  const N = cross(ru, rv);
  const J = Math.sqrt(dot(N, N));

  const L_char = getCharacteristicLength(params);
  const regThreshold = 1e-14 * L_char * L_char;
  const D = E * G - F * F;
  const isRegular = J > regThreshold && D > regThreshold * regThreshold;

  // Condition number of First Fundamental Form I = [[E, F], [F, G]]
  const traceHalf = 0.5 * (E + G);
  const diffHalf = 0.5 * (E - G);
  const discMetric = Math.sqrt(Math.max(0, diffHalf * diffHalf + F * F));
  const lambdaMax = traceHalf + discMetric;
  const lambdaMin = Math.max(0, traceHalf - discMetric);
  const conditionNumber = lambdaMin > 1e-30 ? lambdaMax / lambdaMin : Infinity;

  if (!isRegular) {
    return {
      u,
      v,
      pos: p0,
      ru,
      rv,
      ruu,
      ruv,
      rvv,
      normal: { x: NaN, y: NaN, z: NaN },
      E,
      F,
      G,
      e: NaN,
      f: NaN,
      g: NaN,
      D,
      K: NaN,
      H: NaN,
      absH: NaN,
      k1: NaN,
      k2: NaN,
      jacobian: J,
      conditionNumber,
      isRegular: false,
    };
  }

  const normal: Point3D = {
    x: N.x / J,
    y: N.y / J,
    z: N.z / J,
  };

  const e = dot(ruu, normal);
  const f = dot(ruv, normal);
  const g = dot(rvv, normal);

  const K = (e * g - f * f) / D;
  const H = (e * G - 2 * f * F + g * E) / (2 * D);
  const absH = Math.abs(H);

  // Guard tiny negative discriminant caused purely by IEEE-754 rounding
  const discriminant = Math.max(0, H * H - K);
  const sqrtDisc = Math.sqrt(discriminant);
  const k1 = H + sqrtDisc;
  const k2 = H - sqrtDisc;

  return {
    u,
    v,
    pos: p0,
    ru,
    rv,
    ruu,
    ruv,
    rvv,
    normal,
    E,
    F,
    G,
    e,
    f,
    g,
    D,
    K,
    H,
    absH,
    k1,
    k2,
    jacobian: J,
    conditionNumber,
    isRegular: true,
  };
}

/**
 * Classifies pure geometric state for valid continuous parameters.
 * Classical 5-state classification applies STRICTLY to (n === 1 && twistOffset === 0).
 * Invalid domains return NOT_EVALUATED; experimental parameters return UNCLASSIFIED_EXPERIMENTAL.
 */
export function classifyGeometryState(params: MobiusParams, hasRegularityLoss = false): GeometryState {
  const { R, W, n, twistOffset, scaleX, scaleY, scaleZ } = params;
  if (
    !Number.isFinite(R) ||
    !Number.isFinite(W) ||
    !Number.isFinite(twistOffset) ||
    !Number.isFinite(scaleX) ||
    !Number.isFinite(scaleY) ||
    !Number.isFinite(scaleZ) ||
    R <= 0 ||
    W <= 0 ||
    scaleX <= 0 ||
    scaleY <= 0 ||
    scaleZ <= 0 ||
    !Number.isInteger(n) ||
    n < 1 ||
    (n === 2 && params.topologyMode !== 'orientable-annulus') ||
    (n !== 2 && n % 2 === 0) ||
    (params.topologyMode !== undefined &&
      params.topologyMode !== (n % 2 === 0 ? 'orientable-annulus' : 'mobius'))
  ) {
    return 'NOT_EVALUATED';
  }

  if (hasRegularityLoss) {
    return 'DEGENERATE';
  }

  if (n === 2) {
    const ratio = W / R;
    if (ratio < 2.0) return 'VALID';
    if (Math.abs(ratio - 2.0) <= CRITICAL_RATIO_TOLERANCE) return 'AXIS_TOUCH';
    return 'SELF_INTERSECTING';
  }

  if (n === 1 && twistOffset === 0) {
    const ratio = W / R;
    if (Math.abs(ratio - 2.0) <= CRITICAL_RATIO_TOLERANCE) return 'AXIS_TOUCH';
    if (ratio < 2.0) return 'VALID';
    if (Math.abs(ratio - 4.0) <= CRITICAL_RATIO_TOLERANCE) return 'SELF_CONTACT';
    if (ratio > 2.0 && ratio < 4.0) return 'AXIS_CROSSED_EMBEDDED';
    return 'SELF_INTERSECTING';
  }

  // Experimental (n != 1 or twistOffset != 0): classical thresholds are unproven
  return 'UNCLASSIFIED_EXPERIMENTAL';
}

/**
 * Computes global invariants and quadrature over the parameter domain [0, 2pi] x [-1, 1].
 * Clearly distinguishes Gauss-Legendre quadrature integrals from discrete midpoint estimates
 * and labels grid min/max values as sampled extrema (PATCH-04, PATCH-05).
 */
export function computeGlobalStats(
  params: MobiusParams,
  quadratureArea: number,
  bendingEnergySummary: QuadratureEnergySummary,
  isOrientableFromTopology: boolean | null = null
): {
  stats: GlobalGeometryStats;
  numericalCondition: NumericalConditionStatus;
} {
  const topology = createSurfaceTopologySpec(params.n, params.topologyMode);
  const hasValidGrid =
    Number.isInteger(params.nu) &&
    params.nu >= 16 &&
    Number.isInteger(params.nv) &&
    params.nv >= 4 &&
    params.nv % 2 === 0;

  if (!hasValidGrid) {
    let seamMaxResidual = 0;
    const seamSamples = 17;
    for (let j = 0; j < seamSamples; j++) {
      const v = -1 + (2 * j) / (seamSamples - 1);
      const p0 = evaluateMobiusPosition(0, v, params);
      const p2pi = evaluateMobiusPosition(2 * Math.PI, topology.mapV(v), params);
      const dist = Math.hypot(p0.x - p2pi.x, p0.y - p2pi.y, p0.z - p2pi.z);
      if (dist > seamMaxResidual) seamMaxResidual = dist;
    }
    const isRegular = bendingEnergySummary.isRegular && Number.isFinite(quadratureArea);
    return {
      stats: {
        surfaceArea: NaN,
        quadratureArea,
        discreteBendingEnergy: NaN,
        quadratureBendingEnergy: bendingEnergySummary.value,
        bendingEnergyConvergence: bendingEnergySummary,
        sampledMinK: NaN,
        sampledMaxK: NaN,
        sampledMinH: NaN,
        sampledMaxH: NaN,
        sampledMinAbsH: NaN,
        sampledMaxAbsH: NaN,
        sampleGridNu: 0,
        sampleGridNv: 0,
        minJacobian: NaN,
        maxConditionNumber: NaN,
        seamMaxResidual,
        state: classifyGeometryState(params, !isRegular),
        isRegular,
        isOrientable: isOrientableFromTopology,
      },
      numericalCondition: 'NOT_EVALUATED',
    };
  }

  const nu = params.nu;
  const nv = params.nv;
  const du = (2 * Math.PI) / nu;
  const dv = 2.0 / nv;

  let surfaceArea = 0;
  let discreteBendingEnergy = 0;
  let sampledMinK = Infinity;
  let sampledMaxK = -Infinity;
  let sampledMinH = Infinity;
  let sampledMaxH = -Infinity;
  let sampledMinAbsH = Infinity;
  let sampledMaxAbsH = -Infinity;
  let minJacobian = Infinity;
  let maxConditionNumber = 0;
  let isRegular = bendingEnergySummary.isRegular && Number.isFinite(quadratureArea);

  for (let i = 0; i < nu; i++) {
    const u = (i + 0.5) * du;
    for (let j = 0; j < nv; j++) {
      const v = -1 + (j + 0.5) * dv;
      const metrics = computeLocalMetrics(u, v, params);

      if (metrics.jacobian < minJacobian) {
        minJacobian = metrics.jacobian;
      }
      if (metrics.conditionNumber > maxConditionNumber) {
        maxConditionNumber = metrics.conditionNumber;
      }

      if (!metrics.isRegular) {
        isRegular = false;
        continue;
      }

      const dA = metrics.jacobian * du * dv;
      surfaceArea += dA;

      const localBending = (metrics.k1 * metrics.k1 + metrics.k2 * metrics.k2) * dA;
      discreteBendingEnergy += localBending;

      if (metrics.K < sampledMinK) sampledMinK = metrics.K;
      if (metrics.K > sampledMaxK) sampledMaxK = metrics.K;
      if (metrics.H < sampledMinH) sampledMinH = metrics.H;
      if (metrics.H > sampledMaxH) sampledMaxH = metrics.H;
      if (metrics.absH < sampledMinAbsH) sampledMinAbsH = metrics.absH;
      if (metrics.absH > sampledMaxAbsH) sampledMaxAbsH = metrics.absH;
    }
  }

  // Seam residual across v in [-1, 1]
  let seamMaxResidual = 0;
  const seamSamples = 17;
  for (let j = 0; j < seamSamples; j++) {
    const v = -1 + (2 * j) / (seamSamples - 1);
    const p0 = evaluateMobiusPosition(0, v, params);
    const p2pi = evaluateMobiusPosition(2 * Math.PI, topology.mapV(v), params);
    const dist = Math.hypot(p0.x - p2pi.x, p0.y - p2pi.y, p0.z - p2pi.z);
    if (dist > seamMaxResidual) seamMaxResidual = dist;
  }

  const L_char = getCharacteristicLength(params);
  let numericalCondition: NumericalConditionStatus = 'WELL_CONDITIONED';
  if (maxConditionNumber > ILL_CONDITIONED_KAPPA_THRESHOLD) {
    numericalCondition = 'ILL_CONDITIONED_METRIC';
  } else if (seamMaxResidual > SEAM_REL_TOLERANCE * L_char) {
    numericalCondition = 'SEAM_DISCONTINUITY_WARN';
  }

  const state = classifyGeometryState(params, !isRegular);

  return {
    stats: {
      surfaceArea,
      quadratureArea,
      discreteBendingEnergy,
      quadratureBendingEnergy: bendingEnergySummary.value,
      bendingEnergyConvergence: bendingEnergySummary,
      sampledMinK: Number.isFinite(sampledMinK) ? sampledMinK : NaN,
      sampledMaxK: Number.isFinite(sampledMaxK) ? sampledMaxK : NaN,
      sampledMinH: Number.isFinite(sampledMinH) ? sampledMinH : NaN,
      sampledMaxH: Number.isFinite(sampledMaxH) ? sampledMaxH : NaN,
      sampledMinAbsH: Number.isFinite(sampledMinAbsH) ? sampledMinAbsH : NaN,
      sampledMaxAbsH: Number.isFinite(sampledMaxAbsH) ? sampledMaxAbsH : NaN,
      sampleGridNu: nu,
      sampleGridNv: nv,
      minJacobian: Number.isFinite(minJacobian) ? minJacobian : 0,
      maxConditionNumber,
      seamMaxResidual,
      state,
      isRegular,
      isOrientable: isOrientableFromTopology,
    },
    numericalCondition,
  };
}
