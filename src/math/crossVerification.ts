/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * INDEPENDENT CROSS-VERIFICATION BRIDGE (R2.1 B1)
 *
 * Bridges the analytical parametric core (mobius.ts) and the completely independent
 * discrete triangle mesh engine (discreteGeometry.ts), measuring L2/Linf curvature discrepancies
 * and Mismatch Principle alignment M_dist = 1 - |<H_disc, n_ana>| / ||H_disc|| across interior vertices.
 */

import {
  DiscreteMeshGeometrySummary,
  DiscreteVsAnalyticalComparison,
  MobiusParams,
} from '../types';
import { computeDiscreteMeshGeometry } from './discreteGeometry';
import {
  computeLocalMetrics,
  evaluateMobiusPosition,
  getCharacteristicLength,
  validateInputs,
} from './mobius';
import { computeGaussLegendreArea } from './quadrature';
import {
  buildQuotientMeshForTopology,
  validateGridParams,
} from './topology';
import { createSurfaceTopologySpec } from './topologyMode';

export interface CrossVerificationBundle {
  discrete: DiscreteMeshGeometrySummary;
  comparison: DiscreteVsAnalyticalComparison;
}

function emptyComparison(nu: number, nv: number): DiscreteVsAnalyticalComparison {
  return {
    gridNu: nu,
    gridNv: nv,
    interiorVerticesCompared: 0,
    areaRelativeDiff: NaN,
    l2ErrorK: NaN,
    maxErrorK: NaN,
    l2ErrorAbsH: NaN,
    maxErrorAbsH: NaN,
    meanVectorMismatch: NaN,
    maxVectorMismatch: NaN,
    mismatchedSamplesCount: 0,
    epistemicTag: 'OPEN-QUESTION',
  };
}

export function crossVerifyDiscreteVsAnalytical(
  params: MobiusParams,
  quadratureArea?: number
): CrossVerificationBundle {
  const nu = params.nu;
  const nv = params.nv;
  const inputOk = validateInputs(params).status === 'OK';
  const gridOk = validateGridParams(params).status === 'OK';

  if (!inputOk || !gridOk) {
    return {
      discrete: {
        verticesCount: 0,
        interiorVerticesCount: 0,
        boundaryVerticesCount: 0,
        facesCount: 0,
        totalDiscreteArea: NaN,
        gaussBonnetTotalSum: NaN,
        gaussBonnetInteriorSum: NaN,
        gaussBonnetBoundarySum: NaN,
        gaussBonnetExpected2PiChi: NaN,
        gaussBonnetResidual: NaN,
        sampledMinDiscreteK: NaN,
        sampledMaxDiscreteK: NaN,
        sampledMinDiscreteAbsH: NaN,
        sampledMaxDiscreteAbsH: NaN,
        interiorDiscreteBendingEnergy: NaN,
        isValid: false,
        diagnosticError: !inputOk
          ? 'Invalid domain parameters for discrete cross-verification.'
          : 'Invalid discrete grid parameters (require nu >= 16 and even nv >= 4).',
      },
      comparison: emptyComparison(nu, nv),
    };
  }

  const topology = createSurfaceTopologySpec(params.n, params.topologyMode);
  const quotient = buildQuotientMeshForTopology(nu, nv, topology);
  const stride = nv + 1;
  const canonicalCount = quotient.vertexCount;
  // Use full IEEE-754 Float64 coordinates so fine-grid curvature/area checks avoid WebGL Float32 rounding noise
  const canonicalPositions = new Float64Array(canonicalCount * 3);
  const anaCache = new Array<ReturnType<typeof computeLocalMetrics>>(canonicalCount);
  let allRegular = true;

  for (let i = 0; i < nu; i++) {
    const u = (i / nu) * 2 * Math.PI;
    for (let j = 0; j <= nv; j++) {
      const v = -1 + (j / nv) * 2;
      const cIdx = i * stride + j;
      const pos = evaluateMobiusPosition(u, v, params);
      canonicalPositions[cIdx * 3] = pos.x;
      canonicalPositions[cIdx * 3 + 1] = pos.y;
      canonicalPositions[cIdx * 3 + 2] = pos.z;

      const ana = computeLocalMetrics(u, v, params);
      anaCache[cIdx] = ana;
      if (!ana.isRegular) {
        allRegular = false;
      }
    }
  }

  const discreteFields = computeDiscreteMeshGeometry(canonicalPositions, quotient.faces);
  const discSummary = discreteFields.summary;
  const L_char = getCharacteristicLength(params);

  if (!discSummary.isValid || !allRegular) {
    return {
      discrete: discSummary,
      comparison: emptyComparison(nu, nv),
    };
  }

  let totalInteriorArea = 0;
  let sqErrKSum = 0;
  let sqErrAbsHSum = 0;
  let maxErrorK = 0;
  let maxErrorAbsH = 0;
  let interiorVerticesCompared = 0;

  // Mismatch Principle accumulators (comparing H_disc direction vs +/- n_ana)
  let mismatchWeightedSum = 0;
  let mismatchAreaSum = 0;
  let maxVectorMismatch = 0;
  let mismatchedSamplesCount = 0;

  const hThreshold = 1e-3 / L_char;

  for (let cIdx = 0; cIdx < canonicalCount; cIdx++) {
    if (discreteFields.isBoundary[cIdx] === 1) continue;
    const areaV = discreteFields.mixedArea[cIdx];
    const kDisc = discreteFields.gaussianCurvature[cIdx];
    const absHDisc = discreteFields.absMeanCurvature[cIdx];
    if (!Number.isFinite(kDisc) || !Number.isFinite(absHDisc) || !(areaV > 0)) continue;

    const ana = anaCache[cIdx];
    if (!ana.isRegular) continue;

    interiorVerticesCompared++;
    totalInteriorArea += areaV;

    const errK = Math.abs(kDisc - ana.K);
    const errAbsH = Math.abs(absHDisc - ana.absH);

    sqErrKSum += areaV * errK * errK;
    sqErrAbsHSum += areaV * errAbsH * errAbsH;
    if (errK > maxErrorK) maxErrorK = errK;
    if (errAbsH > maxErrorAbsH) maxErrorAbsH = errAbsH;

    // Direction comparison only where |H| is cleanly non-zero (away from inflection points)
    const hx = discreteFields.meanCurvatureNormal[cIdx * 3];
    const hy = discreteFields.meanCurvatureNormal[cIdx * 3 + 1];
    const hz = discreteFields.meanCurvatureNormal[cIdx * 3 + 2];
    const hNorm = Math.hypot(hx, hy, hz);
    if (ana.absH > hThreshold && hNorm > 1e-8 / L_char) {
      const cosAbs = Math.min(
        1,
        Math.abs(hx * ana.normal.x + hy * ana.normal.y + hz * ana.normal.z) / hNorm
      );
      const mDist = 1.0 - cosAbs;
      mismatchWeightedSum += areaV * mDist;
      mismatchAreaSum += areaV;
      if (mDist > maxVectorMismatch) maxVectorMismatch = mDist;
      mismatchedSamplesCount++;
    }
  }

  const l2ErrorK = totalInteriorArea > 0 ? Math.sqrt(sqErrKSum / totalInteriorArea) : NaN;
  const l2ErrorAbsH = totalInteriorArea > 0 ? Math.sqrt(sqErrAbsHSum / totalInteriorArea) : NaN;
  const meanVectorMismatch = mismatchAreaSum > 0 ? mismatchWeightedSum / mismatchAreaSum : 0;

  const refArea =
    quadratureArea !== undefined && Number.isFinite(quadratureArea) && quadratureArea > 0
      ? quadratureArea
      : computeGaussLegendreArea(params, 32);
  const areaRelativeDiff =
    Number.isFinite(refArea) && refArea > 0
      ? Math.abs(discSummary.totalDiscreteArea - refArea) / refArea
      : NaN;

  return {
    discrete: discSummary,
    comparison: {
      gridNu: nu,
      gridNv: nv,
      interiorVerticesCompared,
      areaRelativeDiff,
      l2ErrorK,
      maxErrorK,
      l2ErrorAbsH,
      maxErrorAbsH,
      meanVectorMismatch,
      maxVectorMismatch,
      mismatchedSamplesCount,
      epistemicTag:
        interiorVerticesCompared > 0 && Number.isFinite(l2ErrorK) ? 'VERIFIED-NUM' : 'OPEN-QUESTION',
    },
  };
}
