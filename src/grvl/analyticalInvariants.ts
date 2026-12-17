/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { MobiusParams } from '../types';
import {
  computeLocalMetrics,
  getCharacteristicLength,
  validateInputs,
} from '../math/mobius';
import type { GrvlCheckResult, GrvlSuiteOptions } from './types';

function isIsotropicScaling(params: MobiusParams): boolean {
  return (
    Math.abs(params.scaleX - params.scaleY) <= 1e-12 &&
    Math.abs(params.scaleY - params.scaleZ) <= 1e-12
  );
}

/**
 * Group 1: Analytical Invariants (GRVL-AI-01 .. GRVL-AI-04)
 *
 * Evaluates R2.1 canonical analytical properties strictly as an external validation layer
 * without modifying src/math/*.
 */
export function runAnalyticalInvariantChecks(
  params: MobiusParams,
  options: GrvlSuiteOptions = {}
): GrvlCheckResult[] {
  const results: GrvlCheckResult[] = [];
  const nuSamples = Math.max(12, options.analyticalNu ?? 36);
  const nvSamples = Math.max(5, options.analyticalNv ?? 17);
  const invTol = options.analyticalTolerance ?? 1e-11;
  const inputValidation = validateInputs(params);
  const inputSnapshot = {
    R: params.R,
    W: params.W,
    n: params.n,
    scaleX: params.scaleX,
    scaleY: params.scaleY,
    scaleZ: params.scaleZ,
    twistOffset: params.twistOffset,
    controlGrid: `${nuSamples}x${nvSamples}`,
  };

  if (inputValidation.status !== 'OK') {
    const reason = `Invalid continuous domain: ${inputValidation.errors.join(' ')}`;
    for (const [checkId, title] of [
      ['GRVL-AI-01', 'Gaussian Curvature Strict Negativity (K < 0)'],
      ['GRVL-AI-02', 'Regularity, Finiteness & Non-Zero Metric Fields'],
      ['GRVL-AI-03', 'Analytical Differential & Ruled-Surface Invariants'],
      ['GRVL-AI-04', 'Centerline Closed-Form Curvatures K(u,0), H(u,0)'],
    ] as const) {
      results.push({
        checkId,
        group: 'ANALYTICAL_INVARIANTS',
        title,
        inputParams: inputSnapshot,
        computationMethod: 'mobius.validateInputs -> mobius.computeLocalMetrics',
        expected: 'Valid continuous domain (R>0, W>0, scales>0, positive odd n)',
        actual: reason,
        residual: inputValidation.errors.length,
        tolerance: 0,
        status: 'FAIL',
        epistemicStatus: 'ENGINEERING-CHECK',
        evidenceCategory: 'ENGINEERING_REGRESSION',
        methodOrigin: {
          sourceModules: ['src/math/mobius.ts'],
          sourceSymbols: ['validateInputs'],
          representationOrigins: ['ANALYTICAL'],
          referenceModules: [],
          referenceSymbols: [],
          sharedDependencies: ['MobiusParams'],
          isSelfConsistentOnly: true,
        },
        independenceLevel: 'NONE_SELF_CONSISTENCY',
        isIndependentConfirmation: false,
        domainOfValidity: 'Positive finite continuous domain of R2.1',
        notes: [reason],
      });
    }
    return results;
  }

  const L_char = getCharacteristicLength(params);
  const regThreshold = 1e-14 * L_char * L_char;
  const w = params.W / 2;
  const k = params.n / 2;
  const scaleDet = params.scaleX * params.scaleY * params.scaleZ;
  const ruledTripleCoeff = w * w * k * params.R * scaleDet;

  let totalPoints = 0;
  let nonNegativeKCount = 0;
  let invalidFieldCount = 0;
  let irregularCount = 0;
  let minK = Infinity;
  let maxK = -Infinity;
  let minJacobian = Infinity;
  let minD = Infinity;
  let maxNormalLenErr = 0;
  let maxOrthoErr = 0;
  let maxRuledGErr = 0;
  let maxLagrangeDetErr = 0;
  let maxVietaSumErr = 0;
  let maxVietaProdErr = 0;
  let maxClosedFormRuledKErr = 0;

  for (let i = 0; i < nuSamples; i++) {
    const u = (i / nuSamples) * 2 * Math.PI;
    for (let j = 0; j < nvSamples; j++) {
      const v = -1 + (2 * j) / (nvSamples - 1);
      totalPoints++;
      const m = computeLocalMetrics(u, v, params);

      if (!m.isRegular) {
        irregularCount++;
        invalidFieldCount++;
        continue;
      }

      if (m.jacobian < minJacobian) minJacobian = m.jacobian;
      if (m.D < minD) minD = m.D;

      const fieldsFinite =
        Number.isFinite(m.K) &&
        Number.isFinite(m.H) &&
        Number.isFinite(m.absH) &&
        Number.isFinite(m.k1) &&
        Number.isFinite(m.k2) &&
        Number.isFinite(m.E) &&
        Number.isFinite(m.F) &&
        Number.isFinite(m.G) &&
        Number.isFinite(m.e) &&
        Number.isFinite(m.f) &&
        Number.isFinite(m.g) &&
        Number.isFinite(m.D) &&
        Number.isFinite(m.jacobian) &&
        Number.isFinite(m.normal.x) &&
        Number.isFinite(m.normal.y) &&
        Number.isFinite(m.normal.z);

      const strictlyNonZeroCore =
        m.jacobian > regThreshold &&
        m.D > regThreshold * regThreshold &&
        m.E > 0 &&
        m.G > 0 &&
        Math.abs(m.f) > 0 &&
        m.K !== 0;

      if (!fieldsFinite || !strictlyNonZeroCore) {
        invalidFieldCount++;
      }

      if (!Number.isFinite(m.K) || m.K >= 0) {
        nonNegativeKCount++;
      } else {
        if (m.K < minK) minK = m.K;
        if (m.K > maxK) maxK = m.K;
      }

      const nLen = Math.hypot(m.normal.x, m.normal.y, m.normal.z);
      maxNormalLenErr = Math.max(maxNormalLenErr, Math.abs(nLen - 1.0));

      const orthoU =
        Math.abs(m.normal.x * m.ru.x + m.normal.y * m.ru.y + m.normal.z * m.ru.z) / L_char;
      const orthoV =
        Math.abs(m.normal.x * m.rv.x + m.normal.y * m.rv.y + m.normal.z * m.rv.z) / L_char;
      maxOrthoErr = Math.max(maxOrthoErr, orthoU, orthoV);

      maxRuledGErr = Math.max(maxRuledGErr, Math.abs(m.g));

      const lagrangeErr = Math.abs(m.jacobian * m.jacobian - m.D) / Math.max(1, m.D);
      maxLagrangeDetErr = Math.max(maxLagrangeDetErr, lagrangeErr);

      const vietaSum = Math.abs(m.k1 + m.k2 - 2 * m.H) * L_char;
      const vietaProd = Math.abs(m.k1 * m.k2 - m.K) * L_char * L_char;
      maxVietaSumErr = Math.max(maxVietaSumErr, vietaSum);
      maxVietaProdErr = Math.max(maxVietaProdErr, vietaProd);

      // Exact algebraic identity for the R2.1 ruled Möbius surface:
      // det(r_uv, r_u, r_v) = ± w^2 * k * R * (scaleX * scaleY * scaleZ), g = 0 => K = -(ruledTripleCoeff / D)^2
      const expectedRuledK = -(ruledTripleCoeff * ruledTripleCoeff) / (m.D * m.D);
      const ruledKRelErr =
        Math.abs(m.K - expectedRuledK) / Math.max(1e-15, Math.abs(expectedRuledK));
      maxClosedFormRuledKErr = Math.max(maxClosedFormRuledKErr, ruledKRelErr);
    }
  }

  // GRVL-AI-01: K < 0 everywhere in regular control domain
  const ai01Pass = irregularCount === 0 && nonNegativeKCount === 0 && maxK < 0;
  const ai01Residual = nonNegativeKCount === 0 && irregularCount === 0 ? 0 : Math.max(0, maxK) + nonNegativeKCount + irregularCount;
  results.push({
    checkId: 'GRVL-AI-01',
    group: 'ANALYTICAL_INVARIANTS',
    title: 'Gaussian Curvature Strict Negativity (K < 0)',
    inputParams: inputSnapshot,
    computationMethod: `mobius.computeLocalMetrics across ${totalPoints} regular control points (u in [0, 2pi), v in [-1, 1])`,
    expected: 'K(u, v) < 0 strictly at all regular R2.1 control points (ruled surface theorem: g=0, f != 0)',
    actual:
      irregularCount === 0 && Number.isFinite(maxK)
        ? `K in [${minK.toExponential(4)}, ${maxK.toExponential(4)}] across ${totalPoints} points (violations: ${nonNegativeKCount})`
        : `irregular=${irregularCount}, nonNegativeK=${nonNegativeKCount}`,
    residual: ai01Residual,
    tolerance: 0,
    status: ai01Pass ? 'PASS' : 'FAIL',
    epistemicStatus: ai01Pass ? 'PROVEN' : 'ENGINEERING-CHECK',
    evidenceCategory: 'MATHEMATICALLY_PROVEN',
    methodOrigin: {
      sourceModules: ['src/math/mobius.ts'],
      sourceSymbols: ['computeLocalMetrics', 'evaluateMobiusDerivatives'],
      representationOrigins: ['ANALYTICAL'],
      referenceModules: [],
      referenceSymbols: [],
      sharedDependencies: ['MobiusParams', 'src/math/mobius.ts'],
      isSelfConsistentOnly: true,
    },
    independenceLevel: 'NONE_SELF_CONSISTENCY',
    isIndependentConfirmation: false,
    domainOfValidity:
      'Regular domain of R2.1 ruled Möbius parameterization (R>0, W>0, positive scales, odd n>=1). Prevents Grok Experiment #1 sign-change error.',
    notes: [
      'Analytically g = <r_vv, n> = 0 and <r_uv, r_u x r_v> = ±(w^2 * k * R * scaleX * scaleY * scaleZ) != 0, forcing K = -f^2/D < 0.',
      'Evaluation checks the R2.1 implementation itself (self-consistency, not external independent confirmation).',
    ],
  });

  // GRVL-AI-02: Regularity, finiteness, and absence of spurious zeros
  const ai02Residual = invalidFieldCount + irregularCount + (maxNormalLenErr > invTol ? maxNormalLenErr : 0);
  const ai02Pass = invalidFieldCount === 0 && irregularCount === 0 && maxNormalLenErr <= invTol;
  results.push({
    checkId: 'GRVL-AI-02',
    group: 'ANALYTICAL_INVARIANTS',
    title: 'Regularity, Finiteness & Non-Zero Metric Fields',
    inputParams: inputSnapshot,
    computationMethod: `mobius.computeLocalMetrics field audit over ${totalPoints} points (J, D, E, G, f, K, H, k1, k2, ||n||)`,
    expected: `0 irregular points, 0 NaN/Inf/spurious-zero core fields (J, D, E, G, f, K), ||n|| - 1 <= ${invTol.toExponential(1)}`,
    actual: `irregular=${irregularCount}, invalidFields=${invalidFieldCount}, minJ=${minJacobian.toExponential(3)}, minD=${minD.toExponential(3)}, max|||n||-1|=${maxNormalLenErr.toExponential(2)}`,
    residual: ai02Residual,
    tolerance: invTol,
    status: ai02Pass ? 'PASS' : 'FAIL',
    epistemicStatus: ai02Pass ? 'PROVEN' : 'ENGINEERING-CHECK',
    evidenceCategory: 'MATHEMATICALLY_PROVEN',
    methodOrigin: {
      sourceModules: ['src/math/mobius.ts'],
      sourceSymbols: ['computeLocalMetrics'],
      representationOrigins: ['ANALYTICAL'],
      referenceModules: [],
      referenceSymbols: [],
      sharedDependencies: ['MobiusParams', 'src/math/mobius.ts'],
      isSelfConsistentOnly: true,
    },
    independenceLevel: 'NONE_SELF_CONSISTENCY',
    isIndependentConfirmation: false,
    domainOfValidity: 'Regular domain of R2.1; signed mean curvature H is permitted to vanish at inflection points (e.g. u=0, v=0) while remaining finite.',
    notes: [
      'Checks that no NaN, Infinity, or silent fallback normal appears across the control grid.',
    ],
  });

  // GRVL-AI-03: Analytical differential & ruled-surface invariants with explicit tolerance
  const ai03MaxResidual = Math.max(
    maxNormalLenErr,
    maxOrthoErr,
    maxRuledGErr,
    maxLagrangeDetErr,
    maxVietaSumErr,
    maxVietaProdErr,
    maxClosedFormRuledKErr
  );
  const ai03Pass = irregularCount === 0 && Number.isFinite(ai03MaxResidual) && ai03MaxResidual <= invTol;
  results.push({
    checkId: 'GRVL-AI-03',
    group: 'ANALYTICAL_INVARIANTS',
    title: 'Analytical Differential & Ruled-Surface Invariants',
    inputParams: inputSnapshot,
    computationMethod:
      'Internal differential invariant audit (g=0, J^2=EG-F^2, n·r_u=n·r_v=0, k1+k2=2H, k1*k2=K, K=-(w^2 k R detS / D)^2)',
    expected: `Max normalized invariant residual <= ${invTol.toExponential(1)}`,
    actual: `maxRes=${ai03MaxResidual.toExponential(3)} (g=${maxRuledGErr.toExponential(2)}, lagrange=${maxLagrangeDetErr.toExponential(2)}, vietaSum=${maxVietaSumErr.toExponential(2)}, vietaProd=${maxVietaProdErr.toExponential(2)}, ruledK=${maxClosedFormRuledKErr.toExponential(2)})`,
    residual: ai03MaxResidual,
    tolerance: invTol,
    status: ai03Pass ? 'PASS' : 'FAIL',
    epistemicStatus: ai03Pass ? 'PROVEN' : 'ENGINEERING-CHECK',
    evidenceCategory: 'MATHEMATICALLY_PROVEN',
    methodOrigin: {
      sourceModules: ['src/math/mobius.ts'],
      sourceSymbols: ['computeLocalMetrics'],
      representationOrigins: ['ANALYTICAL'],
      referenceModules: ['src/grvl/analyticalInvariants.ts'],
      referenceSymbols: ['closedFormRuledGaussianIdentity'],
      sharedDependencies: ['MobiusParams', 'FirstFundamentalForm(D)'],
      isSelfConsistentOnly: true,
    },
    independenceLevel: 'NONE_SELF_CONSISTENCY',
    isIndependentConfirmation: false,
    domainOfValidity: 'All regular configurations of R2.1 ruled Möbius surface.',
    notes: [
      'Verifies algebraic consistency of I & II fundamental forms and principal curvatures.',
      'Because D is drawn from computeLocalMetrics, this check is strictly self-consistent (not independent confirmation).',
    ],
  });

  // GRVL-AI-04: Centerline Closed-Form Curvatures K(u,0) & H(u,0) (strictly canonical isotropic n=1, twistOffset=0)
  const isCanonicalIsotropic =
    params.n === 1 && params.twistOffset === 0 && isIsotropicScaling(params);

  if (!isCanonicalIsotropic) {
    results.push({
      checkId: 'GRVL-AI-04',
      group: 'ANALYTICAL_INVARIANTS',
      title: 'Centerline Closed-Form Curvatures K(u,0), H(u,0)',
      inputParams: inputSnapshot,
      computationMethod: 'Closed-form isotropic centerline reduction vs mobius.computeLocalMetrics(u, 0)',
      expected: 'K(u,0) = -1/(4 R_eff^2) and H(u,0) = -sin(u/2)/(2 R_eff) (strictly isotropic n=1, twistOffset=0)',
      actual: 'PENDING: Active configuration is anisotropic or experimental (n != 1 or twistOffset != 0).',
      residual: null,
      tolerance: invTol,
      status: 'PENDING',
      epistemicStatus: 'PENDING',
      evidenceCategory: 'PENDING_VERIFICATION',
      methodOrigin: {
        sourceModules: ['src/math/mobius.ts'],
        sourceSymbols: ['computeLocalMetrics'],
        representationOrigins: ['ANALYTICAL'],
        referenceModules: ['src/grvl/analyticalInvariants.ts'],
        referenceSymbols: ['isotropicCenterlineClosedForm'],
        sharedDependencies: ['MobiusParams'],
        isSelfConsistentOnly: false,
      },
      independenceLevel: 'NOT_APPLICABLE_PENDING',
      isIndependentConfirmation: false,
      domainOfValidity: 'Strictly isotropic n=1, twistOffset=0. General anisotropic/multi-twist closed-form check is unverified.',
      notes: [
        'Explicitly marked PENDING rather than extrapolated beyond proven isotropic n=1 domain.',
      ],
    });
  } else {
    const Reff = params.R * params.scaleX;
    const expectedK = -1 / (4 * Reff * Reff);
    let maxCenterErr = 0;
    const uCount = Math.max(12, nuSamples);
    for (let i = 0; i < uCount; i++) {
      const u = (i / uCount) * 2 * Math.PI;
      const m = computeLocalMetrics(u, 0, params);
      const expectedH = -Math.sin(u / 2) / (2 * Reff);
      const errK = Math.abs(m.K - expectedK) * Reff * Reff;
      const errH = Math.abs(m.H - expectedH) * Reff;
      maxCenterErr = Math.max(maxCenterErr, errK, errH);
    }
    const ai04Pass = Number.isFinite(maxCenterErr) && maxCenterErr <= invTol;
    results.push({
      checkId: 'GRVL-AI-04',
      group: 'ANALYTICAL_INVARIANTS',
      title: 'Centerline Closed-Form Curvatures K(u,0), H(u,0)',
      inputParams: { ...inputSnapshot, Reff },
      computationMethod:
        'mobius.computeLocalMetrics(u, 0) cross-checked against closed-form K=-1/(4R_eff^2), H=-sin(u/2)/(2R_eff)',
      expected: `Dimensionless residual <= ${invTol.toExponential(1)} across ${uCount} centerline samples`,
      actual: `maxNormalizedErr=${maxCenterErr.toExponential(3)} (K_expected=${expectedK.toFixed(6)})`,
      residual: maxCenterErr,
      tolerance: invTol,
      status: ai04Pass ? 'PASS' : 'FAIL',
      epistemicStatus: ai04Pass ? 'PROVEN' : 'ENGINEERING-CHECK',
      evidenceCategory: 'MATHEMATICALLY_PROVEN',
      methodOrigin: {
        sourceModules: ['src/math/mobius.ts'],
        sourceSymbols: ['computeLocalMetrics'],
        representationOrigins: ['ANALYTICAL'],
        referenceModules: ['src/grvl/analyticalInvariants.ts'],
        referenceSymbols: ['isotropicCenterlineClosedForm'],
        sharedDependencies: ['MobiusParams', 'CanonicalParameterizationFormula'],
        isSelfConsistentOnly: false,
      },
      independenceLevel: 'PARTIAL_SHARED_ROOT',
      isIndependentConfirmation: false,
      domainOfValidity: 'Strictly isotropic scaling (scaleX=scaleY=scaleZ), n=1, twistOffset=0 on centerline v=0.',
      notes: [
        'Compares full 2D partial-derivative machinery in mobius.ts against reduced 1D symbolic centerline formulas.',
        'Classified as PARTIAL_SHARED_ROOT because both derive from the same canonical R2.1 surface definition.',
      ],
    });
  }

  return results;
}
