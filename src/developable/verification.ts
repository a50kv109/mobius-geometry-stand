/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  evaluateFrameAtArbitraryS,
  integrateBishopDarbouxFrame,
  integrateFrenetSerretSubinterval,
} from './frameIntegrator';
import { buildOpenDevelopableMesh } from './mesh';
import { DEVELOPABLE_PRESETS } from './presets';
import { validateDevelopableParams } from './profiles';
import {
  computeDevelopableGaussLegendreArea,
  computeRulingLengthIntegralNoF,
  evaluateStripRegularity,
  evaluateSurfaceMetricsFromFrame,
  verifyMetricFiniteDifferences,
} from './surface';
import type {
  ClosureDiagnostics,
  DevelopableGoldenTestResult,
  DevelopableIntegrationResult,
  DevelopableParams,
  DevelopableVerificationReport,
  Point3D,
} from './types';

function dist3(a: Point3D, b: Point3D): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function dot3(a: Point3D, b: Point3D): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

/**
 * Evaluates endpoint closure gaps without applying any seam welding.
 * In Stage B1, topologyStatus is strictly 'OPEN / NOT VERIFIED' for all profiles
 * (no Mobius seam welding or topological classification is performed in B1).
 */
export function evaluateClosureDiagnostics(
  integration: DevelopableIntegrationResult
): ClosureDiagnostics {
  const { params, samples } = integration;
  const s0 = samples[0];
  const sL = samples[samples.length - 1];

  const positionGap = dist3(sL.r, s0.r);
  const positionGapRel = positionGap / Math.max(1e-12, params.L);
  const tangentGap = dist3(sL.t, s0.t);
  const binormalDot = dot3(sL.bSigned, s0.bSigned);

  const g0: Point3D = {
    x: s0.bSigned.x + s0.eta * s0.t.x,
    y: s0.bSigned.y + s0.eta * s0.t.y,
    z: s0.bSigned.z + s0.eta * s0.t.z,
  };
  const gL: Point3D = {
    x: sL.bSigned.x + sL.eta * sL.t.x,
    y: sL.bSigned.y + sL.eta * sL.t.y,
    z: sL.bSigned.z + sL.eta * sL.t.z,
  };
  const normG0 = Math.hypot(g0.x, g0.y, g0.z);
  const normGL = Math.hypot(gL.x, gL.y, gL.z);
  const rulingEndpointDot =
    normG0 > 1e-12 && normGL > 1e-12 ? dot3(gL, g0) / (normG0 * normGL) : NaN;

  const etaDiff = Math.abs(sL.eta - s0.eta);
  const etaSum = Math.abs(sL.eta + s0.eta);
  const isCenterlineClosed = positionGapRel <= 1e-6 && tangentGap <= 1e-6;

  let diagnosticNote =
    'Open strip in Stage B1: centerline does not close cleanly; topology strictly OPEN / NOT VERIFIED.';
  if (isCenterlineClosed) {
    diagnosticNote =
      binormalDot > 0.999 && etaDiff <= 1e-6
        ? 'Centerline and frame close with orientable alignment (cylinder candidate); B2 seam welding deferred -> OPEN / NOT VERIFIED.'
        : 'Centerline closes geometrically, but seam welding/topology verification belongs to Stage B2 -> OPEN / NOT VERIFIED.';
  }

  return {
    positionGap,
    positionGapRel,
    tangentGap,
    binormalDot,
    rulingEndpointDot,
    etaDiff,
    etaSum,
    isCenterlineClosed,
    topologyStatus: 'OPEN / NOT VERIFIED',
    diagnosticNote,
  };
}

function computeInteriorRmsKDiscrete(
  isBoundary: Uint8Array,
  gaussianCurvature: Float64Array
): { rmsK: number; maxAbsK: number; count: number } {
  let sumSq = 0;
  let maxAbsK = 0;
  let count = 0;
  for (let i = 0; i < gaussianCurvature.length; i++) {
    if (isBoundary[i] === 1) continue;
    const k = gaussianCurvature[i];
    if (!Number.isFinite(k)) continue;
    sumSq += k * k;
    const ak = Math.abs(k);
    if (ak > maxAbsK) maxAbsK = ak;
    count++;
  }
  return {
    rmsK: count > 0 ? Math.sqrt(sumSq / count) : NaN,
    maxAbsK: count > 0 ? maxAbsK : NaN,
    count,
  };
}

/**
 * Builds a comprehensive Stage B1 verification report for any DevelopableParams configuration.
 */
export function buildDevelopableReport(
  params: DevelopableParams
): DevelopableVerificationReport {
  const inputCheck = validateDevelopableParams(params);
  if (inputCheck.status !== 'OK') {
    return {
      params,
      inputValidation: 'INVALID_DOMAIN',
      inputErrors: inputCheck.errors,
      regularityStatus: 'NOT_EVALUATED',
      minOnePlusTEtaPrime: NaN,
      maxAbsWEtaPrime: NaN,
      maxAbsKAnalytical: NaN,
      rmsKDiscrete: NaN,
      maxAbsKDiscrete: NaN,
      gaussBonnetResidual: NaN,
      exactArea2wL: NaN,
      quadratureArea: NaN,
      discreteMeshArea: NaN,
      rulingLengthIntegralNoF: NaN,
      areaRelDiffQuadVsExact: NaN,
      areaRelDiffMeshVsExact: NaN,
      closure: {
        positionGap: NaN,
        positionGapRel: NaN,
        tangentGap: NaN,
        binormalDot: NaN,
        rulingEndpointDot: NaN,
        etaDiff: NaN,
        etaSum: NaN,
        isCenterlineClosed: false,
        topologyStatus: 'OPEN / NOT VERIFIED',
        diagnosticNote: 'Invalid input domain.',
      },
      topologyStatus: 'OPEN / NOT VERIFIED',
      epistemicStatus: 'NOT_EVALUATED',
    };
  }

  const integration = integrateBishopDarbouxFrame(params);
  const reg = evaluateStripRegularity(integration);
  const mesh = buildOpenDevelopableMesh(integration);

  let maxAbsKAnalytical = 0;
  for (let i = 0; i < mesh.analyticalK.length; i++) {
    const k = mesh.analyticalK[i];
    if (Number.isFinite(k) && Math.abs(k) > maxAbsKAnalytical) {
      maxAbsKAnalytical = Math.abs(k);
    }
  }
  if (!reg.isRegular || !mesh.isRegular) {
    maxAbsKAnalytical = NaN;
  }

  const discKStats = computeInteriorRmsKDiscrete(
    mesh.discreteFields.isBoundary,
    mesh.discreteFields.gaussianCurvature
  );
  const exactArea2wL = 2 * params.w * params.L;
  const quadratureArea = reg.isRegular
    ? computeDevelopableGaussLegendreArea(params, integration, 24)
    : NaN;
  const discreteMeshArea = mesh.discreteFields.summary.totalDiscreteArea;
  const rulingLengthIntegralNoF = computeRulingLengthIntegralNoF(params, 32);

  const areaRelDiffQuadVsExact =
    Number.isFinite(quadratureArea) && exactArea2wL > 0
      ? Math.abs(quadratureArea - exactArea2wL) / exactArea2wL
      : NaN;
  const areaRelDiffMeshVsExact =
    Number.isFinite(discreteMeshArea) && exactArea2wL > 0
      ? Math.abs(discreteMeshArea - exactArea2wL) / exactArea2wL
      : NaN;

  const closure = evaluateClosureDiagnostics(integration);
  const isRegularOverall = reg.isRegular && mesh.isRegular && mesh.discreteFields.summary.isValid;

  const epistemicStatus = !isRegularOverall
    ? 'SINGULAR'
    : Number.isFinite(maxAbsKAnalytical) &&
      maxAbsKAnalytical <= 1e-12 &&
      Number.isFinite(areaRelDiffQuadVsExact) &&
      areaRelDiffQuadVsExact <= 1e-8
    ? 'VERIFIED_OPEN_GEOMETRY'
    : 'NOT_EVALUATED';

  return {
    params,
    inputValidation: 'OK',
    inputErrors: [],
    regularityStatus: isRegularOverall ? 'REGULAR' : 'SINGULAR_RULING_DEGENERACY',
    minOnePlusTEtaPrime: Math.min(reg.minOnePlusTEtaPrime, mesh.minOnePlusTEtaPrime),
    maxAbsWEtaPrime: reg.maxAbsWEtaPrime,
    maxAbsKAnalytical,
    rmsKDiscrete: discKStats.rmsK,
    maxAbsKDiscrete: discKStats.maxAbsK,
    gaussBonnetResidual: mesh.discreteFields.summary.gaussBonnetResidual,
    exactArea2wL,
    quadratureArea,
    discreteMeshArea,
    rulingLengthIntegralNoF,
    areaRelDiffQuadVsExact,
    areaRelDiffMeshVsExact,
    closure,
    topologyStatus: 'OPEN / NOT VERIFIED',
    epistemicStatus,
  };
}

/**
 * Evaluates exact analytical circle trajectory for planar_circle_test:
 * R = L / (2*pi), r(0)=(0,0,0), t(0)=(1,0,0), u1(0)=(0,1,0), u2(0)=(0,0,1).
 */
export function evaluateExactPlanarCircle(s: number, L: number): { r: Point3D; t: Point3D } {
  const R = L / (2 * Math.PI);
  const phi = s / R;
  return {
    r: {
      x: R * Math.sin(phi),
      y: R * (1 - Math.cos(phi)),
      z: 0,
    },
    t: {
      x: Math.cos(phi),
      y: Math.sin(phi),
      z: 0,
    },
  };
}

/**
 * Evaluates exact analytical circular helix trajectory for constant_helix_test
 * starting at r(0)=(0,0,0), t(0)=(1,0,0), n(0)=(0,1,0), b(0)=(0,0,1):
 *   k0 = kappa0, tau0 = eta0 * kappa0, omega = hypot(k0, tau0).
 */
export function evaluateExactConstantHelix(
  s: number,
  kappa0: number,
  eta0: number
): { r: Point3D; t: Point3D } {
  const tau0 = eta0 * kappa0;
  const omega = Math.hypot(kappa0, tau0);
  if (omega <= 1e-15) {
    return { r: { x: s, y: 0, z: 0 }, t: { x: 1, y: 0, z: 0 } };
  }
  const cosOs = Math.cos(omega * s);
  const sinOs = Math.sin(omega * s);
  const kOverW = kappa0 / omega;
  const tOverW = tau0 / omega;

  // Derived by integrating t'(s) = k0*n, n' = -k0*t + tau0*b, b' = -tau0*n
  // with t(0)=(1,0,0), n(0)=(0,1,0), b(0)=(0,0,1):
  // t(s) = ((k0^2 cos(w s) + tau0^2)/w^2, (k0/w) sin(w s), (k0 tau0 / w^2)(1 - cos(w s)))
  const tx = (kappa0 * kappa0 * cosOs + tau0 * tau0) / (omega * omega);
  const ty = kOverW * sinOs;
  const tz = ((kappa0 * tau0) / (omega * omega)) * (1 - cosOs);

  const rx = (kappa0 * kappa0 * sinOs) / (omega * omega * omega) + (tOverW * tOverW) * s;
  const ry = (kappa0 / (omega * omega)) * (1 - cosOs);
  const rz = ((kappa0 * tau0) / (omega * omega)) * (s - sinOs / omega);

  return {
    r: { x: rx, y: ry, z: rz },
    t: { x: tx, y: ty, z: tz },
  };
}

/**
 * Runs the Stage B1 Developable Golden Test Suite (DGT-01 to DGT-07).
 * Strictly isolated from src/math/ R2.1 Golden Tests.
 */
export function runDevelopableGoldenTests(
  params: DevelopableParams
): DevelopableGoldenTestResult[] {
  const results: DevelopableGoldenTestResult[] = [];
  const inputCheck = validateDevelopableParams(params);

  if (inputCheck.status !== 'OK') {
    const errMsg = inputCheck.errors.join(' ');
    const ids: DevelopableGoldenTestResult['id'][] = [
      'DGT-01',
      'DGT-02',
      'DGT-03',
      'DGT-04',
      'DGT-05',
      'DGT-06',
      'DGT-07',
    ];
    return ids.map((id) => ({
      id,
      name: `${id} (Invalid Domain)`,
      status: 'FAILED',
      residual: null,
      tolerance: null,
      epistemicTag: 'OPEN-QUESTION',
      description: `Invalid parameters: ${errMsg}`,
    }));
  }

  const integration = integrateBishopDarbouxFrame(params);
  const reg = evaluateStripRegularity(integration);
  const mesh = buildOpenDevelopableMesh(integration);

  // DGT-01: Bishop-Darboux Frame Orthonormality & Multi-Step RK4 Convergence
  {
    const conv = integration.stepConvergence;
    const orthoTol = 1e-12;
    const driftTol = 1e-7;
    const posTol = 1e-8 * Math.max(1, params.L);
    const tanTol = 1e-8;

    const residual = Math.max(
      integration.maxOrthonormalityError,
      integration.maxNormTError,
      conv.diffMidToFinePos / Math.max(1, params.L),
      conv.diffMidToFineTan,
      conv.diffMidToFineTheta
    );
    const passed =
      integration.maxOrthonormalityError <= orthoTol &&
      integration.maxNormTError <= orthoTol &&
      integration.maxRawOrthonormalityDrift <= driftTol &&
      conv.converged &&
      conv.diffMidToFinePos <= posTol &&
      conv.diffMidToFineTan <= tanTol;

    const orderStr = conv.posAtMachineFloor
      ? 'machine-floor'
      : `${conv.posDecayRatio.toFixed(1)}x`;
    results.push({
      id: 'DGT-01',
      name: 'Bishop-Darboux Orthonormality & RK4 Step Convergence',
      status: passed ? 'PASSED' : 'FAILED',
      residual,
      tolerance: 1e-8,
      epistemicTag: 'VERIFIED-NUM',
      description:
        'Checks ||R^T R - I||_F <= 1e-12, pre-projection RK4 drift <= 1e-7, and 3-level step convergence (N -> 2N -> 4N) with RK4 order verification.',
      details: `postOrtho=${integration.maxOrthonormalityError.toExponential(2)}, rawDrift=${integration.maxRawOrthonormalityDrift.toExponential(2)}, posDiff(2N->4N)=${conv.diffMidToFinePos.toExponential(2)} (decay=${orderStr})`,
    });
  }

  // DGT-02: Switching Point (kappa = 0) Continuity & Independent Frenet-Serret Cross-Check
  {
    const activeAllFinite = integration.samples.every(
      (st) =>
        Number.isFinite(st.r.x) &&
        Number.isFinite(st.bSigned.x) &&
        Number.isFinite(st.nSigned.x) &&
        Number.isFinite(st.theta)
    );

    // Collect kappa = 0 switching crossings on active integration; fall back to inflection_switch_test only if active profile never crosses kappa = 0
    const collectSwitchCrossings = (intRes: DevelopableIntegrationResult) => {
      const crossings: Array<{ midKappa: number; bDot: number; nDot: number }> = [];
      const smps = intRes.samples;
      for (let idx = 1; idx < smps.length - 1; idx++) {
        const isSwitch =
          smps[idx].isSwitchingPoint || smps[idx - 1].kappa * smps[idx].kappa < 0;
        if (!isSwitch) continue;
        const prev = smps[idx - 1];
        const next = smps[idx + 1];
        crossings.push({
          midKappa: Math.abs(smps[idx].kappa),
          bDot: dot3(prev.bSigned, next.bSigned),
          nDot: dot3(prev.nSigned, next.nSigned),
        });
      }
      return crossings;
    };

    const activeCrossings = collectSwitchCrossings(integration);
    const hasActiveSwitch = integration.switchingPointsS.length > 0 && activeCrossings.length > 0;
    const switchRefParams = hasActiveSwitch
      ? params
      : DEVELOPABLE_PRESETS.find((p) => p.params.profileId === 'inflection_switch_test')!.params;
    const switchRefInt = hasActiveSwitch ? integration : integrateBishopDarbouxFrame(switchRefParams);
    const switchCrossings = hasActiveSwitch ? activeCrossings : collectSwitchCrossings(switchRefInt);
    const switchAllFinite = switchRefInt.samples.every(
      (st) =>
        Number.isFinite(st.r.x) &&
        Number.isFinite(st.bSigned.x) &&
        Number.isFinite(st.nSigned.x) &&
        Number.isFinite(st.theta)
    );
    const minBDotAcrossSwitch =
      switchCrossings.length > 0 ? Math.min(...switchCrossings.map((c) => c.bDot)) : -1;
    const minNDotAcrossSwitch =
      switchCrossings.length > 0 ? Math.min(...switchCrossings.map((c) => c.nDot)) : -1;

    // Find longest contiguous non-zero-kappa subinterval on active integration for independent Frenet-Serret cross-check
    const findFrenetSubinterval = (intRes: DevelopableIntegrationResult) => {
      let bestStart = -1;
      let bestEnd = -1;
      let curStart = -1;
      for (let i = 0; i < intRes.samples.length; i++) {
        if (Math.abs(intRes.samples[i].kappa) >= 0.05) {
          if (curStart === -1) curStart = i;
          if (i - curStart > bestEnd - bestStart) {
            bestStart = curStart;
            bestEnd = i;
          }
        } else {
          curStart = -1;
        }
      }
      return bestEnd - bestStart >= 4 ? { startIdx: bestStart, endIdx: bestEnd } : null;
    };

    const activeSub = findFrenetSubinterval(integration);
    const fsParams = activeSub ? params : switchRefParams;
    const fsInt = activeSub ? integration : switchRefInt;
    const fsSub = activeSub ?? findFrenetSubinterval(switchRefInt)!;

    // Trim 1 sample inside if near switching edge to ensure |kappa| stays strictly away from 0
    const startIdx = Math.min(fsSub.startIdx + 1, fsSub.endIdx - 2);
    const endIdx = Math.max(startIdx + 2, fsSub.endIdx - 1);
    const fStart = fsInt.samples[startIdx];
    const fEndBishop = fsInt.samples[endIdx];
    const fEndFrenet = integrateFrenetSerretSubinterval(
      fStart.s,
      fEndBishop.s,
      { r: fStart.r, t: fStart.t, n: fStart.nSigned, b: fStart.bSigned },
      fsParams,
      Math.max(128, (endIdx - startIdx) * Math.max(4, fsParams.odeSubsteps))
    );

    const fsCrossErr = Math.max(
      dist3(fEndBishop.r, fEndFrenet.r) / fsParams.L,
      dist3(fEndBishop.t, fEndFrenet.t),
      dist3(fEndBishop.nSigned, fEndFrenet.n),
      dist3(fEndBishop.bSigned, fEndFrenet.b)
    );

    const tol = 1e-6;
    const passed =
      activeAllFinite &&
      switchAllFinite &&
      switchCrossings.length > 0 &&
      minBDotAcrossSwitch > 0.9 &&
      minNDotAcrossSwitch > 0.9 &&
      fsCrossErr <= tol;

    results.push({
      id: 'DGT-02',
      name: 'Zero-Curvature Switching Continuity & Frenet Cross-Check',
      status: passed ? 'PASSED' : 'FAILED',
      residual: fsCrossErr,
      tolerance: tol,
      epistemicTag: 'VERIFIED-NUM',
      description:
        'Verifies smooth passage through kappa=0 without NaN or pi-flip and cross-checks Bishop-Darboux against independent Frenet-Serret RK4 on the active non-zero-kappa subinterval.',
      details: `switchSource=${hasActiveSwitch ? 'active' : 'inflection-ref'}, minBDot=${minBDotAcrossSwitch.toFixed(6)}, frenetSource=${activeSub ? 'active' : 'ref'}, Bishop-vs-Frenet err=${fsCrossErr.toExponential(2)}`,
    });
  }

  // DGT-03: First Fundamental Form (E, F, G, D) vs Central Finite Differences & Normal Orthogonality
  {
    const testS = [0.2 * params.L, 0.5 * params.L, 0.8 * params.L];
    const testT = [-0.6 * params.w, 0, 0.6 * params.w];
    let maxDerivErr = 0;
    let maxMetricErr = 0;
    let maxOrthoErr = 0;
    let maxFormDiff = 0;
    let allRegularChecked = true;

    for (const s of testS) {
      const frame = evaluateFrameAtArbitraryS(s, integration);
      for (const tc of testT) {
        const m = evaluateSurfaceMetricsFromFrame(frame, tc);
        if (!m.isRegular) {
          allRegularChecked = false;
          continue;
        }
        const fd = verifyMetricFiniteDifferences(s, tc, integration, 1e-5, 1e-5);
        maxDerivErr = Math.max(maxDerivErr, fd.maxDerivDiff);
        maxMetricErr = Math.max(maxMetricErr, fd.maxMetricDiff);

        const orthoXs = Math.abs(dot3(m.xs, m.normal));
        const orthoXt = Math.abs(dot3(m.xt, m.normal));
        maxOrthoErr = Math.max(maxOrthoErr, orthoXs, orthoXt);

        const expectedD = m.onePlusTEtaPrime * m.onePlusTEtaPrime;
        const expectedF = frame.eta * m.onePlusTEtaPrime;
        const expectedG = 1 + frame.eta * frame.eta;
        maxFormDiff = Math.max(
          maxFormDiff,
          Math.abs(m.D - expectedD),
          Math.abs(m.F - expectedF),
          Math.abs(m.G - expectedG),
          Math.abs(m.f),
          Math.abs(m.g)
        );
      }
    }

    const residual = Math.max(maxDerivErr, maxMetricErr, maxOrthoErr, maxFormDiff);
    const tol = 1e-6;
    const passed = allRegularChecked && Number.isFinite(residual) && residual <= tol;

    results.push({
      id: 'DGT-03',
      name: 'First Fundamental Form & Central FD Verification',
      status: passed ? 'PASSED' : 'FAILED',
      residual: Number.isFinite(residual) ? residual : null,
      tolerance: tol,
      epistemicTag: 'VERIFIED-NUM',
      description:
        'Cross-checks E=(1+t eta\')^2, F=eta(1+t eta\'), G=1+eta^2, D=(1+t eta\')^2 against independent central finite differences of x(s,t) and normal orthogonality.',
      details: `maxDerivDiff=${maxDerivErr.toExponential(2)}, maxMetricDiff=${maxMetricErr.toExponential(2)}, maxOrtho=${maxOrthoErr.toExponential(2)}`,
    });
  }

  // DGT-04: Developability (K = 0 Analytically & Independent Discrete Angle-Defect Refinement)
  {
    let maxAbsK = 0;
    for (let i = 0; i < mesh.analyticalK.length; i++) {
      const k = mesh.analyticalK[i];
      if (!Number.isFinite(k)) {
        maxAbsK = Infinity;
      } else if (Math.abs(k) > maxAbsK) {
        maxAbsK = Math.abs(k);
      }
    }

    const discSummary = mesh.discreteFields.summary;
    const discActive = computeInteriorRmsKDiscrete(
      mesh.discreteFields.isBoundary,
      mesh.discreteFields.gaussianCurvature
    );

    // Compare against coarser half-grid (or double-grid) for discrete K -> 0 convergence
    const useCoarser = params.ns >= 32 && params.nt >= 8;
    const altNs = useCoarser ? Math.max(16, Math.floor(params.ns / 2)) : params.ns * 2;
    const rawHalfNt = Math.max(4, Math.floor(params.nt / 2));
    const altNt = useCoarser ? (rawHalfNt % 2 === 0 ? rawHalfNt : rawHalfNt + 1) : params.nt * 2;
    const altMesh = buildOpenDevelopableMesh(
      integrateBishopDarbouxFrame({ ...params, ns: altNs, nt: altNt })
    );
    const discAlt = computeInteriorRmsKDiscrete(
      altMesh.discreteFields.isBoundary,
      altMesh.discreteFields.gaussianCurvature
    );

    const fineRmsK = useCoarser ? discActive.rmsK : discAlt.rmsK;
    const coarseRmsK = useCoarser ? discAlt.rmsK : discActive.rmsK;
    const decayRatioK = fineRmsK > 1e-13 ? coarseRmsK / fineRmsK : Infinity;
    const kConvergesToZero = fineRmsK <= 1e-11 || decayRatioK > 2.0;

    const gbTol = 1e-10;
    const passed =
      reg.isRegular &&
      mesh.isRegular &&
      discSummary.isValid &&
      maxAbsK <= 1e-13 &&
      discSummary.gaussBonnetResidual <= gbTol &&
      kConvergesToZero;

    results.push({
      id: 'DGT-04',
      name: 'Developability (K_ana = 0 & Discrete K_disc -> 0)',
      status: passed ? 'PASSED' : 'FAILED',
      residual: Number.isFinite(maxAbsK) ? Math.max(maxAbsK, discSummary.gaussBonnetResidual) : null,
      tolerance: gbTol,
      epistemicTag: 'VERIFIED-NUM',
      description:
        'Verifies analytical K=0, independent discrete mesh angle-defect K_disc convergence toward 0 under refinement, and discrete Gauss-Bonnet sum = 2pi chi.',
      details: `max|K_ana|=${maxAbsK.toExponential(2)}, RMS(K_disc)=${discActive.rmsK.toExponential(2)} (decay=${Number.isFinite(decayRatioK) ? decayRatioK.toFixed(2) + 'x' : 'exact-flat'}), GB_res=${discSummary.gaussBonnetResidual.toExponential(2)}`,
    });
  }

  // DGT-05: Exact Area Law A = 2wL (GL Quadrature vs 2wL vs O(h^2) Mesh Convergence)
  {
    const exactArea = 2 * params.w * params.L;
    const glArea = reg.isRegular ? computeDevelopableGaussLegendreArea(params, integration, 24) : NaN;
    const glRelErr = Number.isFinite(glArea) ? Math.abs(glArea - exactArea) / exactArea : Infinity;

    const activeMeshArea = mesh.discreteFields.summary.totalDiscreteArea;
    const activeMeshRelErr = Math.abs(activeMeshArea - exactArea) / exactArea;

    const useCoarser = params.ns >= 32 && params.nt >= 8;
    const altNs = useCoarser ? Math.max(16, Math.floor(params.ns / 2)) : params.ns * 2;
    const rawHalfNt = Math.max(4, Math.floor(params.nt / 2));
    const altNt = useCoarser ? (rawHalfNt % 2 === 0 ? rawHalfNt : rawHalfNt + 1) : params.nt * 2;
    const altMesh = buildOpenDevelopableMesh(
      integrateBishopDarbouxFrame({ ...params, ns: altNs, nt: altNt })
    );
    const altMeshRelErr =
      Math.abs(altMesh.discreteFields.summary.totalDiscreteArea - exactArea) / exactArea;

    const fineErr = useCoarser ? activeMeshRelErr : altMeshRelErr;
    const coarseErr = useCoarser ? altMeshRelErr : activeMeshRelErr;
    const decayArea = fineErr > 1e-13 ? coarseErr / fineErr : Infinity;
    const areaConverges = fineErr <= 1e-11 || decayArea > 3.5;

    // Verify F != 0 contrast directly on active params when active eta is non-trivial;
    // fall back to constant_helix_test only when active eta == 0 (e.g. planar presets).
    const maxAbsEtaActive = Math.max(...integration.samples.map((st) => Math.abs(st.eta)));
    const useActiveForContrast = maxAbsEtaActive > 0.25;
    const contrastParams = useActiveForContrast
      ? params
      : DEVELOPABLE_PRESETS.find((p) => p.params.profileId === 'constant_helix_test')!.params;
    const contrastInt = useActiveForContrast ? integration : integrateBishopDarbouxFrame(contrastParams);
    const contrastExact = 2 * contrastParams.w * contrastParams.L;
    const contrastGL = useActiveForContrast
      ? glArea
      : computeDevelopableGaussLegendreArea(contrastParams, contrastInt, 16);
    const contrastNoF = computeRulingLengthIntegralNoF(contrastParams, 24);
    const contrastMatches2wL = Math.abs(contrastGL - contrastExact) / contrastExact <= 1e-9;
    const contrastValid = Math.abs(contrastNoF - contrastExact) / contrastExact > 0.1;

    const tol = 1e-9;
    const passed =
      reg.isRegular &&
      mesh.isRegular &&
      glRelErr <= tol &&
      activeMeshRelErr <= Math.max(5e-3, 15 / (params.ns * params.nt)) &&
      areaConverges &&
      contrastMatches2wL &&
      contrastValid;

    results.push({
      id: 'DGT-05',
      name: 'Area Law A = 2wL (GL Quadrature & O(h^2) Mesh Convergence)',
      status: passed ? 'PASSED' : 'FAILED',
      residual: Number.isFinite(glRelErr) ? glRelErr : null,
      tolerance: tol,
      epistemicTag: 'PROVEN',
      description:
        'Verifies integral sqrt(EG-F^2) ds dt = 2wL even when eta != 0, O(h^2) discrete mesh convergence (~4x), and contrast with naive F=0 integral.',
      details: `2wL=${exactArea.toFixed(6)}, GL=${glArea.toFixed(6)}, Mesh=${activeMeshArea.toFixed(6)} (decay=${Number.isFinite(decayArea) ? decayArea.toFixed(2) + 'x' : 'exact'}), noF(${useActiveForContrast ? 'active' : 'helix'})=${contrastNoF.toFixed(3)} vs 2wL=${contrastExact.toFixed(3)}`,
    });
  }

  // DGT-06: Regularity Guard |w * eta'(s)| < 1 & Edge-of-Regression Singular Detection
  {
    const maxAbsEtaPrimeActive = Math.max(
      ...integration.samples.map((st) => Math.abs(st.etaPrime))
    );
    const singularParams: DevelopableParams =
      maxAbsEtaPrimeActive > 1e-6
        ? {
            ...params,
            w: 1.5 / maxAbsEtaPrimeActive, // Forces max |w * eta'| = 1.5 > 1 on active profile
          }
        : {
            ...DEVELOPABLE_PRESETS.find((p) => p.params.profileId === 'inflection_switch_test')!
              .params,
            w: 1.2,
            etaAmp: 2.0, // max |w * eta'| ~ 1.508 > 1
          };
    const singInt = integrateBishopDarbouxFrame(singularParams);
    const singReg = evaluateStripRegularity(singInt);
    const singMesh = buildOpenDevelopableMesh(singInt);
    const singArea = computeDevelopableGaussLegendreArea(singularParams, singInt, 16);

    const singularProperlyRejected =
      singReg.isRegular === false &&
      singReg.maxAbsWEtaPrime > 1.0 &&
      singMesh.isRegular === false &&
      Number.isNaN(singArea);

    const passed =
      reg.isRegular &&
      mesh.isRegular &&
      reg.maxAbsWEtaPrime < 1.0 &&
      reg.minOnePlusTEtaPrime > 0 &&
      singularProperlyRejected;

    results.push({
      id: 'DGT-06',
      name: 'Regularity |w eta\'(s)| < 1 & Degeneracy Guard',
      status: passed ? 'PASSED' : 'FAILED',
      residual: reg.maxAbsWEtaPrime,
      tolerance: 1.0,
      epistemicTag: 'PROVEN',
      description:
        'Verifies active configuration satisfies |w eta\'(s)| < 1 and singular negative control (max |w eta\'| >= 1.5) strictly rejects regularity without fabricating normals.',
      details: `active max|w*eta'|=${reg.maxAbsWEtaPrime.toFixed(4)}, singularControl max|w*eta'|=${singReg.maxAbsWEtaPrime.toFixed(4)} (rejected=${singularProperlyRejected})`,
    });
  }

  // DGT-07: Analytical Baselines (Circle, Helix, Inflection) & OPEN / NOT VERIFIED Guard
  {
    // Evaluate passed params directly whenever profileId matches an exact closed-form family;
    // otherwise verify canonical presets for full baseline coverage.
    const useActiveCircle = params.profileId === 'planar_circle_test';
    const circParams = useActiveCircle
      ? params
      : DEVELOPABLE_PRESETS.find((p) => p.params.profileId === 'planar_circle_test')!.params;
    const circInt = useActiveCircle ? integration : integrateBishopDarbouxFrame(circParams);
    let maxCircPosErr = 0;
    let maxCircTanErr = 0;
    for (const st of circInt.samples) {
      const exact = evaluateExactPlanarCircle(st.s, circParams.L);
      maxCircPosErr = Math.max(maxCircPosErr, dist3(st.r, exact.r) / circParams.L);
      maxCircTanErr = Math.max(maxCircTanErr, dist3(st.t, exact.t));
    }
    const circEnd = circInt.samples[circInt.samples.length - 1];
    const circStart = circInt.samples[0];
    const circClosureErr = dist3(circEnd.r, circStart.r) / circParams.L;

    const useActiveHelix = params.profileId === 'constant_helix_test';
    const helixParams = useActiveHelix
      ? params
      : DEVELOPABLE_PRESETS.find((p) => p.params.profileId === 'constant_helix_test')!.params;
    const helixInt = useActiveHelix ? integration : integrateBishopDarbouxFrame(helixParams);
    let maxHelixPosErr = 0;
    let maxHelixTanErr = 0;
    for (const st of helixInt.samples) {
      const exact = evaluateExactConstantHelix(st.s, helixParams.kappa0, helixParams.eta0);
      maxHelixPosErr = Math.max(maxHelixPosErr, dist3(st.r, exact.r) / helixParams.L);
      maxHelixTanErr = Math.max(maxHelixTanErr, dist3(st.t, exact.t));
    }

    const useActiveInfPlanar = params.profileId === 'planar_inflection_test';
    const infPlanarParams = useActiveInfPlanar
      ? params
      : DEVELOPABLE_PRESETS.find((p) => p.params.profileId === 'planar_inflection_test')!.params;
    const infPlanarInt = useActiveInfPlanar
      ? integration
      : integrateBishopDarbouxFrame(infPlanarParams);
    let maxInfTanErr = 0;
    for (const st of infPlanarInt.samples) {
      const alpha =
        ((infPlanarParams.kappaAmp * infPlanarParams.L) / Math.PI) *
        Math.sin((Math.PI * st.s) / infPlanarParams.L);
      const tExact: Point3D = { x: Math.cos(alpha), y: Math.sin(alpha), z: 0 };
      maxInfTanErr = Math.max(maxInfTanErr, dist3(st.t, tExact));
    }

    // Strict OPEN / NOT VERIFIED guard in Stage B1
    const closureActive = evaluateClosureDiagnostics(integration);
    const closureGuardOk = closureActive.topologyStatus === 'OPEN / NOT VERIFIED';

    const maxBaselineErr = Math.max(
      maxCircPosErr,
      maxCircTanErr,
      circClosureErr,
      maxHelixPosErr,
      maxHelixTanErr,
      maxInfTanErr
    );
    const tol = 1e-8;
    const passed = maxBaselineErr <= tol && closureGuardOk;

    results.push({
      id: 'DGT-07',
      name: 'Analytical Baselines (Circle, Helix, Inflection) & Open Guard',
      status: passed ? 'PASSED' : 'FAILED',
      residual: maxBaselineErr,
      tolerance: tol,
      epistemicTag: 'VERIFIED-NUM',
      description:
        'Cross-checks ODE integrator against exact closed-form Circle, Constant Helix, and Planar Inflection trajectories (using active params directly when matching) and enforces OPEN / NOT VERIFIED topology status.',
      details: `circlePosErr=${maxCircPosErr.toExponential(2)}, helixPosErr=${maxHelixPosErr.toExponential(2)}, helixTanErr=${maxHelixTanErr.toExponential(2)}, infTanErr=${maxInfTanErr.toExponential(2)}, status=${closureActive.topologyStatus}`,
    });
  }

  return results;
}
