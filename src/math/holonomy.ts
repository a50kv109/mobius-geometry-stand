/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  HolonomyAnalysisResult,
  HolonomyLoopSummary,
  MobiusParams,
  Point3D,
} from '../types';
import { computeLocalMetrics } from './mobius';
import { createSurfaceTopologySpec } from './topologyMode';

export interface SurfacePointSample {
  pos: Point3D;
  ru: Point3D;
  rv: Point3D;
  normal: Point3D;
  isRegular: boolean;
}

export interface SeamGluingSpec {
  /** Maps v in [-1, 1] at u = 2pi to glued coordinate at u = 0 */
  mapV: (v: number) => number;
  /** Sign of d(mapV)/dv (+1 for orientable cylinder gluing, -1 for odd-twist Mobius gluing) */
  vGlueJacobianSign: 1 | -1;
}

export interface ParametricSurface3D {
  label: string;
  evaluate: (u: number, v: number) => SurfacePointSample;
  seamGluing: SeamGluingSpec;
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

function norm(a: Point3D): number {
  return Math.hypot(a.x, a.y, a.z);
}

function normalize(a: Point3D): Point3D {
  const len = norm(a);
  if (len <= 1e-30 || !Number.isFinite(len)) {
    return { x: NaN, y: NaN, z: NaN };
  }
  return { x: a.x / len, y: a.y / len, z: a.z / len };
}

function sub(a: Point3D, b: Point3D): Point3D {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function scale(a: Point3D, s: number): Point3D {
  return { x: a.x * s, y: a.y * s, z: a.z * s };
}

function negate(a: Point3D): Point3D {
  return { x: -a.x, y: -a.y, z: -a.z };
}

/**
 * Minimal SO(3) Rodrigues rotation transporting unit vector nPrev -> nNext
 * without twisting around the normal axis (discrete Levi-Civita parallel transport).
 */
function rotateMinimalNormal(v: Point3D, nPrev: Point3D, nNext: Point3D): Point3D {
  const c = dot(nPrev, nNext);
  const k = cross(nPrev, nNext);
  if (c > -0.999999999) {
    const kDotV = dot(k, v);
    const kCrossV = cross(k, v);
    const factor = 1.0 / (1.0 + c);
    return {
      x: v.x * c + kCrossV.x + k.x * kDotV * factor,
      y: v.y * c + kCrossV.y + k.y * kDotV * factor,
      z: v.z * c + kCrossV.z + k.z * kDotV * factor,
    };
  }
  // Degenerate 180-degree single-step guard (should never occur for small step h)
  return v;
}

/**
 * Wraps any parametric Mobius configuration into a generic ParametricSurface3D evaluator.
 */
export function createMobiusSurfaceEvaluator(params: MobiusParams): ParametricSurface3D {
  const topology = createSurfaceTopologySpec(params.n);
  return {
    label:
      topology.mode === 'mobius'
        ? `Mobius(n=${params.n})`
        : `OrientableAnnulus(n=${params.n})`,
    evaluate: (u: number, v: number): SurfacePointSample => {
      const m = computeLocalMetrics(u, v, params);
      return {
        pos: m.pos,
        ru: m.ru,
        rv: m.rv,
        normal: m.normal,
        isRegular: m.isRegular,
      };
    },
    seamGluing: {
      mapV: topology.mapV,
      vGlueJacobianSign: topology.vGlueJacobianSign,
    },
  };
}

/**
 * Control orientable flat cylinder evaluator: r(u,v) = (R cos u, R sin u, (W/2) v).
 */
export function createCylinderSurfaceEvaluator(R: number, W: number): ParametricSurface3D {
  const w = W / 2;
  return {
    label: 'ControlCylinder(K=0)',
    evaluate: (u: number, v: number): SurfacePointSample => {
      const cosU = Math.cos(u);
      const sinU = Math.sin(u);
      const ru = { x: -R * sinU, y: R * cosU, z: 0 };
      const rv = { x: 0, y: 0, z: w };
      const normal = normalize(cross(ru, rv));
      const isRegular = R > 0 && w > 0 && Number.isFinite(normal.x);
      return {
        pos: { x: R * cosU, y: R * sinU, z: w * v },
        ru,
        rv,
        normal,
        isRegular,
      };
    },
    seamGluing: {
      mapV: (v: number) => v,
      vGlueJacobianSign: 1,
    },
  };
}

/**
 * Orientable curved/flared cylinder evaluator with non-zero Gaussian curvature & geodesic curvature
 * at v != 0, used to prove holonomy distinguishes curvature rotation (det = +1) from non-orientability (det = -1).
 */
export function createFlaredCylinderSurfaceEvaluator(
  R: number,
  W: number,
  flare = 0.35
): ParametricSurface3D {
  const w = W / 2;
  return {
    label: 'FlaredOrientableCylinder(K!=0)',
    evaluate: (u: number, v: number): SurfacePointSample => {
      const cosU = Math.cos(u);
      const sinU = Math.sin(u);
      const rho = R + flare * v * v;
      const drhoDv = 2 * flare * v;
      const ru = { x: -rho * sinU, y: rho * cosU, z: 0 };
      const rv = { x: drhoDv * cosU, y: drhoDv * sinU, z: w };
      const normal = normalize(cross(ru, rv));
      const isRegular = rho > 1e-12 && w > 1e-12 && Number.isFinite(normal.x);
      return {
        pos: { x: rho * cosU, y: rho * sinU, z: w * v },
        ru,
        rv,
        normal,
        isRegular,
      };
    },
    seamGluing: {
      mapV: (v: number) => v,
      vGlueJacobianSign: 1,
    },
  };
}

/**
 * Executes Levi-Civita parallel transport of an orthonormal tangent frame [e1, e2] along
 * u in [0, uEnd] at fixed parameter v0, strictly separating:
 * 1) Chart normal sign transition across the seam: n_chart(2pi, mapV(v0)) . n_chart(0, v0)
 * 2) Intrinsic Levi-Civita parallel transport angle (due to geodesic/Gaussian curvature)
 * 3) Closed-loop O(2) holonomy matrix H_gamma and orientation character det(H_gamma) in {+1, -1}
 */
export function evaluateCurveHolonomy(
  surface: ParametricSurface3D,
  v0: number,
  loopDomain: '2pi' | '4pi',
  steps = loopDomain === '4pi' ? 1024 : 512
): HolonomyLoopSummary {
  const uEnd = loopDomain === '4pi' ? 4 * Math.PI : 2 * Math.PI;
  const s0 = surface.evaluate(0, v0);
  const vMapped = surface.seamGluing.mapV(v0);
  const s2piGlued = surface.evaluate(2 * Math.PI, vMapped);

  const isClosedOnQuotient =
    loopDomain === '4pi' || Math.abs(vMapped - v0) < 1e-12;

  if (!s0.isRegular || !s2piGlued.isRegular) {
    return {
      v0,
      steps,
      loopDomain,
      isClosedOnQuotient,
      seamNormalDot: NaN,
      continuousNormalDot: NaN,
      holonomyDeterminant: 1,
      intrinsicTransportAngleRad: NaN,
      identityRestorationResidual: NaN,
      epistemicTag: 'OPEN-QUESTION',
    };
  }

  const seamNormalDot = dot(s2piGlued.normal, s0.normal);

  // Canonical initial orthonormal tangent basis C0 = [u1_0, u2_0] with u1_0 x u2_0 = +n_chart(0, v0)
  const u1Start = normalize(s0.ru);
  const u2Start = normalize(cross(s0.normal, u1Start));

  let e1 = u1Start;
  let e2 = u2Start;
  let nCont = s0.normal;

  // Track angle psi(u) of e1 relative to Darboux curve frame (t = ru/||ru||, b = nCont x t)
  let prevPsi = 0; // At u = 0, e1 === u1Start === t(0), so psi(0) = 0
  let cumulativeTransportAngle = 0;

  for (let k = 1; k <= steps; k++) {
    const u = (k / steps) * uEnd;
    const sk = surface.evaluate(u, v0);
    if (!sk.isRegular) {
      return {
        v0,
        steps,
        loopDomain,
        isClosedOnQuotient,
        seamNormalDot,
        continuousNormalDot: NaN,
        holonomyDeterminant: 1,
        intrinsicTransportAngleRad: NaN,
        identityRestorationResidual: NaN,
        epistemicTag: 'OPEN-QUESTION',
      };
    }

    // Track continuous normal smoothly across the curve (no artificial sign jump)
    const nNext = dot(sk.normal, nCont) >= 0 ? sk.normal : negate(sk.normal);

    // Parallel transport e1 into T_{p_k}M via minimal rotation nCont -> nNext
    const e1Transported = rotateMinimalNormal(e1, nCont, nNext);
    // Project strictly onto tangent plane to prevent numerical drift
    const e1Proj = normalize(sub(e1Transported, scale(nNext, dot(e1Transported, nNext))));
    const e2Proj = normalize(cross(nNext, e1Proj));

    // Measure intrinsic angle relative to the Darboux tangent t(u) and binormal b_surf = nCont x t(u)
    const tCurve = normalize(sk.ru);
    const bSurf = normalize(cross(nNext, tCurve));
    const psi = Math.atan2(dot(e1Proj, bSurf), dot(e1Proj, tCurve));

    let dPsi = psi - prevPsi;
    while (dPsi > Math.PI) dPsi -= 2 * Math.PI;
    while (dPsi < -Math.PI) dPsi += 2 * Math.PI;
    cumulativeTransportAngle += dPsi;

    prevPsi = psi;
    e1 = e1Proj;
    e2 = e2Proj;
    nCont = nNext;
  }

  // At closure, express transported tangent frame [e1, e2] in start basis C0 = [u1Start, u2Start]
  const continuousNormalDot = dot(nCont, s0.normal);

  const m00 = dot(u1Start, e1);
  const m01 = dot(u1Start, e2);
  const m10 = dot(u2Start, e1);
  const m11 = dot(u2Start, e2);

  const rawDet = m00 * m11 - m01 * m10;
  const holonomyDeterminant: 1 | -1 = rawDet >= 0 ? 1 : -1;

  // Frobenius distance ||H - I_2||_F
  const identityRestorationResidual = Math.hypot(m00 - 1, m01, m10, m11 - 1);

  return {
    v0,
    steps,
    loopDomain,
    isClosedOnQuotient,
    seamNormalDot,
    continuousNormalDot,
    holonomyDeterminant,
    intrinsicTransportAngleRad: cumulativeTransportAngle,
    identityRestorationResidual,
    epistemicTag: 'VERIFIED-NUM',
  };
}

/**
 * Runs the full R2.1 A1 holonomy and 720-degree two-turn diagnostic suite on a Mobius configuration
 * alongside an orientable control cylinder reference.
 */
export function analyzeMobiusHolonomy(params: MobiusParams): HolonomyAnalysisResult {
  const mobiusSurface = createMobiusSurfaceEvaluator(params);
  const cylinderSurface = createCylinderSurfaceEvaluator(params.R, params.W);

  const centerline2Pi = evaluateCurveHolonomy(mobiusSurface, 0.0, '2pi', 512);
  const centerline4Pi = evaluateCurveHolonomy(mobiusSurface, 0.0, '4pi', 1024);
  const offset4Pi = evaluateCurveHolonomy(mobiusSurface, 0.5, '4pi', 1024);
  const controlCylinder2Pi = evaluateCurveHolonomy(cylinderSurface, 0.0, '2pi', 512);

  const isRegular =
    centerline2Pi.epistemicTag === 'VERIFIED-NUM' &&
    centerline4Pi.epistemicTag === 'VERIFIED-NUM' &&
    offset4Pi.epistemicTag === 'VERIFIED-NUM' &&
    controlCylinder2Pi.epistemicTag === 'VERIFIED-NUM';

  const passesTwoTurnNonOrientability =
    isRegular &&
    centerline2Pi.seamNormalDot < -0.999999 &&
    centerline2Pi.continuousNormalDot < -0.999999 &&
    centerline2Pi.holonomyDeterminant === -1 &&
    centerline4Pi.continuousNormalDot > 0.999999 &&
    centerline4Pi.holonomyDeterminant === 1 &&
    centerline4Pi.identityRestorationResidual < 1e-6 &&
    offset4Pi.continuousNormalDot > 0.999999 &&
    offset4Pi.holonomyDeterminant === 1 &&
    controlCylinder2Pi.seamNormalDot > 0.999999 &&
    controlCylinder2Pi.holonomyDeterminant === 1;

  return {
    isRegular,
    diagnosticError: isRegular ? undefined : 'Surface regularity lost along holonomy test loop.',
    centerline2Pi,
    centerline4Pi,
    offset4Pi,
    controlCylinder2Pi,
    passesTwoTurnNonOrientability,
  };
}
