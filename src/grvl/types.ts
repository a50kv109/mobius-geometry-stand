/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { MobiusParams } from '../types';
import type { RepresentationOrigin } from '../mmgv/types';

export const GRVL_VERSION = '0.1.0';

/**
 * Execution outcome of a single GRVL validation check.
 * A check that was not executed or lies outside its proven domain MUST return 'PENDING', never 'PASS'.
 */
export type GrvlCheckStatus = 'PASS' | 'FAIL' | 'PENDING';

/**
 * Five foundational validation groups defined for GRVL v0.1 (MMG M1 Phase 1).
 */
export type GrvlCheckGroup =
  | 'ANALYTICAL_INVARIANTS'
  | 'DIMENSIONLESS_VALIDATION'
  | 'SCALE_INVARIANCE'
  | 'CRITICAL_STATE_VALIDATION'
  | 'PROVENANCE_AND_INDEPENDENCE';

/**
 * Standardized GRVL epistemic reliability tags (docs/architecture/GEOMETRY_RESULT_VALIDATION_LAYER.md).
 */
export type GrvlEpistemicStatus =
  | 'PROVEN'
  | 'VERIFIED'
  | 'VERIFIED-NUM'
  | 'ENGINEERING-CHECK'
  | 'PARTIAL'
  | 'PENDING';

/**
 * Four-way evidence separation required for GRVL validation reports.
 */
export type GrvlEvidenceCategory =
  | 'MATHEMATICALLY_PROVEN'
  | 'NUMERICALLY_VERIFIED'
  | 'ENGINEERING_REGRESSION'
  | 'PENDING_VERIFICATION';

/**
 * Honest classification of confirmation independence (internal v0.1 enum).
 * Self-consistency (NONE_SELF_CONSISTENCY) is NEVER treated as independent confirmation.
 */
export type GrvlIndependenceLevel =
  | 'NONE_SELF_CONSISTENCY'
  | 'PARTIAL_SHARED_ROOT'
  | 'INDEPENDENT_EXTERNAL'
  | 'NOT_APPLICABLE_PENDING';

/**
 * Documented M1.0.1 epistemic taxonomy mapping for GRVL independence & audit scope.
 * Distinguishes declarative structural auditing from actual static call-graph proof.
 */
export type GrvlEpistemicTaxonomyLevel =
  | 'SELF_CONSISTENCY'
  | 'PARTIAL_CROSS_CHECK'
  | 'STRUCTURAL_INDEPENDENCE_AUDIT'
  | 'INDEPENDENT_EXTERNAL'
  | 'PENDING';

/**
 * Provenance descriptor for an individual numerical estimator inside a multi-estimator comparison.
 */
export interface GrvlEstimatorDescriptor {
  estimatorId: string;
  label: string;
  sourceModule: string;
  sourceSymbol: string;
  representationOrigin: RepresentationOrigin;
}

/**
 * Explicit pairwise comparison record preserving separate residuals, tolerances,
 * and estimator provenance (prevents hiding individual discrepancies in a single aggregate residual).
 */
export interface GrvlPairwiseResidual {
  comparisonId: 'GL_VS_SIMPSON' | 'GL_VS_DISCRETE' | 'SIMPSON_VS_DISCRETE';
  label: string;
  leftEstimator: GrvlEstimatorDescriptor;
  rightEstimator: GrvlEstimatorDescriptor;
  leftValue: number;
  rightValue: number;
  residual: number;
  tolerance: number;
  passed: boolean;
  metricUnit: string;
}

/**
 * Explicit origin and coupling metadata for every GRVL check.
 */
export interface GrvlMethodOrigin {
  /** Source module paths invoked by the primary evaluated computation */
  sourceModules: string[];
  /** Exported function or symbol names invoked by the primary evaluated computation */
  sourceSymbols: string[];
  /** Geometric representation origins consumed by the check */
  representationOrigins: RepresentationOrigin[];
  /** Reference / comparator module paths (empty if single-method check) */
  referenceModules: string[];
  /** Reference / comparator symbol names (empty if single-method check) */
  referenceSymbols: string[];
  /** Explicit coupling points shared between primary and reference routes */
  sharedDependencies: string[];
  /** True when the check evaluates only internal self-consistency of one method/formulation */
  isSelfConsistentOnly: boolean;
}

/**
 * Canonical validation record produced by GRVL v0.1 (refined M1.0.1).
 * Enforces all mandatory provenance fields for every result.
 */
export interface GrvlCheckResult {
  /** Unique check identifier (e.g. GRVL-AI-01) */
  checkId: string;
  /** Validation group */
  group: GrvlCheckGroup;
  /** Human-readable check title */
  title: string;
  /** Snapshot of input parameters used by this check */
  inputParams: Record<string, unknown>;
  /** Exact computation method description */
  computationMethod: string;
  /** Expected mathematical value, interval, or structural condition */
  expected: string;
  /** Actual observed value or outcome */
  actual: string;
  /** Primary numeric discrepancy/residual (null if not applicable or PENDING) */
  residual: number | null;
  /** Primary numeric acceptance tolerance (null if exact symbolic/discrete or PENDING) */
  tolerance: number | null;
  /** Separate pairwise estimator residuals & individual tolerances (for multi-estimator checks) */
  pairwiseResiduals?: GrvlPairwiseResidual[];
  /** Execution verdict: PASS / FAIL / PENDING */
  status: GrvlCheckStatus;
  /** Standardized epistemic reliability status */
  epistemicStatus: GrvlEpistemicStatus;
  /** Evidence classification for structured validation reports */
  evidenceCategory: GrvlEvidenceCategory;
  /** Origin of computation and reference methods, including shared dependencies */
  methodOrigin: GrvlMethodOrigin;
  /** Degree of confirmation independence */
  independenceLevel: GrvlIndependenceLevel;
  /** Strict invariant: false whenever method is self-consistent or shares core roots */
  isIndependentConfirmation: boolean;
  /** Domain of validity and explicit limitations of this check */
  domainOfValidity: string;
  /** Diagnostic and methodological notes */
  notes: string[];
}

export interface GrvlProvenanceViolation {
  checkId: string;
  code:
    | 'MISSING_REQUIRED_FIELD'
    | 'INVALID_FIELD_VALUE'
    | 'SELF_CONSISTENCY_CLAIMED_INDEPENDENT'
    | 'SELF_CONSISTENCY_CLAIMED_VERIFIED'
    | 'PARTIAL_CLAIMED_INDEPENDENT'
    | 'FAKE_EXTERNAL_INDEPENDENCE'
    | 'VERIFIED_ON_PENDING'
    | 'PENDING_MISLABELED'
    | 'RESIDUAL_EXCEEDS_TOLERANCE_ON_PASS'
    | 'PAIRWISE_RESIDUAL_VIOLATION';
  message: string;
}

export interface GrvlProvenanceAuditSummary {
  /** Explicit declaration that the auditor performs structural/declarative checks, NOT static AST call-graph proof */
  auditCapability: 'STRUCTURAL_INDEPENDENCE_AUDIT';
  auditLimitations: string[];
  totalAudited: number;
  validCount: number;
  violationCount: number;
  violations: GrvlProvenanceViolation[];
  independentConfirmationCount: number;
  partialCrossCheckCount: number;
  selfConsistencyCount: number;
  pendingCount: number;
}

export interface GrvlValidationSummary {
  total: number;
  passed: number;
  failed: number;
  pending: number;
  byGroup: Record<GrvlCheckGroup, { total: number; passed: number; failed: number; pending: number }>;
  byEvidenceCategory: Record<GrvlEvidenceCategory, number>;
  byIndependenceLevel: Record<GrvlIndependenceLevel, number>;
}

export interface GrvlValidationReport {
  grvlVersion: string;
  mathCoreVersion: string;
  researchBaseline: string;
  params: MobiusParams;
  results: GrvlCheckResult[];
  provenanceAudit: GrvlProvenanceAuditSummary;
  summary: GrvlValidationSummary;
}

export interface GrvlSuiteOptions {
  /** Control grid resolution along u for analytical invariant checks (default: 36) */
  analyticalNu?: number;
  /** Control grid resolution along v for analytical invariant checks (default: 17) */
  analyticalNv?: number;
  /** Scale factors lambda for scale invariance check A(lambda*R, lambda*W) = lambda^2 * A(R, W) */
  scaleFactors?: number[];
  /** Distinct radii R_k used to check normalized area invariance at fixed W/R */
  aspectRatioTestRadii?: number[];
  /** Tolerance for analytical differential invariants (default: 1e-11) */
  analyticalTolerance?: number;
  /** Tolerance for quadratic scale invariance residual (default: 1e-12) */
  scaleTolerance?: number;
}
