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

    const glEstimator = {
      estimatorId: 'GL_32x32',
      label: '32x32 Gauss-Legendre Quadrature',
      sourceModule: 'src/math/quadrature.ts',
      sourceSymbol: 'computeGaussLegendreArea',
      representationOrigin: 'ANALYTICAL' as const,
    };
    const simpsonEstimator = {
      estimatorId: `SIMPSON_${simpNu}x${simpNv}`,
      label: `2D Composite Simpson (${simpNu}x${simpNv})`,
      sourceModule: 'src/math/quadrature.ts',
      sourceSymbol: 'computeSimpsonArea',
      representationOrigin: 'ANALYTICAL' as const,
    };
    const discreteEstimator = {
      estimatorId: `DISCRETE_MESH_${params.nu}x${params.nv}`,
      label: `Discrete Triangle Mesh Area Σ A_T (${params.nu}x${params.nv})`,
      sourceModule: 'src/math/discreteGeometry.ts',
      sourceSymbol: 'computeDiscreteMeshGeometry',
      representationOrigin: 'DISCRETE_MESH' as const,
    };

    const baseSimp = computeSimpsonArea(params, simpNu, simpNv);
    const baseDisc = gridOk
      ? crossVerifyDiscreteVsAnalytical(params, baseAreaGL).discrete.totalDiscreteArea
      : NaN;

    let maxGlErr = 0;
    let maxSimpErr = 0;
    let maxDiscErr = 0;
    let maxGlVsSimpScaleDiff = 0;
    let maxGlVsDiscScaleDiff = 0;
    let maxSimpVsDiscScaleDiff = 0;
    let worstGlRatio = 1;
    let worstSimpRatio = 1;
    let worstDiscRatio = 1;

    for (const lambda of crossLambdas) {
      const scaledParams: MobiusParams = {
        ...params,
        R: params.R * lambda,
        W: params.W * lambda,
      };
      const l2 = lambda * lambda;

      const sGl = computeGaussLegendreArea(scaledParams, 32);
      const sSimp = computeSimpsonArea(scaledParams, simpNu, simpNv);
      const glRatio = sGl / (l2 * baseAreaGL);
      const simpRatio = sSimp / (l2 * baseSimp);
      const glErr = Math.abs(glRatio - 1.0);
      const simpErr = Math.abs(simpRatio - 1.0);

      if (glErr > maxGlErr) {
        maxGlErr = glErr;
        worstGlRatio = glRatio;
      }
      if (simpErr > maxSimpErr) {
        maxSimpErr = simpErr;
        worstSimpRatio = simpRatio;
      }
      maxGlVsSimpScaleDiff = Math.max(maxGlVsSimpScaleDiff, Math.abs(glRatio - simpRatio));

      if (gridOk && Number.isFinite(baseDisc) && baseDisc > 0) {
        const sDisc = crossVerifyDiscreteVsAnalytical(scaledParams, sGl).discrete.totalDiscreteArea;
        const discRatio = sDisc / (l2 * baseDisc);
        const discErr = Math.abs(discRatio - 1.0);
        if (discErr > maxDiscErr) {
          maxDiscErr = discErr;
          worstDiscRatio = discRatio;
        }
        maxGlVsDiscScaleDiff = Math.max(maxGlVsDiscScaleDiff, Math.abs(glRatio - discRatio));
        maxSimpVsDiscScaleDiff = Math.max(maxSimpVsDiscScaleDiff, Math.abs(simpRatio - discRatio));
      }
    }

    const crossTol = 1e-11;
    const hasDiscrete = gridOk && Number.isFinite(baseDisc) && baseDisc > 0;
    const pairwiseResiduals = [
      {
        comparisonId: 'GL_VS_SIMPSON' as const,
        label: 'Quadratic scaling ratio A(λR,λW)/(λ²A): Gauss-Legendre vs 2D Simpson',
        leftEstimator: glEstimator,
        rightEstimator: simpsonEstimator,
        leftValue: worstGlRatio,
        rightValue: worstSimpRatio,
        residual: maxGlVsSimpScaleDiff,
        tolerance: crossTol,
        passed: Number.isFinite(maxGlVsSimpScaleDiff) && maxGlVsSimpScaleDiff <= crossTol,
        metricUnit: 'max_abs_scale_ratio_diff',
      },
      ...(hasDiscrete
        ? [
            {
              comparisonId: 'GL_VS_DISCRETE' as const,
              label: 'Quadratic scaling ratio A(λR,λW)/(λ²A): Gauss-Legendre vs Discrete Mesh Σ A_T',
              leftEstimator: glEstimator,
              rightEstimator: discreteEstimator,
              leftValue: worstGlRatio,
              rightValue: worstDiscRatio,
              residual: maxGlVsDiscScaleDiff,
              tolerance: crossTol,
              passed: Number.isFinite(maxGlVsDiscScaleDiff) && maxGlVsDiscScaleDiff <= crossTol,
              metricUnit: 'max_abs_scale_ratio_diff',
            },
            {
              comparisonId: 'SIMPSON_VS_DISCRETE' as const,
              label: 'Quadratic scaling ratio A(λR,λW)/(λ²A): 2D Simpson vs Discrete Mesh Σ A_T',
              leftEstimator: simpsonEstimator,
              rightEstimator: discreteEstimator,
              leftValue: worstSimpRatio,
              rightValue: worstDiscRatio,
              residual: maxSimpVsDiscScaleDiff,
              tolerance: crossTol,
              passed: Number.isFinite(maxSimpVsDiscScaleDiff) && maxSimpVsDiscScaleDiff <= crossTol,
              metricUnit: 'max_abs_scale_ratio_diff',
            },
          ]
        : []),
    ];

    const maxCrossErr = hasDiscrete
      ? Math.max(maxGlErr, maxSimpErr, maxDiscErr)
      : Math.max(maxGlErr, maxSimpErr);
    const si03Pass =
      Number.isFinite(maxCrossErr) &&
      maxCrossErr <= crossTol &&
      pairwiseResiduals.every((p) => p.passed);

    results.push({
      checkId: 'GRVL-SI-03',
      group: 'SCALE_INVARIANCE',
      title: 'Multi-Estimator Quadratic Scaling Cross-Check (GL, Simpson, Discrete)',
      inputParams: { R: params.R, W: params.W, crossLambdas, gridOk },
      computationMethod:
        'Simultaneous λ² scaling check across Gauss-Legendre 32x32, 2D Composite Simpson, and Discrete Mesh Σ A_T with separate pairwise scale-ratio residuals',
      expected: `Each estimator obeys A(λR, λW) = λ²A(R, W) and all pairwise scale-ratio diffs <= ${crossTol.toExponential(1)}`,
      actual: `per-estimator: GL=${maxGlErr.toExponential(2)}, Simpson=${maxSimpErr.toExponential(2)}${hasDiscrete ? `, Discrete=${maxDiscErr.toExponential(2)}` : ' (discrete skipped)'} | pairwise: GL-Simp=${maxGlVsSimpScaleDiff.toExponential(2)}${hasDiscrete ? `, GL-Disc=${maxGlVsDiscScaleDiff.toExponential(2)}, Simp-Disc=${maxSimpVsDiscScaleDiff.toExponential(2)}` : ''}`,
      residual: maxCrossErr,
      tolerance: crossTol,
      pairwiseResiduals,
      status: si03Pass ? 'PASS' : 'FAIL',
      epistemicStatus: si03Pass ? 'VERIFIED-NUM' : 'ENGINEERING-CHECK',
      evidenceCategory: 'NUMERICALLY_VERIFIED',
      methodOrigin: {
        sourceModules: ['src/math/quadrature.ts'],
        sourceSymbols: ['computeGaussLegendreArea'],
        representationOrigins: hasDiscrete ? ['ANALYTICAL', 'DISCRETE_MESH'] : ['ANALYTICAL'],
        referenceModules: hasDiscrete
          ? ['src/math/quadrature.ts', 'src/math/discreteGeometry.ts']
          : ['src/math/quadrature.ts'],
        referenceSymbols: hasDiscrete
          ? ['computeSimpsonArea', 'computeDiscreteMeshGeometry']
          : ['computeSimpsonArea'],
        sharedDependencies: ['MobiusParams', 'evaluateMobiusPosition'],
        isSelfConsistentOnly: false,
      },
      independenceLevel: 'PARTIAL_SHARED_ROOT',
      isIndependentConfirmation: false,
      domainOfValidity: 'Regular R2.1 configurations with valid discrete grid (nu >= 16, even nv >= 4) for mesh estimator.',
      notes: [
        'Separate pairwise scale-ratio discrepancies (GL vs Simpson, GL vs Discrete, Simpson vs Discrete) are stored in pairwiseResiduals with individual tolerances and estimator provenance.',
        'Partial cross-check (PARTIAL_CROSS_CHECK): distinct numerical evaluators share the canonical R2.1 surface coordinate generator.',
      ],
    });
  }

  return results;
}
