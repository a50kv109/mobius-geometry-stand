/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { MobiusParams, QuadratureEnergySummary } from '../types';
import { computeLocalMetrics } from './mobius';

interface GLRule {
  nodes: Float64Array;
  weights: Float64Array;
}

const ruleCache = new Map<number, GLRule>();

/**
 * Computes Gauss-Legendre nodes and weights on [-1, 1] for order N via Newton-Raphson.
 */
export function getGaussLegendreRule(n: number): GLRule {
  const cached = ruleCache.get(n);
  if (cached) return cached;

  const nodes = new Float64Array(n);
  const weights = new Float64Array(n);
  const m = Math.floor((n + 1) / 2);

  for (let i = 0; i < m; i++) {
    let z = Math.cos((Math.PI * (i + 0.75)) / (n + 0.5));
    let pp = 0;

    for (let iter = 0; iter < 30; iter++) {
      let p1 = 1.0;
      let p2 = 0.0;
      for (let j = 1; j <= n; j++) {
        const p3 = p2;
        p2 = p1;
        p1 = ((2 * j - 1) * z * p2 - (j - 1) * p3) / j;
      }
      pp = (n * (z * p1 - p2)) / (z * z - 1.0);
      const z1 = z;
      z = z1 - p1 / pp;
      if (Math.abs(z - z1) <= 1e-15) break;
    }

    nodes[i] = -z;
    nodes[n - 1 - i] = z;
    const w = 2.0 / ((1.0 - z * z) * pp * pp);
    weights[i] = w;
    weights[n - 1 - i] = w;
  }

  const rule = { nodes, weights };
  ruleCache.set(n, rule);
  return rule;
}

/**
 * Computes surface area of the Möbius strip over [0, 2pi] x [-1, 1]
 * using N x N tensor-product Gauss-Legendre quadrature (default 32 x 32).
 * Returns NaN if regularity is lost at any quadrature node (never silently skips).
 */
export function computeGaussLegendreArea(params: MobiusParams, order = 32): number {
  const { nodes, weights } = getGaussLegendreRule(order);
  let total = 0;

  for (let i = 0; i < order; i++) {
    const u = Math.PI * (nodes[i] + 1.0);
    const wu = Math.PI * weights[i];
    for (let j = 0; j < order; j++) {
      const v = nodes[j];
      const wv = weights[j];
      const m = computeLocalMetrics(u, v, params);
      if (!m.isRegular || !Number.isFinite(m.jacobian)) {
        return NaN;
      }
      total += m.jacobian * wu * wv;
    }
  }

  return total;
}

function integrateBendingEnergyOrder(
  params: MobiusParams,
  order: number
): { value: number; isRegular: boolean; diagnosticError?: string } {
  const { nodes, weights } = getGaussLegendreRule(order);
  let total = 0;

  for (let i = 0; i < order; i++) {
    const u = Math.PI * (nodes[i] + 1.0);
    const wu = Math.PI * weights[i];
    for (let j = 0; j < order; j++) {
      const v = nodes[j];
      const wv = weights[j];
      const m = computeLocalMetrics(u, v, params);
      if (
        !m.isRegular ||
        !Number.isFinite(m.k1) ||
        !Number.isFinite(m.k2) ||
        !Number.isFinite(m.jacobian)
      ) {
        return {
          value: NaN,
          isRegular: false,
          diagnosticError: `Regularity lost during ${order}x${order} GL bending quadrature at (u=${u.toFixed(4)}, v=${v.toFixed(4)}).`,
        };
      }
      total += (m.k1 * m.k1 + m.k2 * m.k2) * m.jacobian * wu * wv;
    }
  }

  return { value: total, isRegular: true };
}

/**
 * Computes total bending energy E_bend = integral (k1^2 + k2^2) J du dv
 * using 16, 32, and 64-order Gauss-Legendre quadrature to verify numerical convergence (PATCH-04).
 */
export function computeGaussLegendreBendingEnergy(
  params: MobiusParams,
  convergenceTol = 1e-8
): QuadratureEnergySummary {
  const r16 = integrateBendingEnergyOrder(params, 16);
  if (!r16.isRegular) {
    return {
      value: NaN,
      order16: NaN,
      order32: NaN,
      order64: NaN,
      diff16to32: NaN,
      diff32to64: NaN,
      converged: false,
      isRegular: false,
      epistemicTag: 'OPEN-QUESTION',
      diagnosticError: r16.diagnosticError,
    };
  }

  const r32 = integrateBendingEnergyOrder(params, 32);
  if (!r32.isRegular) {
    return {
      value: NaN,
      order16: r16.value,
      order32: NaN,
      order64: NaN,
      diff16to32: NaN,
      diff32to64: NaN,
      converged: false,
      isRegular: false,
      epistemicTag: 'OPEN-QUESTION',
      diagnosticError: r32.diagnosticError,
    };
  }

  const r64 = integrateBendingEnergyOrder(params, 64);
  if (!r64.isRegular) {
    return {
      value: NaN,
      order16: r16.value,
      order32: r32.value,
      order64: NaN,
      diff16to32: Math.abs(r32.value - r16.value) / Math.max(1, Math.abs(r32.value)),
      diff32to64: NaN,
      converged: false,
      isRegular: false,
      epistemicTag: 'OPEN-QUESTION',
      diagnosticError: r64.diagnosticError,
    };
  }

  const diff16to32 = Math.abs(r32.value - r16.value) / Math.max(1, Math.abs(r32.value));
  const diff32to64 = Math.abs(r64.value - r32.value) / Math.max(1, Math.abs(r64.value));
  const converged = Number.isFinite(diff32to64) && diff32to64 <= convergenceTol;

  return {
    value: r64.value,
    order16: r16.value,
    order32: r32.value,
    order64: r64.value,
    diff16to32,
    diff32to64,
    converged,
    isRegular: true,
    epistemicTag: converged ? 'VERIFIED-NUM' : 'OPEN-QUESTION',
    diagnosticError: converged
      ? undefined
      : `GL bending energy difference 32->64 (${diff32to64.toExponential(3)}) exceeds ${convergenceTol.toExponential(1)}.`,
  };
}

/**
 * Independent 3rd method for surface area over [0, 2pi] x [-1, 1]:
 * 2D Composite Simpson quadrature using evenly spaced nodes (not Gauss-Legendre).
 * Requires even subinterval counts (defaults to nuSteps=128, nvSteps=32).
 */
export function computeSimpsonArea(
  params: MobiusParams,
  nuSteps = 128,
  nvSteps = 32
): number {
  const Nu = nuSteps % 2 === 0 ? Math.max(4, nuSteps) : nuSteps + 1;
  const Nv = nvSteps % 2 === 0 ? Math.max(4, nvSteps) : nvSteps + 1;
  const hu = (2 * Math.PI) / Nu;
  const hv = 2.0 / Nv;
  let total = 0;

  for (let i = 0; i <= Nu; i++) {
    const wu = i === 0 || i === Nu ? 1 : i % 2 === 1 ? 4 : 2;
    const u = i * hu;
    for (let j = 0; j <= Nv; j++) {
      const wv = j === 0 || j === Nv ? 1 : j % 2 === 1 ? 4 : 2;
      const v = -1 + j * hv;
      const m = computeLocalMetrics(u, v, params);
      if (!m.isRegular || !Number.isFinite(m.jacobian)) {
        return NaN;
      }
      total += wu * wv * m.jacobian;
    }
  }

  return total * (hu / 3) * (hv / 3);
}

/**
 * Reference area for NT-05: R=2.0, W=0.8, n=1, scale=(1,1,1), twistOffset=0
 * Verified analytically via O(eps^8) series and 32x32 Gauss-Legendre quadrature.
 */
export const NT05_REFERENCE_AREA = 10.070029830996873;
