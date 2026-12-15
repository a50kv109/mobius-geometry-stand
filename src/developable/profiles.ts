/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { DevelopableParams, DevelopableProfileValues } from './types';

export const SWITCHING_KAPPA_TOLERANCE = 1e-6;

/**
 * Validates continuous and discrete parameters for the developable generator.
 */
export function validateDevelopableParams(params: DevelopableParams): {
  status: 'OK' | 'INVALID_DOMAIN';
  errors: string[];
} {
  const errors: string[] = [];
  const numericFields: Array<[keyof DevelopableParams, number]> = [
    ['L', params.L],
    ['w', params.w],
    ['ns', params.ns],
    ['nt', params.nt],
    ['odeSubsteps', params.odeSubsteps],
    ['kappa0', params.kappa0],
    ['kappaAmp', params.kappaAmp],
    ['eta0', params.eta0],
    ['etaAmp', params.etaAmp],
    ['phase', params.phase],
  ];

  for (const [key, val] of numericFields) {
    if (!Number.isFinite(val)) {
      errors.push(`Parameter ${key} must be finite.`);
    }
  }

  if (params.L <= 0) errors.push('Centerline arclength L must be > 0.');
  if (params.w <= 0) errors.push('Strip half-width w must be > 0.');
  if (!Number.isInteger(params.ns) || params.ns < 16) {
    errors.push('Grid resolution ns must be an integer >= 16.');
  }
  if (!Number.isInteger(params.nt) || params.nt < 4 || params.nt % 2 !== 0) {
    errors.push('Grid resolution nt must be an even integer >= 4.');
  }
  if (!Number.isInteger(params.odeSubsteps) || params.odeSubsteps < 1) {
    errors.push('ODE substeps per interval must be an integer >= 1.');
  }

  return {
    status: errors.length === 0 ? 'OK' : 'INVALID_DOMAIN',
    errors,
  };
}

/**
 * Evaluates signed analytical curvature kappa(s), ruling slope eta(s),
 * its exact analytical derivatives eta'(s), eta''(s), and torsion tau(s) = eta(s) * kappa(s).
 * Never replaces kappa = 0 with an artificial epsilon and never divides by kappa.
 */
export function evaluateProfile(s: number, params: DevelopableParams): DevelopableProfileValues {
  const { profileId, L, kappa0, kappaAmp, eta0, etaAmp, phase } = params;
  const twoPiOverL = (2 * Math.PI) / L;
  const piOverL = Math.PI / L;

  let kappa = 0;
  let eta = 0;
  let etaPrime = 0;
  let etaDoublePrime = 0;

  switch (profileId) {
    case 'planar_circle_test': {
      kappa = twoPiOverL;
      eta = 0;
      etaPrime = 0;
      etaDoublePrime = 0;
      break;
    }
    case 'constant_helix_test': {
      kappa = kappa0;
      eta = eta0;
      etaPrime = 0;
      etaDoublePrime = 0;
      break;
    }
    case 'planar_inflection_test': {
      kappa = kappaAmp * Math.cos(piOverL * s);
      eta = 0;
      etaPrime = 0;
      etaDoublePrime = 0;
      break;
    }
    case 'inflection_switch_test': {
      const arg = twoPiOverL * s;
      kappa = kappaAmp * Math.sin(arg);
      eta = etaAmp * Math.sin(arg);
      etaPrime = etaAmp * twoPiOverL * Math.cos(arg);
      etaDoublePrime = -etaAmp * twoPiOverL * twoPiOverL * Math.sin(arg);
      break;
    }
    case 'saddle_harmonic_test':
    case 'custom_harmonic': {
      const argK = twoPiOverL * s + (profileId === 'custom_harmonic' ? phase : 0);
      const argE = twoPiOverL * s + phase;
      kappa = kappa0 + kappaAmp * Math.cos(argK);
      eta = eta0 + etaAmp * Math.sin(argE);
      etaPrime = etaAmp * twoPiOverL * Math.cos(argE);
      etaDoublePrime = -etaAmp * twoPiOverL * twoPiOverL * Math.sin(argE);
      break;
    }
  }

  const tau = eta * kappa;
  return {
    s,
    kappa,
    eta,
    etaPrime,
    etaDoublePrime,
    tau,
  };
}
