/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { MobiusParams } from '../types';
import {
  computeLocalMetrics,
  evaluateMobiusPosition,
  getCharacteristicLength,
  validateInputs,
} from '../math/mobius';
import {
  computeGaussLegendreArea,
  computeSimpsonArea,
  NT05_REFERENCE_AREA,
} from '../math/quadrature';
import { crossVerifyDiscreteVsAnalytical } from '../math/crossVerification';
import { validateGridParams } from '../math/topology';
import type { GrvlCheckResult } from './types';

function isIsotropicScaling(params: MobiusParams): boolean {
  return (
    Math.abs(params.scaleX - params.scaleY) <= 1e-12 &&
    Math.abs(params.scaleY - params.scaleZ) <= 1e-12
  );
}

/**
 * Exact proven analytical two-sided envelope for dimensionless area A / (R_eff * W_eff)
 * of the isotropic canonical ruled Möbius strip:
 *   lowerBound = 2*pi
 *   upperBound = 2*pi * sqrt(1 + ((0.5 + k^2) / 12) * (W / R)^2), where k = n / 2.
 */
export function computeDimensionlessAreaEnvelope(
  aspectRatioWR: number,
  n: number
): { lowerBound: number; upperBound: number } {
  const k = n / 2;
  const lowerBound = 2 * Math.PI;
  const upperBound =
    2 * Math.PI * Math.sqrt(1 + ((0.5 + k * k) / 12) * aspectRatioWR * aspectRatioWR);
  return { lowerBound, upperBound };
}

/**
 * Group 2: Dimensionless Validation (GRVL-DIM-01 .. GRVL-DIM-03)
 *
 * Verifies:
 * 1. Dimensionless area ratio A / (R * W) against proven analytical bounds & multi-estimator agreement.
 * 2. Geometric width convention: full width W across v in [-1, 1] vs half-width w = W/2.
 * 3. Explicit regression test guarding against the Grok Experiment #1 doubling error (dividing by R*w instead of R*W).
 */
export function runDimensionlessValidationChecks(params: MobiusParams): GrvlCheckResult[] {
  const results: GrvlCheckResult[] = [];
  const inputValidation = validateInputs(params);
  const inputSnapshot = {
    R: params.R,
    W: params.W,
    w: params.W / 2,
    aspectRatioWR: params.W / params.R,
    n: params.n,
    scaleX: params.scaleX,
    scaleY: params.scaleY,
    scaleZ: params.scaleZ,
    twistOffset: params.twistOffset,
  };

  if (inputValidation.status !== 'OK') {
    const reason = `Invalid continuous domain: ${inputValidation.errors.join(' ')}`;
    results.push({
      checkId: 'GRVL-DIM-01',
      group: 'DIMENSIONLESS_VALIDATION',
      title: 'Dimensionless Area Ratio A/(R·W) & Estimator Cross-Check',
      inputParams: inputSnapshot,
      computationMethod: 'mobius.validateInputs',
      expected: 'Valid positive domain',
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
    return results;
  }

  const isotropic = isIsotropicScaling(params);

  // GRVL-DIM-01: Dimensionless area ratio A / (R_eff * W_eff)
  if (!isotropic) {
    results.push({
      checkId: 'GRVL-DIM-01',
      group: 'DIMENSIONLESS_VALIDATION',
      title: 'Dimensionless Area Ratio A/(R·W) & Estimator Cross-Check',
      inputParams: inputSnapshot,
      computationMethod: 'computeGaussLegendreArea vs computeSimpsonArea vs discrete totalDiscreteArea',
      expected: 'Isotropic dimensionless ratio A/(R_eff·W_eff) in (2pi, Jensen upper bound]',
      actual: 'PENDING: Anisotropic scaling (scaleX, scaleY, scaleZ not equal) breaks single-scalar R_eff·W_eff normalization.',
      residual: null,
      tolerance: 1e-5,
      status: 'PENDING',
      epistemicStatus: 'PENDING',
      evidenceCategory: 'PENDING_VERIFICATION',
      methodOrigin: {
        sourceModules: ['src/math/quadrature.ts'],
        sourceSymbols: ['computeGaussLegendreArea'],
        representationOrigins: ['ANALYTICAL'],
        referenceModules: ['src/math/quadrature.ts', 'src/math/discreteGeometry.ts'],
        referenceSymbols: ['computeSimpsonArea', 'computeDiscreteMeshGeometry'],
        sharedDependencies: ['MobiusParams', 'evaluateMobiusPosition'],
        isSelfConsistentOnly: false,
      },
      independenceLevel: 'NOT_APPLICABLE_PENDING',
      isIndependentConfirmation: false,
      domainOfValidity: 'Strictly isotropic scaling (scaleX = scaleY = scaleZ).',
      notes: [
        'Explicitly deferred to PENDING when anisotropic scaling is active.',
      ],
    });
  } else {
    const s = params.scaleX;
    const Reff = params.R * s;
    const Weff = params.W * s;
    const areaGL = computeGaussLegendreArea(params, 32);
    const simpNu = Math.max(128, params.nu % 2 === 0 ? params.nu : params.nu + 1);
    const simpNv = Math.max(32, params.nv % 2 === 0 ? params.nv : params.nv + 1);
    const areaSimpson = computeSimpsonArea(params, simpNu, simpNv);
    const ratioGL = areaGL / (Reff * Weff);
    const ratioSimpson = areaSimpson / (Reff * Weff);

    const { lowerBound, upperBound } = computeDimensionlessAreaEnvelope(
      params.W / params.R,
      params.n
    );

    const gridOk = validateGridParams(params).status === 'OK';
    let ratioDiscrete: number | null = null;
    let glVsDiscreteRel = 0;
    const discreteTol = Math.max(5e-3, 15 / (params.nu * params.nv));

    if (gridOk) {
      const bundle = crossVerifyDiscreteVsAnalytical(params, areaGL);
      if (bundle.discrete.isValid && Number.isFinite(bundle.discrete.totalDiscreteArea)) {
        ratioDiscrete = bundle.discrete.totalDiscreteArea / (Reff * Weff);
        glVsDiscreteRel = Math.abs(ratioGL - ratioDiscrete) / ratioGL;
      }
    }

    const glVsSimpsonRel =
      Number.isFinite(ratioGL) && Number.isFinite(ratioSimpson) && ratioGL > 0
        ? Math.abs(ratioGL - ratioSimpson) / ratioGL
        : Infinity;

    const lowerViolation = Math.max(0, lowerBound - ratioGL);
    const upperViolation = Math.max(0, ratioGL - upperBound);
    const envelopeViolation = Math.max(lowerViolation, upperViolation);
    const glSimpsonTol = 1e-5;

    const passEnvelope = Number.isFinite(ratioGL) && ratioGL > lowerBound && ratioGL <= upperBound + 1e-12;
    const passCross = glVsSimpsonRel <= glSimpsonTol && (!gridOk || (ratioDiscrete !== null && glVsDiscreteRel <= discreteTol));
    const dim01Pass = passEnvelope && passCross;
    const dim01Residual = Math.max(envelopeViolation, glVsSimpsonRel);

    results.push({
      checkId: 'GRVL-DIM-01',
      group: 'DIMENSIONLESS_VALIDATION',
      title: 'Dimensionless Area Ratio A/(R·W) & Estimator Cross-Check',
      inputParams: { ...inputSnapshot, Reff, Weff },
      computationMethod:
        'A_GL(32x32)/(R_eff·W_eff) checked against Jensen analytical envelope and cross-checked with 2D Simpson & Discrete Mesh Σ A_T',
      expected: `A/(R·W) in (${lowerBound.toFixed(6)}, ${upperBound.toFixed(6)}] and |GL-Simpson|/GL <= ${glSimpsonTol.toExponential(1)}`,
      actual: `GL=${ratioGL.toFixed(9)}, Simpson=${ratioSimpson.toFixed(9)}${ratioDiscrete !== null ? `, Discrete=${ratioDiscrete.toFixed(6)} (relDiff=${glVsDiscreteRel.toExponential(2)})` : ''}, |GL-Simp|/GL=${glVsSimpsonRel.toExponential(2)}`,
      residual: dim01Residual,
      tolerance: glSimpsonTol,
      status: dim01Pass ? 'PASS' : 'FAIL',
      epistemicStatus: dim01Pass ? 'VERIFIED-NUM' : 'ENGINEERING-CHECK',
      evidenceCategory: 'NUMERICALLY_VERIFIED',
      methodOrigin: {
        sourceModules: ['src/math/quadrature.ts', 'src/math/mobius.ts'],
        sourceSymbols: ['computeGaussLegendreArea', 'computeLocalMetrics'],
        representationOrigins: gridOk ? ['ANALYTICAL', 'DISCRETE_MESH'] : ['ANALYTICAL'],
        referenceModules: gridOk
          ? ['src/math/quadrature.ts', 'src/math/discreteGeometry.ts', 'src/grvl/dimensionlessValidation.ts']
          : ['src/math/quadrature.ts', 'src/grvl/dimensionlessValidation.ts'],
        referenceSymbols: gridOk
          ? ['computeSimpsonArea', 'computeDiscreteMeshGeometry', 'computeDimensionlessAreaEnvelope']
          : ['computeSimpsonArea', 'computeDimensionlessAreaEnvelope'],
        sharedDependencies: ['MobiusParams', 'evaluateMobiusPosition', 'computeLocalMetrics(GL & Simpson)'],
        isSelfConsistentOnly: false,
      },
      independenceLevel: 'PARTIAL_SHARED_ROOT',
      isIndependentConfirmation: false,
      domainOfValidity: 'Isotropic scaling (scaleX=scaleY=scaleZ) on regular R2.1 domain.',
      notes: [
        'Lower bound 2pi and upper bound 2pi*sqrt(1 + ((0.5 + k^2)/12)*(W/R)^2) follow analytically from Cauchy-Schwarz and Jensen concavity of sqrt.',
        'Partial cross-check: GL, 2D Simpson, and Discrete Triangle Sum use distinct integration/discretization rules, but share the canonical R2.1 coordinate root.',
      ],
    });
  }

  // GRVL-DIM-02: Full Width W vs Half-Width w = W/2 Geometric Control
  if (!isotropic) {
    results.push({
      checkId: 'GRVL-DIM-02',
      group: 'DIMENSIONLESS_VALIDATION',
      title: 'Full Width W vs Half-Width w = W/2 Ruling Length Control',
      inputParams: inputSnapshot,
      computationMethod: 'Transverse ruling chord ||r(u,+1)-r(u,-1)|| and half-fiber ||r(u,±1)-r(u,0)||',
      expected: 'Full transverse chord = W_eff and half-fiber = w_eff = W_eff/2',
      actual: 'PENDING: Anisotropic scaling makes transverse ruling length direction-dependent on u.',
      residual: null,
      tolerance: 1e-12,
      status: 'PENDING',
      epistemicStatus: 'PENDING',
      evidenceCategory: 'PENDING_VERIFICATION',
      methodOrigin: {
        sourceModules: ['src/math/mobius.ts'],
        sourceSymbols: ['evaluateMobiusPosition', 'computeLocalMetrics'],
        representationOrigins: ['ANALYTICAL'],
        referenceModules: [],
        referenceSymbols: [],
        sharedDependencies: ['MobiusParams'],
        isSelfConsistentOnly: true,
      },
      independenceLevel: 'NOT_APPLICABLE_PENDING',
      isIndependentConfirmation: false,
      domainOfValidity: 'Strictly isotropic scaling (scaleX = scaleY = scaleZ).',
      notes: ['Explicitly deferred to PENDING when anisotropic scaling is active.'],
    });
  } else {
    const s = params.scaleX;
    const expectedFullW = params.W * s;
    const expectedHalfW = (params.W / 2) * s;
    const L_char = getCharacteristicLength(params);
    const widthTol = 1e-12;
    let maxRelWidthErr = 0;

    for (let i = 0; i < 24; i++) {
      const u = (i / 24) * 2 * Math.PI;
      const pNeg = evaluateMobiusPosition(u, -1, params);
      const pMid = evaluateMobiusPosition(u, 0, params);
      const pPos = evaluateMobiusPosition(u, 1, params);
      const mMid = computeLocalMetrics(u, 0, params);

      const fullChord = Math.hypot(pPos.x - pNeg.x, pPos.y - pNeg.y, pPos.z - pNeg.z);
      const halfPos = Math.hypot(pPos.x - pMid.x, pPos.y - pMid.y, pPos.z - pMid.z);
      const halfNeg = Math.hypot(pNeg.x - pMid.x, pNeg.y - pMid.y, pNeg.z - pMid.z);
      const rvNorm = Math.hypot(mMid.rv.x, mMid.rv.y, mMid.rv.z);

      maxRelWidthErr = Math.max(
        maxRelWidthErr,
        Math.abs(fullChord - expectedFullW) / L_char,
        Math.abs(halfPos - expectedHalfW) / L_char,
        Math.abs(halfNeg - expectedHalfW) / L_char,
        Math.abs(rvNorm - expectedHalfW) / L_char
      );
    }

    const dim02Pass = Number.isFinite(maxRelWidthErr) && maxRelWidthErr <= widthTol;
    results.push({
      checkId: 'GRVL-DIM-02',
      group: 'DIMENSIONLESS_VALIDATION',
      title: 'Full Width W vs Half-Width w = W/2 Ruling Length Control',
      inputParams: { ...inputSnapshot, expectedFullW, expectedHalfW },
      computationMethod:
        'Evaluates ||r(u,+1)-r(u,-1)|| == W_eff, ||r(u,±1)-r(u,0)|| == W_eff/2, and ||r_v|| == W_eff/2 across 24 meridians',
      expected: `Full width = ${expectedFullW.toFixed(6)}, half-width w = ${expectedHalfW.toFixed(6)}, maxRelErr <= ${widthTol.toExponential(1)}`,
      actual: `maxRelErr=${maxRelWidthErr.toExponential(3)} (confirms q = (W/2)*v on v in [-1, 1], not q = W*v)`,
      residual: maxRelWidthErr,
      tolerance: widthTol,
      status: dim02Pass ? 'PASS' : 'FAIL',
      epistemicStatus: dim02Pass ? 'PROVEN' : 'ENGINEERING-CHECK',
      evidenceCategory: 'MATHEMATICALLY_PROVEN',
      methodOrigin: {
        sourceModules: ['src/math/mobius.ts'],
        sourceSymbols: ['evaluateMobiusPosition', 'computeLocalMetrics'],
        representationOrigins: ['ANALYTICAL'],
        referenceModules: [],
        referenceSymbols: [],
        sharedDependencies: ['MobiusParams', 'src/math/mobius.ts'],
        isSelfConsistentOnly: true,
      },
      independenceLevel: 'NONE_SELF_CONSISTENCY',
      isIndependentConfirmation: false,
      domainOfValidity: 'Isotropic scaling on R2.1 canonical parameterization (v in [-1, 1], q = (W/2)*v).',
      notes: [
        'Confirms full transverse width across v in [-1, 1] equals W (not 2W) and half-width equals w = W/2.',
      ],
    });
  }

  // GRVL-DIM-03: Engineering regression test preventing Grok Experiment #1 doubling error
  {
    const thinStripParams: MobiusParams = {
      R: 2.0,
      W: 0.002, // W/R = 1e-3 -> A/(R*W) -> 2*pi
      n: 1,
      nu: 64,
      nv: 8,
      scaleX: 1,
      scaleY: 1,
      scaleZ: 1,
      twistOffset: 0,
    };
    const nt05Params: MobiusParams = {
      R: 2.0,
      W: 0.8,
      n: 1,
      nu: 120,
      nv: 24,
      scaleX: 1,
      scaleY: 1,
      scaleZ: 1,
      twistOffset: 0,
    };

    const thinArea = computeGaussLegendreArea(thinStripParams, 32);
    const thinRatioFullW = thinArea / (thinStripParams.R * thinStripParams.W);
    const thinErrFrom2Pi = Math.abs(thinRatioFullW - 2 * Math.PI);

    const nt05Area = computeGaussLegendreArea(nt05Params, 32);
    const nt05RatioFullW = nt05Area / (nt05Params.R * nt05Params.W);
    const nt05ExpectedRatio = NT05_REFERENCE_AREA / (nt05Params.R * nt05Params.W);
    const nt05ErroneousHalfWRatio = nt05Area / (nt05Params.R * (nt05Params.W / 2));
    const nt05RatioErr = Math.abs(nt05RatioFullW - nt05ExpectedRatio);

    const nt05Envelope = computeDimensionlessAreaEnvelope(nt05Params.W / nt05Params.R, 1);
    const erroneousDoubledRejected = nt05ErroneousHalfWRatio > nt05Envelope.upperBound;
    const doublingFactorErr = Math.abs(nt05ErroneousHalfWRatio / nt05RatioFullW - 2.0);

    const regTol = 1e-5;
    const dim03Residual = Math.max(thinErrFrom2Pi, nt05RatioErr, doublingFactorErr);
    const dim03Pass =
      thinErrFrom2Pi <= regTol &&
      nt05RatioErr <= 1e-10 &&
      erroneousDoubledRejected &&
      doublingFactorErr <= 1e-14;

    results.push({
      checkId: 'GRVL-DIM-03',
      group: 'DIMENSIONLESS_VALIDATION',
      title: 'Grok Doubling-Bug Regression Guard (Full W vs Half-Width w)',
      inputParams: {
        thinStrip: { R: thinStripParams.R, W: thinStripParams.W },
        nt05: { R: nt05Params.R, W: nt05Params.W },
      },
      computationMethod:
        'Thin-strip limit A/(R·W) -> 2pi + NT-05 normalization check + explicit rejection of erroneous A/(R·w) ≈ 4pi',
      expected: `thin |A/(RW)-2pi| <= ${regTol.toExponential(1)}, NT-05 A/(RW) = ${nt05ExpectedRatio.toFixed(9)}, erroneous A/(Rw) rejected above upper bound ${nt05Envelope.upperBound.toFixed(6)}`,
      actual: `thin A/(RW)=${thinRatioFullW.toFixed(9)}, NT-05 A/(RW)=${nt05RatioFullW.toFixed(9)}, erroneous A/(Rw)=${nt05ErroneousHalfWRatio.toFixed(6)} (rejected=${erroneousDoubledRejected})`,
      residual: dim03Residual,
      tolerance: regTol,
      status: dim03Pass ? 'PASS' : 'FAIL',
      epistemicStatus: 'ENGINEERING-CHECK',
      evidenceCategory: 'ENGINEERING_REGRESSION',
      methodOrigin: {
        sourceModules: ['src/math/quadrature.ts'],
        sourceSymbols: ['computeGaussLegendreArea', 'NT05_REFERENCE_AREA'],
        representationOrigins: ['ANALYTICAL'],
        referenceModules: ['src/grvl/dimensionlessValidation.ts'],
        referenceSymbols: ['computeDimensionlessAreaEnvelope'],
        sharedDependencies: ['src/math/quadrature.ts', 'src/math/mobius.ts'],
        isSelfConsistentOnly: true,
      },
      independenceLevel: 'NONE_SELF_CONSISTENCY',
      isIndependentConfirmation: false,
      domainOfValidity:
        'Fixed engineering regression suite protecting against the W vs w=W/2 doubling defect documented in INDEPENDENT_AI_EXPERIMENT_GROK.md.',
      notes: [
        'Confirms full width W normalization approaches 2pi (not 4pi) as W/R -> 0.',
        'Demonstrates that mistakenly substituting half-width w=W/2 doubles the dimensionless ratio (~12.588 on NT-05) and violates the proven Jensen upper bound.',
      ],
    });
  }

  return results;
}
