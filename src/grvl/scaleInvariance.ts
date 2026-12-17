/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { MobiusParams } from '../types';
import { validateInputs } from '../math/mobius';
import { computeGaussLegendreArea, computeSimpsonArea } from '../math/quadrature';
import { crossVerifyDiscreteVsAnalytical } from '../math/crossVerification';
import { validateGridParams } from '../math/topology';
import type { GrvlCheckResult, GrvlSuiteOptions } from './types';

const DEFAULT_SCALE_FACTORS = [0.25, 0.5, 2.0, 5.0, 10.0];
const DEFAULT_ASPECT_RATIO_RADII = [0.5, 1.0, 2.0, 4.0, 7.5];

/**
 * Group 3: Scale Invariance (GRVL-SI-01 .. GRVL-SI-03)
 *
 * Verifies:
 * 1. Quadratic scaling law A(lambda*R, lambda*W) = lambda^2 * A(R, W).
 * 2. Invariance of normalized dimensionless area A(R_k, W_k) / (R_k * W_k) at constant W/R.
 * 3. Multi-estimator scale invariance across GL-32, 2D Simpson, and Discrete Triangle Mesh.
 */
export function runScaleInvarianceChecks(
  params: MobiusParams,
  options: GrvlSuiteOptions = {}
): GrvlCheckResult[] {
  const results: GrvlCheckResult[] = [];
  const scaleFactors = options.scaleFactors ?? DEFAULT_SCALE_FACTORS;
  const radii = options.aspectRatioTestRadii ?? DEFAULT_ASPECT_RATIO_RADII;
  const scaleTol = options.scaleTolerance ?? 1e-12;
  const inputValidation = validateInputs(params);

  const inputSnapshot = {
    R: params.R,
    W: params.W,
    aspectRatioWR: params.W / params.R,
    n: params.n,
    scaleX: params.scaleX,
    scaleY: params.scaleY,
    scaleZ: params.scaleZ,
    twistOffset: params.twistOffset,
    scaleFactors,
    aspectRatioTestRadii: radii,
  };

  if (inputValidation.status !== 'OK') {
    const reason = `Invalid continuous domain: ${inputValidation.errors.join(' ')}`;
    results.push({
      checkId: 'GRVL-SI-01',
      group: 'SCALE_INVARIANCE',
      title: 'Quadratic Area Scaling Law A(λR, λW) = λ²A(R, W)',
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

  const baseAreaGL = computeGaussLegendreArea(params, 32);

  // GRVL-SI-01: A(lambda*R, lambda*W) = lambda^2 * A(R, W)
  {
    let maxRelResidual = 0;
    const perLambdaSummary: string[] = [];

    for (const lambda of scaleFactors) {
      const scaledParams: MobiusParams = {
        ...params,
        R: params.R * lambda,
        W: params.W * lambda,
      };
      const scaledArea = computeGaussLegendreArea(scaledParams, 32);
      const expectedArea = lambda * lambda * baseAreaGL;
      const relErr =
        Number.isFinite(scaledArea) && Number.isFinite(expectedArea) && expectedArea > 0
          ? Math.abs(scaledArea - expectedArea) / expectedArea
          : Infinity;
      if (relErr > maxRelResidual) maxRelResidual = relErr;
      perLambdaSummary.push(`λ=${lambda}:${relErr.toExponential(2)}`);
    }

    const si01Pass = Number.isFinite(maxRelResidual) && maxRelResidual <= scaleTol;
    results.push({
      checkId: 'GRVL-SI-01',
      group: 'SCALE_INVARIANCE',
      title: 'Quadratic Area Scaling Law A(λR, λW) = λ²A(R, W)',
      inputParams: { R: params.R, W: params.W, scaleFactors },
      computationMethod: 'quadrature.computeGaussLegendreArea(32) evaluated across λ in scaleFactors',
      expected: `max_λ |A(λR, λW) - λ²A(R, W)| / (λ²A(R, W)) <= ${scaleTol.toExponential(1)}`,
      actual: `baseArea=${baseAreaGL.toFixed(9)}, maxRelResidual=${maxRelResidual.toExponential(3)} [${perLambdaSummary.join(', ')}]`,
      residual: maxRelResidual,
      tolerance: scaleTol,
      status: si01Pass ? 'PASS' : 'FAIL',
      epistemicStatus: si01Pass ? 'VERIFIED-NUM' : 'ENGINEERING-CHECK',
      evidenceCategory: 'NUMERICALLY_VERIFIED',
      methodOrigin: {
        sourceModules: ['src/math/quadrature.ts', 'src/math/mobius.ts'],
        sourceSymbols: ['computeGaussLegendreArea', 'computeLocalMetrics'],
        representationOrigins: ['ANALYTICAL'],
        referenceModules: [],
        referenceSymbols: [],
        sharedDependencies: ['quadrature.computeGaussLegendreArea', 'src/math/mobius.ts'],
        isSelfConsistentOnly: true,
      },
      independenceLevel: 'NONE_SELF_CONSISTENCY',
      isIndependentConfirmation: false,
      domainOfValidity: 'All regular positive configurations of R2.1 (holds for both isotropic and anisotropic fixed scale factors).',
      notes: [
        'Verifies degree-2 positive homogeneity of surface area under simultaneous scaling (R, W) -> (λR, λW).',
        'Strictly self-consistent check on computeGaussLegendreArea; does not constitute independent external confirmation.',
      ],
    });
  }

  // GRVL-SI-02: Normalized dimensionless area A(R_k, W_k) / (R_k * W_k) invariance at constant W/R
  {
    const aspectRatio = params.W / params.R;
    const baseNormalized = baseAreaGL / (params.R * params.W);
    let maxNormResidual = 0;
    const sampleNotes: string[] = [];

    for (const Rk of radii) {
      const Wk = aspectRatio * Rk;
      const areaK = computeGaussLegendreArea({ ...params, R: Rk, W: Wk }, 32);
      const normK = areaK / (Rk * Wk);
      const relErr =
        Number.isFinite(normK) && Number.isFinite(baseNormalized) && baseNormalized > 0
          ? Math.abs(normK - baseNormalized) / baseNormalized
          : Infinity;
      if (relErr > maxNormResidual) maxNormResidual = relErr;
      sampleNotes.push(`R=${Rk},W=${Wk.toFixed(3)}:${normK.toFixed(9)}`);
    }

    const si02Pass = Number.isFinite(maxNormResidual) && maxNormResidual <= scaleTol;
    results.push({
      checkId: 'GRVL-SI-02',
      group: 'SCALE_INVARIANCE',
      title: 'Normalized Area Invariance A/(R·W) at Constant W/R',
      inputParams: { aspectRatioWR: aspectRatio, testRadii: radii },
      computationMethod: 'quadrature.computeGaussLegendreArea(32) normalized by R_k·W_k at fixed W/R',
      expected: `Normalized area A(R_k, ρR_k)/(R_k·ρR_k) constant within relTol <= ${scaleTol.toExponential(1)}`,
      actual: `baseNormalized=${baseNormalized.toFixed(9)}, maxRelResidual=${maxNormResidual.toExponential(3)}`,
      residual: maxNormResidual,
      tolerance: scaleTol,
      status: si02Pass ? 'PASS' : 'FAIL',
      epistemicStatus: si02Pass ? 'VERIFIED-NUM' : 'ENGINEERING-CHECK',
      evidenceCategory: 'NUMERICALLY_VERIFIED',
      methodOrigin: {
        sourceModules: ['src/math/quadrature.ts', 'src/math/mobius.ts'],
        sourceSymbols: ['computeGaussLegendreArea', 'computeLocalMetrics'],
        representationOrigins: ['ANALYTICAL'],
        referenceModules: [],
        referenceSymbols: [],
        sharedDependencies: ['quadrature.computeGaussLegendreArea', 'src/math/mobius.ts'],
        isSelfConsistentOnly: true,
      },
      independenceLevel: 'NONE_SELF_CONSISTENCY',
      isIndependentConfirmation: false,
      domainOfValidity: 'Fixed aspect ratio ρ = W/R with fixed (n, scaleX, scaleY, scaleZ, twistOffset).',
      notes: [
        `Evaluated pairs: ${sampleNotes.join('; ')}.`,
        'Confirms normalized surface area depends only on dimensionless shape ratio W/R, not absolute scale.',
      ],
    });
  }

  // GRVL-SI-03: Multi-estimator scaling cross-check (GL-32 vs 2D Simpson vs Discrete Triangle Mesh)
  {
    const crossLambdas = [0.5, 2.0, 3.0];
    const gridOk = validateGridParams(params).status === 'OK';
    const simpNu = Math.max(128, params.nu % 2 === 0 ? params.nu : params.nu + 1);
    const simpNv = Math.max(32, params.nv % 2 === 0 ? params.nv : params.nv + 1);

    const baseSimp = computeSimpsonArea(params, simpNu, simpNv);
    const baseDisc = gridOk
      ? crossVerifyDiscreteVsAnalytical(params, baseAreaGL).discrete.totalDiscreteArea
      : NaN;

    let maxGlErr = 0;
    let maxSimpErr = 0;
    let maxDiscErr = 0;

    for (const lambda of crossLambdas) {
      const scaledParams: MobiusParams = {
        ...params,
        R: params.R * lambda,
        W: params.W * lambda,
      };
      const l2 = lambda * lambda;

      const sGl = computeGaussLegendreArea(scaledParams, 32);
      const sSimp = computeSimpsonArea(scaledParams, simpNu, simpNv);
      maxGlErr = Math.max(maxGlErr, Math.abs(sGl - l2 * baseAreaGL) / (l2 * baseAreaGL));
      maxSimpErr = Math.max(maxSimpErr, Math.abs(sSimp - l2 * baseSimp) / (l2 * baseSimp));

      if (gridOk && Number.isFinite(baseDisc) && baseDisc > 0) {
        const sDisc = crossVerifyDiscreteVsAnalytical(scaledParams, sGl).discrete.totalDiscreteArea;
        maxDiscErr = Math.max(maxDiscErr, Math.abs(sDisc - l2 * baseDisc) / (l2 * baseDisc));
      }
    }

    const crossTol = 1e-11;
    const maxCrossErr = gridOk ? Math.max(maxGlErr, maxSimpErr, maxDiscErr) : Math.max(maxGlErr, maxSimpErr);
    const si03Pass = Number.isFinite(maxCrossErr) && maxCrossErr <= crossTol;

    results.push({
      checkId: 'GRVL-SI-03',
      group: 'SCALE_INVARIANCE',
      title: 'Multi-Estimator Quadratic Scaling Cross-Check (GL, Simpson, Discrete)',
      inputParams: { R: params.R, W: params.W, crossLambdas, gridOk },
      computationMethod:
        'Simultaneous λ² scaling check across Gauss-Legendre 32x32, 2D Composite Simpson, and Discrete Mesh Σ A_T',
      expected: `All estimators obey A(λR, λW) = λ²A(R, W) within relTol <= ${crossTol.toExponential(1)}`,
      actual: `maxGL=${maxGlErr.toExponential(2)}, maxSimpson=${maxSimpErr.toExponential(2)}${gridOk ? `, maxDiscrete=${maxDiscErr.toExponential(2)}` : ' (discrete skipped: invalid grid)'}`,
      residual: maxCrossErr,
      tolerance: crossTol,
      status: si03Pass ? 'PASS' : 'FAIL',
      epistemicStatus: si03Pass ? 'VERIFIED-NUM' : 'ENGINEERING-CHECK',
      evidenceCategory: 'NUMERICALLY_VERIFIED',
      methodOrigin: {
        sourceModules: ['src/math/quadrature.ts'],
        sourceSymbols: ['computeGaussLegendreArea'],
        representationOrigins: gridOk ? ['ANALYTICAL', 'DISCRETE_MESH'] : ['ANALYTICAL'],
        referenceModules: gridOk
          ? ['src/math/quadrature.ts', 'src/math/discreteGeometry.ts']
          : ['src/math/quadrature.ts'],
        referenceSymbols: gridOk
          ? ['computeSimpsonArea', 'computeDiscreteMeshGeometry']
          : ['computeSimpsonArea'],
        sharedDependencies: ['MobiusParams', 'evaluateMobiusPosition'],
        isSelfConsistentOnly: false,
      },
      independenceLevel: 'PARTIAL_SHARED_ROOT',
      isIndependentConfirmation: false,
      domainOfValidity: 'Regular R2.1 configurations with valid discrete grid (nu >= 16, even nv >= 4) for mesh estimator.',
      notes: [
        'Distinct numerical integration/triangulation algorithms agree on λ² scaling, while sharing the canonical R2.1 surface coordinate generator.',
      ],
    });
  }

  return results;
}
