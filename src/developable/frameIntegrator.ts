/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { evaluateProfile, SWITCHING_KAPPA_TOLERANCE, validateDevelopableParams } from './profiles';
import type {
  BishopFrameState,
  DevelopableIntegrationResult,
  DevelopableParams,
  OdeConvergenceSummary,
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

function norm(a: Point3D): number {
  return Math.hypot(a.x, a.y, a.z);
}

function sub(a: Point3D, b: Point3D): Point3D {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function scale(a: Point3D, s: number): Point3D {
  return { x: a.x * s, y: a.y * s, z: a.z * s };
}

function normalizeVec(a: Point3D): Point3D {
  const len = norm(a);
  if (len <= 1e-30 || !Number.isFinite(len)) {
    return { x: NaN, y: NaN, z: NaN };
  }
  return { x: a.x / len, y: a.y / len, z: a.z / len };
}

/**
 * Computes Frobenius norm ||R^T R - I_3||_F for R = [t, u1, u2].
 */
export function computeFrameOrthonormalityError(t: Point3D, u1: Point3D, u2: Point3D): number {
  const g00 = dot(t, t) - 1;
  const g11 = dot(u1, u1) - 1;
  const g22 = dot(u2, u2) - 1;
  const g01 = dot(t, u1);
  const g02 = dot(t, u2);
  const g12 = dot(u1, u2);
  return Math.sqrt(
    g00 * g00 +
      g11 * g11 +
      g22 * g22 +
      2 * (g01 * g01 + g02 * g02 + g12 * g12)
  );
}

/**
 * Maps Bishop frame (t, u1, u2) and cumulative torsion angle theta(s)
 * to continuous signed Frenet-Darboux vectors (nSigned, bSigned):
 *   nSigned =  cos(theta)*u1 + sin(theta)*u2
 *   bSigned = -sin(theta)*u1 + cos(theta)*u2
 * Right-handed: t x nSigned = bSigned.
 */
export function bishopToSignedFrenet(
  u1: Point3D,
  u2: Point3D,
  theta: number
): { nSigned: Point3D; bSigned: Point3D } {
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  return {
    nSigned: {
      x: c * u1.x + s * u2.x,
      y: c * u1.y + s * u2.y,
      z: c * u1.z + s * u2.z,
    },
    bSigned: {
      x: -s * u1.x + c * u2.x,
      y: -s * u1.y + c * u2.y,
      z: -s * u1.z + c * u2.z,
    },
  };
}

// State vector layout (13 components):
// [0..2]: r, [3..5]: t, [6..8]: u1, [9..11]: u2, [12]: theta
type StateVec = Float64Array;

function createInitialStateVec(): StateVec {
  const y = new Float64Array(13);
  // r(0) = (0,0,0), t(0) = (1,0,0), u1(0) = (0,1,0), u2(0) = (0,0,1), theta(0) = 0
  y[3] = 1;
  y[7] = 1;
  y[11] = 1;
  return y;
}

function bishopDarbouxRhs(s: number, y: StateVec, params: DevelopableParams, out: StateVec): void {
  const prof = evaluateProfile(s, params);
  const theta = y[12];
  const k1 = prof.kappa * Math.cos(theta);
  const k2 = prof.kappa * Math.sin(theta);

  const tx = y[3];
  const ty = y[4];
  const tz = y[5];
  const u1x = y[6];
  const u1y = y[7];
  const u1z = y[8];
  const u2x = y[9];
  const u2y = y[10];
  const u2z = y[11];

  // r' = t
  out[0] = tx;
  out[1] = ty;
  out[2] = tz;

  // t' = k1 * u1 + k2 * u2
  out[3] = k1 * u1x + k2 * u2x;
  out[4] = k1 * u1y + k2 * u2y;
  out[5] = k1 * u1z + k2 * u2z;

  // u1' = -k1 * t
  out[6] = -k1 * tx;
  out[7] = -k1 * ty;
  out[8] = -k1 * tz;

  // u2' = -k2 * t
  out[9] = -k2 * tx;
  out[10] = -k2 * ty;
  out[11] = -k2 * tz;

  // theta' = tau = eta * kappa
  out[12] = prof.tau;
}

function rk4Step(
  s: number,
  h: number,
  y: StateVec,
  params: DevelopableParams,
  k1Buf: StateVec,
  k2Buf: StateVec,
  k3Buf: StateVec,
  k4Buf: StateVec,
  tmpBuf: StateVec
): void {
  bishopDarbouxRhs(s, y, params, k1Buf);

  for (let i = 0; i < 13; i++) tmpBuf[i] = y[i] + 0.5 * h * k1Buf[i];
  bishopDarbouxRhs(s + 0.5 * h, tmpBuf, params, k2Buf);

  for (let i = 0; i < 13; i++) tmpBuf[i] = y[i] + 0.5 * h * k2Buf[i];
  bishopDarbouxRhs(s + 0.5 * h, tmpBuf, params, k3Buf);

  for (let i = 0; i < 13; i++) tmpBuf[i] = y[i] + h * k3Buf[i];
  bishopDarbouxRhs(s + h, tmpBuf, params, k4Buf);

  const h6 = h / 6;
  for (let i = 0; i < 13; i++) {
    y[i] += h6 * (k1Buf[i] + 2 * k2Buf[i] + 2 * k3Buf[i] + k4Buf[i]);
  }
}

function orthonormalizeStateVec(y: StateVec): { rawDrift: number; postError: number } {
  const tRaw: Point3D = { x: y[3], y: y[4], z: y[5] };
  const u1Raw: Point3D = { x: y[6], y: y[7], z: y[8] };
  const u2Raw: Point3D = { x: y[9], y: y[10], z: y[11] };
  const rawDrift = computeFrameOrthonormalityError(tRaw, u1Raw, u2Raw);

  const tNorm = normalizeVec(tRaw);
  const u1Proj = sub(u1Raw, scale(tNorm, dot(u1Raw, tNorm)));
  const u1Norm = normalizeVec(u1Proj);
  // Enforce right-handedness t x u1 = u2
  const u2Norm = normalizeVec(cross(tNorm, u1Norm));

  y[3] = tNorm.x;
  y[4] = tNorm.y;
  y[5] = tNorm.z;
  y[6] = u1Norm.x;
  y[7] = u1Norm.y;
  y[8] = u1Norm.z;
  y[9] = u2Norm.x;
  y[10] = u2Norm.y;
  y[11] = u2Norm.z;

  const postError = computeFrameOrthonormalityError(tNorm, u1Norm, u2Norm);
  return { rawDrift, postError };
}

function stateVecToBishopFrame(
  s: number,
  y: StateVec,
  params: DevelopableParams,
  rawDrift: number,
  postError: number
): BishopFrameState {
  const r: Point3D = { x: y[0], y: y[1], z: y[2] };
  const t: Point3D = { x: y[3], y: y[4], z: y[5] };
  const u1: Point3D = { x: y[6], y: y[7], z: y[8] };
  const u2: Point3D = { x: y[9], y: y[10], z: y[11] };
  const theta = y[12];
  const { nSigned, bSigned } = bishopToSignedFrenet(u1, u2, theta);
  const prof = evaluateProfile(s, params);

  return {
    s,
    r,
    t,
    u1,
    u2,
    theta,
    nSigned,
    bSigned,
    kappa: prof.kappa,
    eta: prof.eta,
    etaPrime: prof.etaPrime,
    etaDoublePrime: prof.etaDoublePrime,
    tau: prof.tau,
    isSwitchingPoint: Math.abs(prof.kappa) <= SWITCHING_KAPPA_TOLERANCE,
    rawOrthonormalityDrift: rawDrift,
    orthonormalityError: postError,
  };
}

function integrateEndpointOnly(params: DevelopableParams, totalSteps: number): StateVec {
  const y = createInitialStateVec();
  const h = params.L / totalSteps;
  const k1 = new Float64Array(13);
  const k2 = new Float64Array(13);
  const k3 = new Float64Array(13);
  const k4 = new Float64Array(13);
  const tmp = new Float64Array(13);

  for (let step = 0; step < totalSteps; step++) {
    rk4Step(step * h, h, y, params, k1, k2, k3, k4, tmp);
    orthonormalizeStateVec(y);
  }
  return y;
}

/**
 * Integrates the Bishop-Darboux ODE system across s in [0, L] using RK4,
 * recording ns + 1 grid samples and performing an explicit 3-level step-refinement
 * convergence check (N -> 2N -> 4N) independent of Gram-Schmidt projection.
 */
export function integrateBishopDarbouxFrame(params: DevelopableParams): DevelopableIntegrationResult {
  const val = validateDevelopableParams(params);
  if (val.status !== 'OK') {
    throw new Error(`Invalid developable parameters: ${val.errors.join(' ')}`);
  }

  const ns = params.ns;
  const substeps = params.odeSubsteps;
  const odeStepsTotal = ns * substeps;
  const h = params.L / odeStepsTotal;

  const y = createInitialStateVec();
  const k1 = new Float64Array(13);
  const k2 = new Float64Array(13);
  const k3 = new Float64Array(13);
  const k4 = new Float64Array(13);
  const tmp = new Float64Array(13);

  const samples: BishopFrameState[] = new Array(ns + 1);
  samples[0] = stateVecToBishopFrame(0, y, params, 0, 0);

  let maxRawOrthonormalityDrift = 0;
  let maxOrthonormalityError = 0;
  let maxNormTError = 0;
  const switchingPointsS: number[] = [];
  if (samples[0].isSwitchingPoint) switchingPointsS.push(0);

  for (let i = 0; i < ns; i++) {
    let lastRawDrift = 0;
    let lastPostErr = 0;
    for (let j = 0; j < substeps; j++) {
      const stepIdx = i * substeps + j;
      const sCurr = stepIdx * h;
      rk4Step(sCurr, h, y, params, k1, k2, k3, k4, tmp);
      const ortho = orthonormalizeStateVec(y);
      lastRawDrift = ortho.rawDrift;
      lastPostErr = ortho.postError;
      if (lastRawDrift > maxRawOrthonormalityDrift) maxRawOrthonormalityDrift = lastRawDrift;
      if (lastPostErr > maxOrthonormalityError) maxOrthonormalityError = lastPostErr;
      const tLenErr = Math.abs(Math.hypot(y[3], y[4], y[5]) - 1);
      if (tLenErr > maxNormTError) maxNormTError = tLenErr;
    }

    const sNext = ((i + 1) / ns) * params.L;
    const sample = stateVecToBishopFrame(sNext, y, params, lastRawDrift, lastPostErr);
    samples[i + 1] = sample;

    if (sample.isSwitchingPoint) {
      switchingPointsS.push(sNext);
    } else if (samples[i].kappa * sample.kappa < 0) {
      // Linear root bracket estimate for sign-crossing switching point
      const denom = Math.abs(samples[i].kappa) + Math.abs(sample.kappa);
      const frac = denom > 0 ? Math.abs(samples[i].kappa) / denom : 0.5;
      switchingPointsS.push(samples[i].s + frac * (sNext - samples[i].s));
    }
  }

  // Independent multi-step RK4 convergence check: N -> 2N -> 4N
  const coarseSteps = odeStepsTotal;
  const midSteps = odeStepsTotal * 2;
  const fineSteps = odeStepsTotal * 4;

  const yCoarse = y; // Exact endpoint at N = odeStepsTotal
  const yMid = integrateEndpointOnly(params, midSteps);
  const yFine = integrateEndpointOnly(params, fineSteps);

  const diffCoarseToMidPos = Math.hypot(
    yMid[0] - yCoarse[0],
    yMid[1] - yCoarse[1],
    yMid[2] - yCoarse[2]
  );
  const diffMidToFinePos = Math.hypot(
    yFine[0] - yMid[0],
    yFine[1] - yMid[1],
    yFine[2] - yMid[2]
  );
  const diffCoarseToMidTan = Math.hypot(
    yMid[3] - yCoarse[3],
    yMid[4] - yCoarse[4],
    yMid[5] - yCoarse[5]
  );
  const diffMidToFineTan = Math.hypot(
    yFine[3] - yMid[3],
    yFine[4] - yMid[4],
    yFine[5] - yMid[5]
  );
  const diffMidToFineTheta = Math.abs(yFine[12] - yMid[12]);

  const posFloor = 5e-13 * Math.max(1, params.L);
  const posAtMachineFloor =
    diffMidToFinePos <= posFloor && diffCoarseToMidPos <= 20 * posFloor;
  const posDecayRatio =
    diffMidToFinePos > posFloor ? diffCoarseToMidPos / diffMidToFinePos : Infinity;
  const posOrderVerified =
    posAtMachineFloor || (Number.isFinite(posDecayRatio) && posDecayRatio >= 10.0);

  const relPosTol = 1e-8 * Math.max(1, params.L);
  const converged =
    diffMidToFinePos <= relPosTol &&
    diffMidToFineTan <= 1e-8 &&
    diffMidToFineTheta <= 1e-8 &&
    posOrderVerified;

  const stepConvergence: OdeConvergenceSummary = {
    coarseSteps,
    midSteps,
    fineSteps,
    diffCoarseToMidPos,
    diffMidToFinePos,
    diffCoarseToMidTan,
    diffMidToFineTan,
    diffMidToFineTheta,
    posDecayRatio,
    posAtMachineFloor,
    posOrderVerified,
    converged,
  };

  return {
    params,
    samples,
    odeStepsTotal,
    maxRawOrthonormalityDrift,
    maxOrthonormalityError,
    maxNormTError,
    stepConvergence,
    switchingPointsS,
  };
}

/**
 * Evaluates a continuous BishopFrameState at arbitrary s in [0, L] by locating
 * the containing grid interval [s_i, s_{i+1}] and advancing forward from samples[i]
 * along the exact same RK4 substep grid size h_grid = L / (ns * odeSubsteps),
 * eliminating Math.round midpoint discontinuities for odd and even ns.
 */
export function evaluateFrameAtArbitraryS(
  sTarget: number,
  integration: DevelopableIntegrationResult
): BishopFrameState {
  const { params, samples } = integration;
  const ns = params.ns;
  const sClamped = Math.max(0, Math.min(params.L, sTarget));

  if (sClamped <= 0) return samples[0];
  if (sClamped >= params.L) return samples[ns];

  let intervalIdx = Math.min(ns - 1, Math.max(0, Math.floor((sClamped / params.L) * ns)));
  while (intervalIdx > 0 && sClamped < samples[intervalIdx].s) {
    intervalIdx--;
  }
  while (intervalIdx < ns - 1 && sClamped >= samples[intervalIdx + 1].s) {
    intervalIdx++;
  }

  const base = samples[intervalIdx];
  const next = samples[intervalIdx + 1];
  if (Math.abs(sClamped - base.s) <= 1e-15) {
    return base;
  }
  if (Math.abs(sClamped - next.s) <= 1e-15) {
    return next;
  }

  const y = new Float64Array(13);
  y[0] = base.r.x;
  y[1] = base.r.y;
  y[2] = base.r.z;
  y[3] = base.t.x;
  y[4] = base.t.y;
  y[5] = base.t.z;
  y[6] = base.u1.x;
  y[7] = base.u1.y;
  y[8] = base.u1.z;
  y[9] = base.u2.x;
  y[10] = base.u2.y;
  y[11] = base.u2.z;
  y[12] = base.theta;

  const k1 = new Float64Array(13);
  const k2 = new Float64Array(13);
  const k3 = new Float64Array(13);
  const k4 = new Float64Array(13);
  const tmp = new Float64Array(13);

  const substeps = Math.max(1, params.odeSubsteps);
  const hGrid = params.L / (ns * substeps);
  const ds = sClamped - base.s;
  const fullSubsteps = Math.min(substeps - 1, Math.max(0, Math.floor(ds / hGrid)));

  let sCurr = base.s;
  let lastOrtho = { rawDrift: base.rawOrthonormalityDrift, postError: base.orthonormalityError };

  for (let k = 0; k < fullSubsteps; k++) {
    rk4Step(sCurr, hGrid, y, params, k1, k2, k3, k4, tmp);
    lastOrtho = orthonormalizeStateVec(y);
    sCurr += hGrid;
  }

  const rem = sClamped - sCurr;
  if (rem > 1e-15) {
    rk4Step(sCurr, rem, y, params, k1, k2, k3, k4, tmp);
    lastOrtho = orthonormalizeStateVec(y);
  }

  return stateVecToBishopFrame(sClamped, y, params, lastOrtho.rawDrift, lastOrtho.postError);
}

/**
 * Independent classical Frenet-Serret RK4 integrator over a subinterval [sStart, sEnd]
 * strictly away from kappa = 0, used to cross-check Bishop-Darboux frame orientation & tau = theta'.
 */
export function integrateFrenetSerretSubinterval(
  sStart: number,
  sEnd: number,
  initial: { r: Point3D; t: Point3D; n: Point3D; b: Point3D },
  params: DevelopableParams,
  steps = 64
): { r: Point3D; t: Point3D; n: Point3D; b: Point3D } {
  const y = new Float64Array(12);
  y[0] = initial.r.x;
  y[1] = initial.r.y;
  y[2] = initial.r.z;
  y[3] = initial.t.x;
  y[4] = initial.t.y;
  y[5] = initial.t.z;
  y[6] = initial.n.x;
  y[7] = initial.n.y;
  y[8] = initial.n.z;
  y[9] = initial.b.x;
  y[10] = initial.b.y;
  y[11] = initial.b.z;

  const rhs = (s: number, state: Float64Array, out: Float64Array) => {
    const prof = evaluateProfile(s, params);
    const k = prof.kappa;
    const tau = prof.tau;
    const tx = state[3], ty = state[4], tz = state[5];
    const nx = state[6], ny = state[7], nz = state[8];
    const bx = state[9], by = state[10], bz = state[11];

    // r' = t
    out[0] = tx;
    out[1] = ty;
    out[2] = tz;
    // t' = kappa * n
    out[3] = k * nx;
    out[4] = k * ny;
    out[5] = k * nz;
    // n' = -kappa * t + tau * b
    out[6] = -k * tx + tau * bx;
    out[7] = -k * ty + tau * by;
    out[8] = -k * tz + tau * bz;
    // b' = -tau * n
    out[9] = -tau * nx;
    out[10] = -tau * ny;
    out[11] = -tau * nz;
  };

  const h = (sEnd - sStart) / steps;
  const k1 = new Float64Array(12);
  const k2 = new Float64Array(12);
  const k3 = new Float64Array(12);
  const k4 = new Float64Array(12);
  const tmp = new Float64Array(12);

  for (let step = 0; step < steps; step++) {
    const s = sStart + step * h;
    rhs(s, y, k1);
    for (let i = 0; i < 12; i++) tmp[i] = y[i] + 0.5 * h * k1[i];
    rhs(s + 0.5 * h, tmp, k2);
    for (let i = 0; i < 12; i++) tmp[i] = y[i] + 0.5 * h * k2[i];
    rhs(s + 0.5 * h, tmp, k3);
    for (let i = 0; i < 12; i++) tmp[i] = y[i] + h * k3[i];
    rhs(s + h, tmp, k4);
    for (let i = 0; i < 12; i++) {
      y[i] += (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
    }
    const tN = normalizeVec({ x: y[3], y: y[4], z: y[5] });
    const nRaw = { x: y[6], y: y[7], z: y[8] };
    const nN = normalizeVec(sub(nRaw, scale(tN, dot(nRaw, tN))));
    const bN = normalizeVec(cross(tN, nN));
    y[3] = tN.x; y[4] = tN.y; y[5] = tN.z;
    y[6] = nN.x; y[7] = nN.y; y[8] = nN.z;
    y[9] = bN.x; y[10] = bN.y; y[11] = bN.z;
  }

  return {
    r: { x: y[0], y: y[1], z: y[2] },
    t: { x: y[3], y: y[4], z: y[5] },
    n: { x: y[6], y: y[7], z: y[8] },
    b: { x: y[9], y: y[10], z: y[11] },
  };
}
