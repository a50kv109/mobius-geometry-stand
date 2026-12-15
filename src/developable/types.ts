/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Point3D } from '../types';

export type { Point3D };

export type DevelopableProfileId =
  | 'planar_circle_test'
  | 'constant_helix_test'
  | 'planar_inflection_test'
  | 'inflection_switch_test'
  | 'saddle_harmonic_test'
  | 'custom_harmonic';

export interface DevelopableParams {
  profileId: DevelopableProfileId;
  L: number;           // Centerline arclength L > 0
  w: number;           // Half-width w > 0 (full strip width W = 2w)
  ns: number;          // Grid intervals along s in [0, L] (>= 16)
  nt: number;          // Even grid intervals along t in [-w, w] (>= 4)
  odeSubsteps: number; // RK4 substeps per grid interval (>= 1)
  kappa0: number;      // Base signed curvature
  kappaAmp: number;    // Curvature harmonic amplitude
  eta0: number;        // Base ruling slope eta(s) = tau(s)/kappa(s)
  etaAmp: number;      // Ruling slope harmonic amplitude
  phase: number;       // Phase offset in radians
}

export interface DevelopableProfileValues {
  s: number;
  kappa: number;
  eta: number;
  etaPrime: number;
  etaDoublePrime: number;
  tau: number; // tau(s) = eta(s) * kappa(s), computed strictly without dividing by kappa
}

export interface BishopFrameState {
  s: number;
  r: Point3D;
  t: Point3D;
  u1: Point3D;
  u2: Point3D;
  theta: number;
  nSigned: Point3D;
  bSigned: Point3D;
  kappa: number;
  eta: number;
  etaPrime: number;
  etaDoublePrime: number;
  tau: number;
  isSwitchingPoint: boolean;
  rawOrthonormalityDrift: number;
  orthonormalityError: number;
}

export interface OdeConvergenceSummary {
  coarseSteps: number;
  midSteps: number;
  fineSteps: number;
  diffCoarseToMidPos: number;
  diffMidToFinePos: number;
  diffCoarseToMidTan: number;
  diffMidToFineTan: number;
  diffMidToFineTheta: number;
  posDecayRatio: number;
  posAtMachineFloor: boolean;
  posOrderVerified: boolean;
  converged: boolean;
}

export interface DevelopableIntegrationResult {
  params: DevelopableParams;
  samples: BishopFrameState[];
  odeStepsTotal: number;
  maxRawOrthonormalityDrift: number;
  maxOrthonormalityError: number;
  maxNormTError: number;
  stepConvergence: OdeConvergenceSummary;
  switchingPointsS: number[];
}

export interface DevelopableLocalMetrics {
  s: number;
  t: number;
  pos: Point3D;
  xs: Point3D;
  xt: Point3D;
  xss: Point3D;
  xst: Point3D;
  xtt: Point3D;
  normal: Point3D;
  E: number;
  F: number;
  G: number;
  D: number;
  e: number;
  f: number;
  g: number;
  K: number;
  H: number;
  absH: number;
  k1: number;
  k2: number;
  onePlusTEtaPrime: number;
  jacobian: number;
  isRegular: boolean;
}

export type DevelopableRegularityStatus =
  | 'REGULAR'
  | 'SINGULAR_RULING_DEGENERACY'
  | 'NOT_EVALUATED';

export type DevelopableTopologyStatus = 'OPEN / NOT VERIFIED';

export interface ClosureDiagnostics {
  positionGap: number;
  positionGapRel: number;
  tangentGap: number;
  binormalDot: number;
  rulingEndpointDot: number;
  etaDiff: number;
  etaSum: number;
  isCenterlineClosed: boolean;
  topologyStatus: DevelopableTopologyStatus;
  diagnosticNote: string;
}

export interface DevelopableVerificationReport {
  params: DevelopableParams;
  inputValidation: 'OK' | 'INVALID_DOMAIN';
  inputErrors: string[];
  regularityStatus: DevelopableRegularityStatus;
  minOnePlusTEtaPrime: number;
  maxAbsWEtaPrime: number;
  maxAbsKAnalytical: number;
  rmsKDiscrete: number;
  maxAbsKDiscrete: number;
  gaussBonnetResidual: number;
  exactArea2wL: number;
  quadratureArea: number;
  discreteMeshArea: number;
  rulingLengthIntegralNoF: number;
  areaRelDiffQuadVsExact: number;
  areaRelDiffMeshVsExact: number;
  closure: ClosureDiagnostics;
  topologyStatus: DevelopableTopologyStatus;
  epistemicStatus: 'VERIFIED_OPEN_GEOMETRY' | 'SINGULAR' | 'NOT_EVALUATED';
}

export interface DevelopableGoldenTestResult {
  id: 'DGT-01' | 'DGT-02' | 'DGT-03' | 'DGT-04' | 'DGT-05' | 'DGT-06' | 'DGT-07';
  name: string;
  status: 'PASSED' | 'FAILED';
  residual: number | null;
  tolerance: number | null;
  epistemicTag: 'PROVEN' | 'VERIFIED-NUM' | 'OPEN-QUESTION';
  description: string;
  details?: string;
}

export interface DevelopablePreset {
  id: string;
  name: string;
  description: string;
  epistemicNote: string;
  params: DevelopableParams;
}
