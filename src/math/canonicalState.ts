/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  FourTierIdentity,
  GeometryPassport,
  GoldenTestResult,
  MobiusCanonicalState,
  MobiusParams,
} from '../types';
import {
  classifyGeometryState,
  computeGlobalStats,
  validateInputs,
} from './mobius';
import {
  computeGaussLegendreArea,
  computeGaussLegendreBendingEnergy,
} from './quadrature';
import {
  buildQuotientMeshForTopology,
  inspectMeshTopology,
  validateGridParams,
} from './topology';
import { analyzeMobiusHolonomy } from './holonomy';
import { crossVerifyDiscreteVsAnalytical } from './crossVerification';
import { createSurfaceTopologySpec } from './topologyMode';

/**
 * Exact round-trip canonical encoding for IEEE-754 numbers (PATCH-01):
 * - Normalizes -0 to 0
 * - Explicitly encodes NaN, Infinity, -Infinity
 * - Uses shortest-round-trip Number.prototype.toString() without lossy rounding
 */
function normalizeNumber(x: number): string {
  if (Number.isNaN(x)) return 'NaN';
  if (!Number.isFinite(x)) return x > 0 ? 'Infinity' : '-Infinity';
  const clean = Object.is(x, -0) ? 0 : x;
  return clean.toString();
}

/**
 * Computes a stable SemanticId for the geometric entity itself (invariant to R, W, scale, mesh resolution).
 */
export function buildSemanticId(params: MobiusParams): string {
  if (!Number.isInteger(params.n) || params.n < 1) {
    return 'mobius-stand::surface::invalid-domain';
  }
  if (params.n === 2 && params.topologyMode !== 'orientable-annulus') {
    return 'mobius-stand::surface::invalid-domain';
  }

  const topology = createSurfaceTopologySpec(params.n, params.topologyMode);
  if (params.n === 1 && params.twistOffset !== 0) {
    return 'mobius-stand::surface::experimental-mobius-n1';
  }
  return topology.semanticId;
}

/**
 * Computes a strictly injective canonical configurationId over ALL 9 parameters:
 * R, W, n, scaleX, scaleY, scaleZ, twistOffset, nu, nv.
 */
export function buildConfigurationId(params: MobiusParams): string {
  return [
    'cfg',
    `R=${normalizeNumber(params.R)}`,
    `W=${normalizeNumber(params.W)}`,
    `n=${normalizeNumber(params.n)}`,
    `sx=${normalizeNumber(params.scaleX)}`,
    `sy=${normalizeNumber(params.scaleY)}`,
    `sz=${normalizeNumber(params.scaleZ)}`,
    `tw=${normalizeNumber(params.twistOffset)}`,
    `nu=${normalizeNumber(params.nu)}`,
    `nv=${normalizeNumber(params.nv)}`,
  ].join('|');
}

/**
 * Fast 32-bit FNV-1a cache key (for memoization only, NEVER used as unique identity).
 */
export function computeCacheKey(configurationId: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < configurationId.length; i++) {
    hash ^= configurationId.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `fnv1a-${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

/**
 * Canonical JSON serialization with sorted keys at every object depth.
 */
export function canonicalJsonStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJsonStringify(item)).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  const entries = keys
    .filter((k) => obj[k] !== undefined)
    .map((k) => `${JSON.stringify(k)}:${canonicalJsonStringify(obj[k])}`);
  return `{${entries.join(',')}}`;
}

/**
 * Computes real SHA-256 hex digest using Web Crypto API (browser & Node >= 19).
 * Returns status ERROR if SubtleCrypto is unavailable; never fabricates a static hash.
 */
export async function computeSha256Hex(payload: string): Promise<{
  digest: string;
  status: 'COMPUTED' | 'ERROR';
}> {
  try {
    const subtle = globalThis.crypto?.subtle;
    if (!subtle) {
      return { digest: 'UNAVAILABLE', status: 'ERROR' };
    }
    const bytes = new TextEncoder().encode(payload);
    const buf = await subtle.digest('SHA-256', bytes);
    const hex = Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    return { digest: `sha256-${hex}`, status: 'COMPUTED' };
  } catch {
    return { digest: 'ERROR', status: 'ERROR' };
  }
}

/**
 * Builds the single canonical MobiusCanonicalState (SYS-01).
 * Serves as the single source of mathematical & topological truth for 3D, 2D, Analysis, Tests, and Passport.
 * Maintains strict orthogonality (PATCH-08): INVALID_DOMAIN yields NOT_EVALUATED for geometryState & numericalCondition.
 */
export function buildCanonicalState(params: MobiusParams): MobiusCanonicalState {
  const isExperimentalMode = params.n !== 1 || params.twistOffset !== 0;
  const topology =
    Number.isInteger(params.n) && params.n >= 1
      ? createSurfaceTopologySpec(params.n, params.topologyMode)
      : null;

  const semanticId = buildSemanticId(params);
  const configurationId = buildConfigurationId(params);
  const cacheKey = computeCacheKey(configurationId);

  const identity: FourTierIdentity = {
    semanticId,
    configurationId,
    cacheKey,
    contentDigest: 'PENDING',
    digestStatus: 'PENDING',
  };

  const inputCheck = validateInputs(params);
  const gridCheck = validateGridParams(params);

  // Topology evaluation depends solely on discrete grid parameters
  let meshValidation = gridCheck.status;
  const meshErrors = [...gridCheck.errors];
  let topologyConformance: MobiusCanonicalState['topologyConformance'] = 'PENDING';
  let topologySignature: MobiusCanonicalState['topologySignature'] = null;

  if (gridCheck.status === 'OK' && topology) {
    const qMesh = buildQuotientMeshForTopology(params.nu, params.nv, topology);
    const topo = inspectMeshTopology(qMesh.vertexCount, qMesh.faces);
    meshValidation = topo.meshValidation;
    meshErrors.push(...topo.errors);
    topologyConformance = topo.topologyConformance;
    topologySignature = topo.signature;
  }

  if (inputCheck.status !== 'OK') {
    return {
      params,
      isExperimentalMode,
      inputValidation: inputCheck.status,
      inputErrors: inputCheck.errors,
      meshValidation,
      meshErrors,
      geometryState: classifyGeometryState(params, false), // Returns NOT_EVALUATED
      numericalCondition: 'NOT_EVALUATED',
      topologyConformance,
      topologySignature,
      stats: null,
      holonomy: null,
      discreteComparison: null,
      identity,
    };
  }

  const quadratureArea = computeGaussLegendreArea(params, 32);
  const bendingSummary = computeGaussLegendreBendingEnergy(params);
  const isOrientableFromTopo = topologySignature ? topologySignature.omega === 0 : null;
  const { stats, numericalCondition } = computeGlobalStats(
    params,
    quadratureArea,
    bendingSummary,
    isOrientableFromTopo
  );
  const holonomy = analyzeMobiusHolonomy(params);
  const discreteComparison =
    meshValidation === 'OK'
      ? crossVerifyDiscreteVsAnalytical(params, quadratureArea)
      : null;

  return {
    params,
    isExperimentalMode,
    inputValidation: 'OK',
    inputErrors: [],
    meshValidation,
    meshErrors,
    geometryState: stats.state,
    numericalCondition,
    topologyConformance,
    topologySignature,
    stats,
    holonomy,
    discreteComparison,
    identity,
  };
}

/**
 * Builds a GeometryPassport with real SHA-256 contentDigest computed over canonical payload
 * (excluding timestamp and contentDigest itself to avoid cyclic dependency).
 * Guards against marking VERIFIED when input/mesh validation failed or tests belong to another configuration (PATCH-10).
 */
export async function buildGeometryPassport(
  state: MobiusCanonicalState,
  testResults: GoldenTestResult[],
  testsConfigurationId?: string
): Promise<GeometryPassport> {
  const configurationMatched =
    testsConfigurationId === undefined || testsConfigurationId === state.identity.configurationId;

  const passed = testResults.filter((t) => t.status === 'PASSED').length;
  const failed = testResults.filter((t) => t.status === 'FAILED').length;
  const pending = testResults.filter((t) => t.status === 'PENDING').length;

  const activeTests = testResults.filter(
    (t) => t.testScope === 'ACTIVE_CONFIG' || t.testScope === 'HYBRID'
  );
  const standTests = testResults.filter((t) => t.testScope === 'STAND_INVARIANT');
  const activeConfigPassed = activeTests.filter((t) => t.status === 'PASSED').length;
  const standInvariantPassed = standTests.filter((t) => t.status === 'PASSED').length;

  let verStatus: 'VERIFIED' | 'PARTIAL' | 'FAILED' = 'PARTIAL';
  if (
    state.inputValidation !== 'OK' ||
    state.meshValidation !== 'OK' ||
    !configurationMatched ||
    failed > 0
  ) {
    verStatus = 'FAILED';
  } else if (pending === 0 && testResults.length > 0 && passed === testResults.length) {
    verStatus = 'VERIFIED';
  }

  const holonomySummary = state.holonomy
    ? {
        centerline2PiDet: state.holonomy.centerline2Pi.holonomyDeterminant,
        centerline4PiDet: state.holonomy.centerline4Pi.holonomyDeterminant,
        centerline4PiIdentityResidual: state.holonomy.centerline4Pi.identityRestorationResidual,
        offset4PiIntrinsicAngleRad: state.holonomy.offset4Pi.intrinsicTransportAngleRad,
        passesTwoTurnNonOrientability: state.holonomy.passesTwoTurnNonOrientability,
      }
    : null;

  const discreteCrossCheck = state.discreteComparison
    ? state.discreteComparison.comparison
    : null;

  const hashablePayload = {
    version: '2.4.0-r2.1',
    contractPhase: 'Phase R2.1 (A1 Holonomy + B1 Discrete Geometry + E1 Consistency)',
    isExperimentalMode: state.isExperimentalMode,
    semanticId: state.identity.semanticId,
    configurationId: state.identity.configurationId,
    cacheKey: state.identity.cacheKey,
    params: state.params,
    validations: {
      inputValidation: state.inputValidation,
      meshValidation: state.meshValidation,
      geometryState: state.geometryState,
      numericalCondition: state.numericalCondition,
      topologyConformance: state.topologyConformance,
    },
    topologySignature: state.topologySignature,
    stats: state.stats,
    holonomySummary,
    discreteCrossCheck,
    verificationSummary: {
      passed,
      failed,
      pending,
      total: testResults.length,
      activeConfigPassed,
      activeConfigTotal: activeTests.length,
      standInvariantPassed,
      standInvariantTotal: standTests.length,
      status: verStatus,
      configurationMatched,
    },
  };

  const canonicalString = canonicalJsonStringify(hashablePayload);
  const { digest, status } = await computeSha256Hex(canonicalString);

  return {
    version: hashablePayload.version,
    contractPhase: hashablePayload.contractPhase,
    epistemicStatus:
      verStatus === 'VERIFIED' && !state.isExperimentalMode ? 'VERIFIED-NUM' : 'DESIGN-DECISION',
    semanticId: hashablePayload.semanticId,
    configurationId: hashablePayload.configurationId,
    cacheKey: hashablePayload.cacheKey,
    timestamp: new Date().toISOString(),
    isExperimentalMode: hashablePayload.isExperimentalMode,
    params: hashablePayload.params,
    validations: hashablePayload.validations,
    topologySignature: hashablePayload.topologySignature,
    stats: hashablePayload.stats,
    holonomySummary: hashablePayload.holonomySummary,
    discreteCrossCheck: hashablePayload.discreteCrossCheck,
    verificationSummary: hashablePayload.verificationSummary,
    contentDigest: digest,
    digestStatus: status,
  };
}
