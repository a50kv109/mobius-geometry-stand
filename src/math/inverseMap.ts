/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { MobiusParams, Point2D, Point3D, PreimageSearchStatus } from '../types';
import { evaluateMobiusDerivatives, evaluateMobiusPosition, getCharacteristicLength } from './mobius';
import { createSurfaceTopologySpec } from './topologyMode';

export interface InverseProjectionResult {
  point2D: Point2D;
  point3D: Point3D;
  residual: number;
  iterations: number;
  converged: boolean;
  solverFailed: boolean;
  seamWraps: number;
}

export interface PreimageSearchResult {
  candidates: InverseProjectionResult[];
  status: PreimageSearchStatus;
  seedsEvaluated: number;
  solverFailures: number;
  isExhaustiveProof: false;
  note: string;
}

/**
 * Wraps (u, v) across the topology-specific seam
 * so that u stays strictly inside [0, 2pi) and v stays clamped to [-1, 1].
 */
export function wrapSurfaceDomain(u: number, v: number, n = 1): { u: number; v: number; wraps: number } {
  let uWrapped = u;
  let vWrapped = v;
  let wraps = 0;
  const twoPi = 2 * Math.PI;
  const topology = createSurfaceTopologySpec(n);

  while (uWrapped < 0) {
    uWrapped += twoPi;
    vWrapped = topology.mapV(vWrapped);
    wraps++;
  }
  while (uWrapped >= twoPi) {
    uWrapped -= twoPi;
    vWrapped = topology.mapV(vWrapped);
    wraps++;
  }

  vWrapped = Math.max(-1, Math.min(1, vWrapped));
  return { u: uWrapped, v: vWrapped, wraps };
}

/**
 * Legacy alias retained for existing callers.
 */
export function wrapMobiusDomain(u: number, v: number, n = 1): { u: number; v: number; wraps: number } {
  return wrapSurfaceDomain(u, v, n);
}

/**
 * Level 2 Local Sheet Newton-Gauss Solver (Errata 6):
 * Given a 3D target point p and an initial seed (uInit, vInit), refines (u, v)
 * to minimize ||r(u, v) - p||_2^2 using damped Newton-Gauss with antiperiodic seam wrapping.
 */
export function solveLocalInverseMap(
  target: Point3D,
  seed: Point2D,
  params: MobiusParams,
  maxIterations = 25
): InverseProjectionResult {
  let { u, v } = wrapSurfaceDomain(seed.u, seed.v, params.n);
  let totalWraps = 0;
  const L_char = getCharacteristicLength(params);
  const convergenceTol = 1e-12 * L_char;

  let iter = 0;
  let residual = Infinity;

  for (iter = 0; iter < maxIterations; iter++) {
    const { p0, ru, rv } = evaluateMobiusDerivatives(u, v, params);
    const dx = p0.x - target.x;
    const dy = p0.y - target.y;
    const dz = p0.z - target.z;

    residual = Math.hypot(dx, dy, dz);
    if (
      !Number.isFinite(p0.x) ||
      !Number.isFinite(p0.y) ||
      !Number.isFinite(p0.z) ||
      !Number.isFinite(residual)
    ) {
      return {
        point2D: { u, v },
        point3D: p0,
        residual: NaN,
        iterations: iter,
        converged: false,
        solverFailed: true,
        seamWraps: totalWraps,
      };
    }

    if (residual <= convergenceTol) {
      return {
        point2D: { u, v },
        point3D: p0,
        residual,
        iterations: iter,
        converged: true,
        solverFailed: false,
        seamWraps: totalWraps,
      };
    }

    // Normal equations J^T J [du, dv]^T = -J^T (r - p)
    const E = ru.x * ru.x + ru.y * ru.y + ru.z * ru.z;
    const F = ru.x * rv.x + ru.y * rv.y + ru.z * rv.z;
    const G = rv.x * rv.x + rv.y * rv.y + rv.z * rv.z;

    const rhsU = -(ru.x * dx + ru.y * dy + ru.z * dz);
    const rhsV = -(rv.x * dx + rv.y * dy + rv.z * dz);

    const det = E * G - F * F;
    if (!Number.isFinite(det) || Math.abs(det) < 1e-24 * L_char * L_char) {
      return {
        point2D: { u, v },
        point3D: p0,
        residual,
        iterations: iter,
        converged: false,
        solverFailed: true,
        seamWraps: totalWraps,
      };
    }

    const du = (G * rhsU - F * rhsV) / det;
    const dv = (E * rhsV - F * rhsU) / det;

    // Line search damping to guarantee monotonic residual reduction
    let alpha = 1.0;
    let nextU = u;
    let nextV = v;
    let nextWraps = 0;
    let accepted = false;

    for (let ls = 0; ls < 8; ls++) {
      const wrapped = wrapSurfaceDomain(u + alpha * du, v + alpha * dv, params.n);
      const candPos = evaluateMobiusPosition(wrapped.u, wrapped.v, params);
      const candRes = Math.hypot(
        candPos.x - target.x,
        candPos.y - target.y,
        candPos.z - target.z
      );
      if (candRes <= residual + 1e-15 * L_char) {
        nextU = wrapped.u;
        nextV = wrapped.v;
        nextWraps = wrapped.wraps;
        accepted = true;
        break;
      }
      alpha *= 0.5;
    }

    if (!accepted) break;

    u = nextU;
    v = nextV;
    totalWraps += nextWraps;

    if (Math.hypot(alpha * du, alpha * dv) < 1e-14) {
      const finalPos = evaluateMobiusPosition(u, v, params);
      residual = Math.hypot(finalPos.x - target.x, finalPos.y - target.y, finalPos.z - target.z);
      return {
        point2D: { u, v },
        point3D: finalPos,
        residual,
        iterations: iter + 1,
        converged: residual <= convergenceTol * 100,
        solverFailed: false,
        seamWraps: totalWraps,
      };
    }
  }

  const finalPos = evaluateMobiusPosition(u, v, params);
  residual = Math.hypot(finalPos.x - target.x, finalPos.y - target.y, finalPos.z - target.z);
  return {
    point2D: { u, v },
    point3D: finalPos,
    residual,
    iterations: iter,
    converged: residual <= convergenceTol * 100,
    solverFailed: !Number.isFinite(residual),
    seamWraps: totalWraps,
  };
}

/**
 * Level 1 Heuristic Preimage Candidate Search (PATCH-06):
 * Searches across a finite seed grid (uSeeds x vSeeds) using the local Newton-Gauss solver.
 * IMPORTANT: This is a heuristic search, NOT an exhaustive mathematical proof of all preimages.
 * Failure to find a candidate does NOT prove that no other preimage exists in [0, 2pi) x [-1, 1].
 */
export function findPreimageSet(
  target: Point3D,
  params: MobiusParams,
  uSeeds = 16,
  vSeeds = 5
): PreimageSearchResult {
  const L_char = getCharacteristicLength(params);
  const hitTol = 1e-8 * L_char;
  const distinctRoots: InverseProjectionResult[] = [];
  const seedsEvaluated = Math.max(0, uSeeds) * Math.max(0, vSeeds);
  let solverFailures = 0;
  const topology = createSurfaceTopologySpec(params.n);

  for (let i = 0; i < uSeeds; i++) {
    const uSeed = ((i + 0.5) / uSeeds) * 2 * Math.PI;
    for (let j = 0; j < vSeeds; j++) {
      const vSeed = -0.8 + (1.6 * j) / Math.max(1, vSeeds - 1);
      const res = solveLocalInverseMap(target, { u: uSeed, v: vSeed }, params, 25);
      if (res.solverFailed || !Number.isFinite(res.residual)) {
        solverFailures++;
        continue;
      }
      if (res.residual > hitTol) continue;

      const isDuplicate = distinctRoots.some((existing) => {
        const directDist = Math.hypot(
          existing.point2D.u - res.point2D.u,
          existing.point2D.v - res.point2D.v
        );
        if (directDist < 1e-4) return true;

        const seamDist1 = Math.hypot(
          existing.point2D.u - (res.point2D.u + 2 * Math.PI),
          existing.point2D.v - topology.mapV(res.point2D.v)
        );
        const seamDist2 = Math.hypot(
          existing.point2D.u + 2 * Math.PI - res.point2D.u,
          existing.point2D.v - topology.mapV(res.point2D.v)
        );
        return seamDist1 < 1e-4 || seamDist2 < 1e-4;
      });

      if (!isDuplicate) {
        distinctRoots.push(res);
      }
    }
  }

  let status: PreimageSearchStatus;
  let note: string;

  if (seedsEvaluated === 0 || (distinctRoots.length === 0 && solverFailures === seedsEvaluated)) {
    status = 'SOLVER_FAILURE';
    note = 'All local Newton-Gauss seeds failed or no seeds were evaluated.';
  } else if (distinctRoots.length > 0 && solverFailures > 0) {
    status = 'SEARCH_INCOMPLETE';
    note = `Found ${distinctRoots.length} candidate(s), but ${solverFailures}/${seedsEvaluated} seeds encountered solver failure; additional preimages may exist.`;
  } else if (distinctRoots.length > 0) {
    status = 'FOUND_CANDIDATES';
    note = `Heuristic ${uSeeds}x${vSeeds} seed search found ${distinctRoots.length} candidate(s); does NOT prove absence of other sheets.`;
  } else if (solverFailures > 0) {
    status = 'SEARCH_INCOMPLETE';
    note = `No candidate converged within tolerance and ${solverFailures}/${seedsEvaluated} seeds failed; does NOT prove non-existence.`;
  } else {
    status = 'NO_CANDIDATE_FOUND';
    note = `No candidate matched from ${seedsEvaluated} heuristic seeds; does NOT prove absence of other preimages.`;
  }

  return {
    candidates: distinctRoots,
    status,
    seedsEvaluated,
    solverFailures,
    isExhaustiveProof: false,
    note,
  };
}
