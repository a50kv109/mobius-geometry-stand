/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { getGaussLegendreRule } from '../math/quadrature';
import { evaluateFrameAtArbitraryS } from './frameIntegrator';
import { evaluateProfile } from './profiles';
import type {
  BishopFrameState,
  DevelopableIntegrationResult,
  DevelopableLocalMetrics,
  DevelopableParams,
  Point3D,
} from './types';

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
 * Evaluates surface position x(s, t) = r(s) + t * (bSigned(s) + eta(s) * t(s))
 * and exact analytical differential geometry metrics from a BishopFrameState.
 * Never fabricates fallback normals when regularity (1 + t * eta'(s) > 0) is lost.
 */
export function evaluateSurfaceMetricsFromFrame(
  frame: BishopFrameState,
  tCoord: number
): DevelopableLocalMetrics {
  const { s, r, t, nSigned, bSigned, kappa, eta, etaPrime, etaDoublePrime } = frame;

  const rulingX = bSigned.x + eta * t.x;
  const rulingY = bSigned.y + eta * t.y;
  const rulingZ = bSigned.z + eta * t.z;

  const pos: Point3D = {
    x: r.x + tCoord * rulingX,
    y: r.y + tCoord * rulingY,
    z: r.z + tCoord * rulingZ,
  };

  const onePlusTEtaPrime = 1 + tCoord * etaPrime;

  // x_s = (1 + t * eta'(s)) * t(s)
  const xs: Point3D = {
    x: onePlusTEtaPrime * t.x,
    y: onePlusTEtaPrime * t.y,
    z: onePlusTEtaPrime * t.z,
  };

  // x_t = bSigned(s) + eta(s) * t(s)
  const xt: Point3D = { x: rulingX, y: rulingY, z: rulingZ };

  // x_ss = t * eta''(s) * t(s) + (1 + t * eta'(s)) * kappa(s) * nSigned(s)
  const tEta2 = tCoord * etaDoublePrime;
  const normCoeff = onePlusTEtaPrime * kappa;
  const xss: Point3D = {
    x: tEta2 * t.x + normCoeff * nSigned.x,
    y: tEta2 * t.y + normCoeff * nSigned.y,
    z: tEta2 * t.z + normCoeff * nSigned.z,
  };

  // x_st = eta'(s) * t(s)
  const xst: Point3D = {
    x: etaPrime * t.x,
    y: etaPrime * t.y,
    z: etaPrime * t.z,
  };

  // x_tt = 0 (ruled surface)
  const xtt: Point3D = { x: 0, y: 0, z: 0 };

  const E = dot(xs, xs);
  const F = dot(xs, xt);
  const G = dot(xt, xt);
  const D = E * G - F * F;

  const crossVec = cross(xs, xt);
  const J = Math.hypot(crossVec.x, crossVec.y, crossVec.z);

  const isRegular =
    Number.isFinite(onePlusTEtaPrime) &&
    onePlusTEtaPrime > 1e-9 &&
    Number.isFinite(J) &&
    J > 1e-9 &&
    Number.isFinite(D) &&
    D > 1e-18;

  if (!isRegular) {
    return {
      s,
      t: tCoord,
      pos,
      xs,
      xt,
      xss,
      xst,
      xtt,
      normal: { x: NaN, y: NaN, z: NaN },
      E,
      F,
      G,
      D,
      e: NaN,
      f: NaN,
      g: NaN,
      K: NaN,
      H: NaN,
      absH: NaN,
      k1: NaN,
      k2: NaN,
      onePlusTEtaPrime,
      jacobian: J,
      isRegular: false,
    };
  }

  const normal: Point3D = {
    x: crossVec.x / J,
    y: crossVec.y / J,
    z: crossVec.z / J,
  };

  const e = dot(xss, normal);
  const f = dot(xst, normal);
  const g = dot(xtt, normal);

  const K = (e * g - f * f) / D;
  const H = (e * G - 2 * f * F + g * E) / (2 * D);
  const absH = Math.abs(H);
  const disc = Math.sqrt(Math.max(0, H * H - K));
  const k1 = H + disc;
  const k2 = H - disc;

  return {
    s,
    t: tCoord,
    pos,
    xs,
    xt,
    xss,
    xst,
    xtt,
    normal,
    E,
    F,
    G,
    D,
    e,
    f,
    g,
    K,
    H,
    absH,
    k1,
    k2,
    onePlusTEtaPrime,
    jacobian: J,
    isRegular: true,
  };
}

/**
 * Evaluates surface position and differential metrics at arbitrary (s, t) in [0, L] x [-w, w].
 */
export function evaluateSurfaceAtST(
  s: number,
  tCoord: number,
  integration: DevelopableIntegrationResult
): DevelopableLocalMetrics {
  const frame = evaluateFrameAtArbitraryS(s, integration);
  return evaluateSurfaceMetricsFromFrame(frame, tCoord);
}

/**
 * Scans strip regularity across all integrated grid nodes: requires |w * eta'(s)| < 1 everywhere
 * (equivalently min (1 + t * eta'(s)) > 0 across t in [-w, w]).
 */
export function evaluateStripRegularity(
  integration: DevelopableIntegrationResult
): {
  isRegular: boolean;
  maxAbsWEtaPrime: number;
  minOnePlusTEtaPrime: number;
  singularSValues: number[];
} {
  const { params, samples } = integration;
  let maxAbsWEtaPrime = 0;
  let minOnePlusTEtaPrime = Infinity;
  const singularSValues: number[] = [];

  for (const sample of samples) {
    const absWEta = params.w * Math.abs(sample.etaPrime);
    if (absWEta > maxAbsWEtaPrime) maxAbsWEtaPrime = absWEta;
    const margin = 1 - absWEta;
    if (margin < minOnePlusTEtaPrime) minOnePlusTEtaPrime = margin;
    if (margin <= 1e-9) {
      singularSValues.push(sample.s);
    }
  }

  return {
    isRegular:
      Number.isFinite(maxAbsWEtaPrime) &&
      maxAbsWEtaPrime < 1 - 1e-9 &&
      minOnePlusTEtaPrime > 1e-9 &&
      singularSValues.length === 0,
    maxAbsWEtaPrime,
    minOnePlusTEtaPrime,
    singularSValues,
  };
}

/**
 * Computes 2D Gauss-Legendre surface area integral over [0, L] x [-w, w]:
 *   A = integral_0^L integral_{-w}^w sqrt(EG - F^2) dt ds.
 * Returns NaN if regularity fails at any quadrature node.
 */
export function computeDevelopableGaussLegendreArea(
  params: DevelopableParams,
  integration: DevelopableIntegrationResult,
  order = 24
): number {
  const { nodes, weights } = getGaussLegendreRule(order);
  const halfL = 0.5 * params.L;
  const w = params.w;
  let total = 0;

  for (let i = 0; i < order; i++) {
    const s = halfL * (nodes[i] + 1);
    const ws = halfL * weights[i];
    const frame = evaluateFrameAtArbitraryS(s, integration);

    for (let j = 0; j < order; j++) {
      const tCoord = w * nodes[j];
      const wt = w * weights[j];
      const metrics = evaluateSurfaceMetricsFromFrame(frame, tCoord);
      if (!metrics.isRegular || !Number.isFinite(metrics.D) || metrics.D <= 0) {
        return NaN;
      }
      total += Math.sqrt(metrics.D) * ws * wt;
    }
  }

  return total;
}

/**
 * Diagnostic reference integral 2w * integral_0^L sqrt(1 + eta(s)^2) ds (the naive F=0 formula).
 * Shown ONLY to contrast with the true surface area A = 2wL when eta(s) != 0.
 */
export function computeRulingLengthIntegralNoF(
  params: DevelopableParams,
  order = 32
): number {
  const { nodes, weights } = getGaussLegendreRule(order);
  const halfL = 0.5 * params.L;
  let integralS = 0;
  for (let i = 0; i < order; i++) {
    const s = halfL * (nodes[i] + 1);
    const ws = halfL * weights[i];
    const prof = evaluateProfile(s, params);
    integralS += Math.sqrt(1 + prof.eta * prof.eta) * ws;
  }
  return 2 * params.w * integralS;
}

/**
 * Independent central finite-difference verification of analytical xs, xt, E, F, G
 * at a given interior point (s, t).
 */
export function verifyMetricFiniteDifferences(
  s: number,
  tCoord: number,
  integration: DevelopableIntegrationResult,
  hs = 1e-5,
  ht = 1e-5
): {
  maxDerivDiff: number;
  maxMetricDiff: number;
  isRegular: boolean;
} {
  const ana = evaluateSurfaceAtST(s, tCoord, integration);
  if (!ana.isRegular) {
    return { maxDerivDiff: NaN, maxMetricDiff: NaN, isRegular: false };
  }

  const pSp = evaluateSurfaceAtST(s + hs, tCoord, integration).pos;
  const pSm = evaluateSurfaceAtST(s - hs, tCoord, integration).pos;
  const xsFD: Point3D = {
    x: (pSp.x - pSm.x) / (2 * hs),
    y: (pSp.y - pSm.y) / (2 * hs),
    z: (pSp.z - pSm.z) / (2 * hs),
  };

  const pTp = evaluateSurfaceAtST(s, tCoord + ht, integration).pos;
  const pTm = evaluateSurfaceAtST(s, tCoord - ht, integration).pos;
  const xtFD: Point3D = {
    x: (pTp.x - pTm.x) / (2 * ht),
    y: (pTp.y - pTm.y) / (2 * ht),
    z: (pTp.z - pTm.z) / (2 * ht),
  };

  const diffXs = Math.hypot(ana.xs.x - xsFD.x, ana.xs.y - xsFD.y, ana.xs.z - xsFD.z);
  const diffXt = Math.hypot(ana.xt.x - xtFD.x, ana.xt.y - xtFD.y, ana.xt.z - xtFD.z);
  const maxDerivDiff = Math.max(diffXs, diffXt);

  const E_FD = dot(xsFD, xsFD);
  const F_FD = dot(xsFD, xtFD);
  const G_FD = dot(xtFD, xtFD);
  const maxMetricDiff = Math.max(
    Math.abs(ana.E - E_FD),
    Math.abs(ana.F - F_FD),
    Math.abs(ana.G - G_FD)
  );

  return { maxDerivDiff, maxMetricDiff, isRegular: true };
}
