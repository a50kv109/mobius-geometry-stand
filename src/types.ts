/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { SurfaceTopologyMode } from './math/topologyMode';

export type EpistemicTag =
  | 'PROVEN'
  | 'VERIFIED-NUM'
  | 'SOURCE-CLAIM'
  | 'TARGET-SPEC'
  | 'DESIGN-DECISION'
  | 'HYPOTHESIS'
  | 'OPEN-QUESTION';

export type InputValidationStatus = 'OK' | 'INVALID_DOMAIN';

export type MeshValidationStatus =
  | 'OK'
  | 'INVALID_GRID_PARAMS'
  | 'NON_MANIFOLD_TOPOLOGY';

export type GeometryState =
  | 'VALID'
  | 'AXIS_TOUCH'
  | 'AXIS_CROSSED_EMBEDDED'
  | 'SELF_CONTACT'
  | 'SELF_INTERSECTING'
  | 'DEGENERATE'
  | 'UNCLASSIFIED_EXPERIMENTAL'
  | 'NOT_EVALUATED';

export type NumericalConditionStatus =
  | 'WELL_CONDITIONED'
  | 'ILL_CONDITIONED_METRIC'
  | 'SEAM_DISCONTINUITY_WARN'
  | 'NOT_EVALUATED';

export type TopologyConformanceStatus =
  | 'CONFORMS_MOBIUS'
  | 'CYLINDER_TOPOLOGY'
  | 'NON_CONFORMING'
  | 'PENDING';

export type PreimageSearchStatus =
  | 'FOUND_CANDIDATES'
  | 'NO_CANDIDATE_FOUND'
  | 'SEARCH_INCOMPLETE'
  | 'SOLVER_FAILURE';

export interface MobiusParams {
  R: number;          // Major radius R > 0
  W: number;          // Full strip width W > 0 (w = W/2)
  n: number;          // Half-twists (MVP strictly n = 1; n != 1 is Experimental / Post-MVP)
  nu: number;         // Grid resolution along u >= 16
  nv: number;         // Grid resolution along v >= 4 (must be even)
  scaleX: number;     // > 0
  scaleY: number;     // > 0
  scaleZ: number;     // > 0
  twistOffset: number; // Phase offset (0 in canonical MVP)
  /** Explicit topology selection required for n=2 production runtime. */
  topologyMode?: SurfaceTopologyMode;
}

export type ColorMapMode = 'gaussian' | 'mean' | 'u_param' | 'v_param' | 'wireframe';

export interface Point2D {
  u: number; // [0, 2pi]
  v: number; // [-1, 1]
}

export interface Point3D {
  x: number;
  y: number;
  z: number;
}

export interface LocalDifferentialMetrics {
  u: number;
  v: number;
  pos: Point3D;
  ru: Point3D;
  rv: Point3D;
  ruu: Point3D;
  ruv: Point3D;
  rvv: Point3D;
  normal: Point3D;
  E: number;
  F: number;
  G: number;
  e: number;
  f: number;
  g: number;
  D: number;           // EG - F^2
  K: number;           // Gaussian curvature
  H: number;           // Signed local mean curvature (depends on local orientation)
  absH: number;        // Orientation-invariant |H|
  k1: number;          // Principal curvature 1
  k2: number;          // Principal curvature 2
  jacobian: number;    // ||r_u x r_v||_2
  conditionNumber: number; // kappa(I) = lambda_max / lambda_min
  isRegular: boolean;
}

export interface TopologySignature {
  c: number;                  // Connected components
  chi: number;                // Euler characteristic |V| - |E| + |F|
  beta1: number | null;       // First Betti number (1 - chi strictly when c === 1 and b >= 1; null when PENDING)
  beta1Status: 'COMPUTED' | 'PENDING';
  beta1Note?: string;
  b: number;                  // Number of boundary components
  omega: 0 | 1;               // Non-orientability indicator (1 = non-orientable, 0 = orientable)
  verticesCount: number;
  edgesCount: number;
  facesCount: number;
  boundaryEdgesCount: number;
  isManifold: boolean;
  errorCode?: string;
}

export interface QuadratureEnergySummary {
  value: number;
  order16: number;
  order32: number;
  order64: number;
  diff16to32: number;
  diff32to64: number;
  converged: boolean;
  isRegular: boolean;
  epistemicTag: 'VERIFIED-NUM' | 'OPEN-QUESTION';
  diagnosticError?: string;
}

export interface GlobalGeometryStats {
  surfaceArea: number;          // Discrete midpoint grid estimate (Nu x Nv)
  quadratureArea: number;       // High-accuracy 32x32 Gauss-Legendre area
  discreteBendingEnergy: number; // Discrete midpoint grid estimate (Nu x Nv)
  quadratureBendingEnergy: number; // Gauss-Legendre bending energy integral
  bendingEnergyConvergence: QuadratureEnergySummary;
  sampledMinK: number;
  sampledMaxK: number;
  sampledMinH: number;
  sampledMaxH: number;
  sampledMinAbsH: number;
  sampledMaxAbsH: number;
  sampleGridNu: number;
  sampleGridNv: number;
  minJacobian: number;
  maxConditionNumber: number;
  seamMaxResidual: number;
  state: GeometryState;
  isRegular: boolean;
  isOrientable: boolean | null;
}

export interface FourTierIdentity {
  semanticId: string;
  configurationId: string;
  cacheKey: string;
  contentDigest: string;
  digestStatus: 'COMPUTED' | 'PENDING' | 'ERROR';
}

export interface HolonomyLoopSummary {
  v0: number;
  steps: number;
  loopDomain: '2pi' | '4pi';
  isClosedOnQuotient: boolean;
  /** Seam normal inner product n_chart(2pi, mapV(v0)) . n_chart(0, v0) (-1 = flip, +1 = preserve) */
  seamNormalDot: number;
  /** Ambient continuous normal alignment n_cont(end) . n_chart(0, v0) at loop closure */
  continuousNormalDot: number;
  /** Determinant of 2x2 tangent holonomy matrix H_gamma in O(2) (+1 orientable loop, -1 orientation-reversing) */
  holonomyDeterminant: 1 | -1;
  /** Intrinsic Levi-Civita parallel transport rotation angle relative to curve Darboux frame (radians) */
  intrinsicTransportAngleRad: number;
  /** Frobenius norm ||H_4pi - I_2||_F at 720-degree closure (meaningful when closed on quotient) */
  identityRestorationResidual: number;
  epistemicTag: 'VERIFIED-NUM' | 'OPEN-QUESTION';
}

export interface HolonomyAnalysisResult {
  isRegular: boolean;
  diagnosticError?: string;
  /** Single-turn (2pi / 360 deg) centerline loop v0 = 0 (closed on quotient Mobius strip) */
  centerline2Pi: HolonomyLoopSummary;
  /** Double-turn (4pi / 720 deg) centerline loop v0 = 0 (restores orientation & identity) */
  centerline4Pi: HolonomyLoopSummary;
  /** Double-turn (4pi / 720 deg) boundary/offset loop v0 = 0.5 (exhibits non-zero curvature holonomy with det = +1) */
  offset4Pi: HolonomyLoopSummary;
  /** Control cylinder single-turn 2pi loop at v0 = 0 (orientable det = +1 reference) */
  controlCylinder2Pi: HolonomyLoopSummary;
  /** True iff 2pi centerline reverses orientation (det = -1, n(2pi)=-n(0)) AND 4pi restores (+1, n(4pi)=n(0)) */
  passesTwoTurnNonOrientability: boolean;
}

export interface DiscreteMeshGeometrySummary {
  verticesCount: number;
  interiorVerticesCount: number;
  boundaryVerticesCount: number;
  facesCount: number;
  totalDiscreteArea: number;
  /** Discrete Gauss-Bonnet sum: sum_{int} (2pi - sum theta) + sum_{bnd} (pi - sum theta) */
  gaussBonnetTotalSum: number;
  gaussBonnetInteriorSum: number;
  gaussBonnetBoundarySum: number;
  gaussBonnetExpected2PiChi: number;
  gaussBonnetResidual: number;
  sampledMinDiscreteK: number;
  sampledMaxDiscreteK: number;
  sampledMinDiscreteAbsH: number;
  sampledMaxDiscreteAbsH: number;
  interiorDiscreteBendingEnergy: number;
  isValid: boolean;
  diagnosticError?: string;
}

export interface DiscreteVsAnalyticalComparison {
  gridNu: number;
  gridNv: number;
  interiorVerticesCompared: number;
  areaRelativeDiff: number;
  l2ErrorK: number;
  maxErrorK: number;
  l2ErrorAbsH: number;
  maxErrorAbsH: number;
  /** Mismatch Principle: 1 - |<H_disc, n_ana>| / ||H_disc|| over interior vertices with |H_ana| > eps */
  meanVectorMismatch: number;
  maxVectorMismatch: number;
  mismatchedSamplesCount: number;
  epistemicTag: 'VERIFIED-NUM' | 'OPEN-QUESTION';
}

export interface MobiusCanonicalState {
  params: MobiusParams;
  isExperimentalMode: boolean;
  inputValidation: InputValidationStatus;
  inputErrors: string[];
  meshValidation: MeshValidationStatus;
  meshErrors: string[];
  geometryState: GeometryState;
  numericalCondition: NumericalConditionStatus;
  topologyConformance: TopologyConformanceStatus;
  topologySignature: TopologySignature | null;
  stats: GlobalGeometryStats | null;
  holonomy: HolonomyAnalysisResult | null;
  discreteComparison: {
    discrete: DiscreteMeshGeometrySummary;
    comparison: DiscreteVsAnalyticalComparison;
  } | null;
  identity: FourTierIdentity;
}

export type GoldenTestScope = 'ACTIVE_CONFIG' | 'STAND_INVARIANT' | 'HYBRID';

export interface GoldenTestResult {
  id: string;
  legacyId?: string;
  testScope: GoldenTestScope;
  name: string;
  category: 'Core' | 'Topology' | 'Numerical' | 'Integration';
  status: 'PASSED' | 'FAILED' | 'PENDING';
  residual: number | null;
  tolerance: number | null;
  epistemicTag: EpistemicTag;
  description: string;
  details?: string;
}

export interface MobiusPreset {
  id: string;
  name: string;
  description: string;
  tier: 'MVP' | 'Experimental';
  expectedState?: GeometryState;
  params: MobiusParams;
}

export interface GeometryPassport {
  version: string;
  contractPhase: string;
  epistemicStatus: EpistemicTag;
  semanticId: string;
  configurationId: string;
  cacheKey: string;
  timestamp: string;
  isExperimentalMode: boolean;
  params: MobiusParams;
  validations: {
    inputValidation: InputValidationStatus;
    meshValidation: MeshValidationStatus;
    geometryState: GeometryState;
    numericalCondition: NumericalConditionStatus;
    topologyConformance: TopologyConformanceStatus;
  };
  topologySignature: TopologySignature | null;
  stats: GlobalGeometryStats | null;
  holonomySummary: {
    centerline2PiDet: 1 | -1;
    centerline4PiDet: 1 | -1;
    centerline4PiIdentityResidual: number;
    offset4PiIntrinsicAngleRad: number;
    passesTwoTurnNonOrientability: boolean;
  } | null;
  discreteCrossCheck: DiscreteVsAnalyticalComparison | null;
  verificationSummary: {
    passed: number;
    failed: number;
    pending: number;
    total: number;
    activeConfigPassed: number;
    activeConfigTotal: number;
    standInvariantPassed: number;
    standInvariantTotal: number;
    status: 'VERIFIED' | 'PARTIAL' | 'FAILED';
    configurationMatched: boolean;
  };
  contentDigest: string;
  digestStatus: 'COMPUTED' | 'PENDING' | 'ERROR';
}
