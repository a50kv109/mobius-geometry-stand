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
 * Honest classification of confirmation independence.
 * Self-consistency (NONE_SELF_CONSISTENCY) is NEVER treated as independent confirmation.
 */
export type GrvlIndependenceLevel =
  | 'NONE_SELF_CONSISTENCY'
  | 'PARTIAL_SHARED_ROOT'
  | 'INDEPENDENT_EXTERNAL'
  | 'NOT_APPLICABLE_PENDING';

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
 * Canonical validation record produced by GRVL v0.1.
 * Enforces all 10 mandatory provenance fields for every result.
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
  /** Numeric discrepancy/residual (null if not applicable or PENDING) */
  residual: number | null;
  /** Numeric acceptance tolerance (null if exact symbolic/discrete or PENDING) */
  tolerance: number | null;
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
    | 'SELF_CONSISTENCY_CLAIMED_INDEPENDENT'
    | 'SELF_CONSISTENCY_CLAIMED_VERIFIED'
    | 'FAKE_EXTERNAL_INDEPENDENCE'
    | 'PENDING_MISLABELED'
    | 'RESIDUAL_EXCEEDS_TOLERANCE_ON_PASS';
  message: string;
}

export interface GrvlProvenanceAuditSummary {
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
