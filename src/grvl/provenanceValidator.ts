/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  GrvlCheckGroup,
  GrvlCheckResult,
  GrvlCheckStatus,
  GrvlEpistemicStatus,
  GrvlEpistemicTaxonomyLevel,
  GrvlEvidenceCategory,
  GrvlIndependenceLevel,
  GrvlProvenanceAuditSummary,
  GrvlProvenanceViolation,
} from './types';
import type { RepresentationOrigin } from '../mmgv/types';

const VALID_GROUPS = new Set<GrvlCheckGroup>([
  'ANALYTICAL_INVARIANTS',
  'DIMENSIONLESS_VALIDATION',
  'SCALE_INVARIANCE',
  'CRITICAL_STATE_VALIDATION',
  'PROVENANCE_AND_INDEPENDENCE',
]);

const VALID_STATUSES = new Set<GrvlCheckStatus>(['PASS', 'FAIL', 'PENDING']);

const VALID_EPISTEMIC_STATUSES = new Set<GrvlEpistemicStatus>([
  'PROVEN',
  'VERIFIED',
  'VERIFIED-NUM',
  'ENGINEERING-CHECK',
  'PARTIAL',
  'PENDING',
]);

const VALID_EVIDENCE_CATEGORIES = new Set<GrvlEvidenceCategory>([
  'MATHEMATICALLY_PROVEN',
  'NUMERICALLY_VERIFIED',
  'ENGINEERING_REGRESSION',
  'PENDING_VERIFICATION',
]);

const VALID_INDEPENDENCE_LEVELS = new Set<GrvlIndependenceLevel>([
  'NONE_SELF_CONSISTENCY',
  'PARTIAL_SHARED_ROOT',
  'INDEPENDENT_EXTERNAL',
  'NOT_APPLICABLE_PENDING',
]);

const VALID_REPRESENTATION_ORIGINS = new Set<RepresentationOrigin>([
  'ANALYTICAL',
  'MATERIAL',
  'SPATIAL_R3',
  'DISCRETE_MESH',
  'UNKNOWN',
]);

function hasNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isNonEmptyStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.length > 0 && value.every((item) => hasNonEmptyString(item));
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => hasNonEmptyString(item));
}

/**
 * Maps internal GRVL v0.1 independence levels to the M1.0.1 documented epistemic taxonomy.
 * Note: STRUCTURAL_INDEPENDENCE_AUDIT describes the capability of auditGrvlResults() itself,
 * not a proof of full code-level independence.
 */
export function mapIndependenceLevelToEpistemicTaxonomy(
  level: GrvlIndependenceLevel
): GrvlEpistemicTaxonomyLevel {
  switch (level) {
    case 'NONE_SELF_CONSISTENCY':
      return 'SELF_CONSISTENCY';
    case 'PARTIAL_SHARED_ROOT':
      return 'PARTIAL_CROSS_CHECK';
    case 'INDEPENDENT_EXTERNAL':
      return 'INDEPENDENT_EXTERNAL';
    case 'NOT_APPLICABLE_PENDING':
      return 'PENDING';
  }
}

/**
 * Group 5: Standalone Structural Provenance & Independence Auditor (M1.0.1 refined).
 *
 * Scope & honest limitations (STRUCTURAL_INDEPENDENCE_AUDIT):
 * - Audits ALL mandatory provenance fields declared in GRVL_V0_1_SPEC.md.
 * - Detects declared module/symbol overlap, shared non-parameter coupling, self-consistency
 *   inflation, VERIFIED on PENDING, and residual/tolerance contradictions (including pairwiseResiduals).
 * - Does NOT parse TypeScript AST or build an automated runtime call/import graph; therefore
 *   it verifies provenance declarations and structural signs of independence, NOT formal proof
 *   of code-level independence.
 */
export function auditGrvlResults(results: GrvlCheckResult[]): GrvlProvenanceAuditSummary {
  const violations: GrvlProvenanceViolation[] = [];
  let independentConfirmationCount = 0;
  let partialCrossCheckCount = 0;
  let selfConsistencyCount = 0;
  let pendingCount = 0;

  const violatedIds = new Set<string>();
  const addViolation = (
    checkId: string,
    code: GrvlProvenanceViolation['code'],
    message: string
  ) => {
    violatedIds.add(checkId);
    violations.push({ checkId, code, message });
  };

  for (const r of results) {
    const id = hasNonEmptyString(r.checkId) ? r.checkId : '<missing-checkId>';

    // 1. Exhaustive mandatory provenance field check
    const missingFields: string[] = [];
    const invalidFields: string[] = [];

    if (!hasNonEmptyString(r.checkId)) missingFields.push('checkId');
    if (!hasNonEmptyString(r.title)) missingFields.push('title');
    if (!VALID_GROUPS.has(r.group)) invalidFields.push(`group(${String(r.group)})`);

    if (
      !r.inputParams ||
      typeof r.inputParams !== 'object' ||
      Array.isArray(r.inputParams) ||
      Object.keys(r.inputParams).length === 0
    ) {
      missingFields.push('inputParams');
    }

    if (!hasNonEmptyString(r.computationMethod)) missingFields.push('computationMethod');
    if (!hasNonEmptyString(r.expected)) missingFields.push('expected');
    if (!hasNonEmptyString(r.actual)) missingFields.push('actual');
    if (!hasNonEmptyString(r.domainOfValidity)) missingFields.push('domainOfValidity');

    if (r.residual !== null && typeof r.residual !== 'number') {
      invalidFields.push(`residual(${typeof r.residual})`);
    }
    if (
      r.tolerance !== null &&
      (typeof r.tolerance !== 'number' || !Number.isFinite(r.tolerance) || r.tolerance < 0)
    ) {
      invalidFields.push(`tolerance(${String(r.tolerance)})`);
    }

    if (!VALID_STATUSES.has(r.status)) invalidFields.push(`status(${String(r.status)})`);
    if (!VALID_EPISTEMIC_STATUSES.has(r.epistemicStatus)) {
      invalidFields.push(`epistemicStatus(${String(r.epistemicStatus)})`);
    }
    if (!VALID_EVIDENCE_CATEGORIES.has(r.evidenceCategory)) {
      invalidFields.push(`evidenceCategory(${String(r.evidenceCategory)})`);
    }
    if (!VALID_INDEPENDENCE_LEVELS.has(r.independenceLevel)) {
      invalidFields.push(`independenceLevel(${String(r.independenceLevel)})`);
    }
    if (typeof r.isIndependentConfirmation !== 'boolean') {
      invalidFields.push(`isIndependentConfirmation(${typeof r.isIndependentConfirmation})`);
    }
    if (!Array.isArray(r.notes)) {
      missingFields.push('notes');
    }

    // Complete methodOrigin audit
    if (!r.methodOrigin || typeof r.methodOrigin !== 'object') {
      missingFields.push('methodOrigin');
    } else {
      if (!isNonEmptyStringArray(r.methodOrigin.sourceModules)) {
        missingFields.push('methodOrigin.sourceModules');
      }
      if (!isNonEmptyStringArray(r.methodOrigin.sourceSymbols)) {
        missingFields.push('methodOrigin.sourceSymbols');
      }
      if (
        !Array.isArray(r.methodOrigin.representationOrigins) ||
        r.methodOrigin.representationOrigins.length === 0
      ) {
        missingFields.push('methodOrigin.representationOrigins');
      } else if (
        !r.methodOrigin.representationOrigins.every((o) => VALID_REPRESENTATION_ORIGINS.has(o))
      ) {
        invalidFields.push('methodOrigin.representationOrigins');
      }
      if (!isStringArray(r.methodOrigin.referenceModules)) {
        invalidFields.push('methodOrigin.referenceModules');
      }
      if (!isStringArray(r.methodOrigin.referenceSymbols)) {
        invalidFields.push('methodOrigin.referenceSymbols');
      }
      if (!Array.isArray(r.methodOrigin.sharedDependencies)) {
        missingFields.push('methodOrigin.sharedDependencies');
      }
      if (typeof r.methodOrigin.isSelfConsistentOnly !== 'boolean') {
        invalidFields.push('methodOrigin.isSelfConsistentOnly');
      }
    }

    if (missingFields.length > 0) {
      addViolation(
        id,
        'MISSING_REQUIRED_FIELD',
        `Missing or empty mandatory provenance fields: ${missingFields.join(', ')}.`
      );
    }

    if (invalidFields.length > 0) {
      addViolation(
        id,
        'INVALID_FIELD_VALUE',
        `Invalid provenance field values: ${invalidFields.join(', ')}.`
      );
    }

    // 2. Self-consistency cannot claim independent confirmation or VERIFIED
    const isSelfConsistent =
      r.independenceLevel === 'NONE_SELF_CONSISTENCY' || r.methodOrigin?.isSelfConsistentOnly === true;

    if (isSelfConsistent && r.isIndependentConfirmation) {
      addViolation(
        id,
        'SELF_CONSISTENCY_CLAIMED_INDEPENDENT',
        `Check ${id} is self-consistent only and MUST NOT claim isIndependentConfirmation=true.`
      );
    }

    if (isSelfConsistent && r.epistemicStatus === 'VERIFIED') {
      addViolation(
        id,
        'SELF_CONSISTENCY_CLAIMED_VERIFIED',
        `Check ${id} is self-consistent only and MUST NOT be granted epistemicStatus='VERIFIED'.`
      );
    }

    // 2b. Partial cross-check (shared root) cannot claim full independent confirmation
    if (r.independenceLevel === 'PARTIAL_SHARED_ROOT' && r.isIndependentConfirmation) {
      addViolation(
        id,
        'PARTIAL_CLAIMED_INDEPENDENT',
        `Check ${id} has PARTIAL_SHARED_ROOT and MUST NOT claim isIndependentConfirmation=true.`
      );
    }

    // 3. Anti-fake-independence check (structural signs of independence on declared origin)
    if (r.independenceLevel === 'INDEPENDENT_EXTERNAL' || r.isIndependentConfirmation) {
      const srcMods = new Set(r.methodOrigin?.sourceModules ?? []);
      const srcSyms = new Set(r.methodOrigin?.sourceSymbols ?? []);
      const refMods = r.methodOrigin?.referenceModules ?? [];
      const refSyms = r.methodOrigin?.referenceSymbols ?? [];
      const overlappingMods = refMods.filter((m) => srcMods.has(m));
      const overlappingSyms = refSyms.filter((s) => srcSyms.has(s));
      const nonParamCoupling = (r.methodOrigin?.sharedDependencies ?? []).filter(
        (d) => d !== 'MobiusParams' && !d.startsWith('params:')
      );

      if (
        r.methodOrigin?.isSelfConsistentOnly ||
        refMods.length === 0 ||
        refSyms.length === 0 ||
        overlappingMods.length > 0 ||
        overlappingSyms.length > 0 ||
        nonParamCoupling.length > 0
      ) {
        addViolation(
          id,
          'FAKE_EXTERNAL_INDEPENDENCE',
          `Check ${id} claims external independence without disjoint declared reference implementation (overlappingMods=[${overlappingMods.join(', ')}], overlappingSyms=[${overlappingSyms.join(', ')}], coupling=[${nonParamCoupling.join(', ')}]).`
        );
      }
    }

    // 4. Explicit guard: VERIFIED is strictly forbidden on PENDING checks
    if (r.status === 'PENDING' && r.epistemicStatus === 'VERIFIED') {
      addViolation(
        id,
        'VERIFIED_ON_PENDING',
        `Check ${id} has status='PENDING' and MUST NOT carry epistemicStatus='VERIFIED'.`
      );
    }

    // 4b. General PENDING metadata consistency
    if (
      r.status === 'PENDING' &&
      (r.epistemicStatus !== 'PENDING' ||
        r.evidenceCategory !== 'PENDING_VERIFICATION' ||
        r.isIndependentConfirmation ||
        r.independenceLevel !== 'NOT_APPLICABLE_PENDING')
    ) {
      addViolation(
        id,
        'PENDING_MISLABELED',
        `Check ${id} has status PENDING with mismatched epistemicStatus/evidenceCategory/independenceLevel.`
      );
    }

    if (
      r.status !== 'PENDING' &&
      (r.epistemicStatus === 'PENDING' ||
        r.evidenceCategory === 'PENDING_VERIFICATION' ||
        r.independenceLevel === 'NOT_APPLICABLE_PENDING')
    ) {
      addViolation(
        id,
        'PENDING_MISLABELED',
        `Check ${id} is marked ${r.status} while carrying PENDING epistemic/independence metadata.`
      );
    }

    // 5. Numeric residual vs tolerance consistency on PASS
    if (r.status === 'PASS' && r.residual !== null && r.tolerance !== null) {
      if (!Number.isFinite(r.residual) || r.residual > r.tolerance) {
        addViolation(
          id,
          'RESIDUAL_EXCEEDS_TOLERANCE_ON_PASS',
          `Check ${id} reported PASS with residual=${r.residual} > tolerance=${r.tolerance}.`
        );
      }
    }

    // 6. Pairwise residual integrity check (prevents hiding individual comparison failures)
    if (r.pairwiseResiduals !== undefined) {
      if (!Array.isArray(r.pairwiseResiduals)) {
        addViolation(
          id,
          'PAIRWISE_RESIDUAL_VIOLATION',
          `Check ${id} has non-array pairwiseResiduals.`
        );
      } else {
        for (const pair of r.pairwiseResiduals) {
          const validPairFields =
            hasNonEmptyString(pair.comparisonId) &&
            hasNonEmptyString(pair.label) &&
            hasNonEmptyString(pair.leftEstimator?.sourceModule) &&
            hasNonEmptyString(pair.leftEstimator?.sourceSymbol) &&
            hasNonEmptyString(pair.rightEstimator?.sourceModule) &&
            hasNonEmptyString(pair.rightEstimator?.sourceSymbol) &&
            typeof pair.residual === 'number' &&
            Number.isFinite(pair.residual) &&
            typeof pair.tolerance === 'number' &&
            Number.isFinite(pair.tolerance) &&
            pair.tolerance >= 0;

          if (!validPairFields) {
            addViolation(
              id,
              'PAIRWISE_RESIDUAL_VIOLATION',
              `Check ${id} contains incomplete or non-finite pairwise residual entry (${String(pair?.comparisonId)}).`
            );
          } else if (r.status === 'PASS' && (!pair.passed || pair.residual > pair.tolerance)) {
            addViolation(
              id,
              'PAIRWISE_RESIDUAL_VIOLATION',
              `Check ${id} reported PASS while pairwise comparison ${pair.comparisonId} has residual=${pair.residual} > tolerance=${pair.tolerance} (passed=${pair.passed}).`
            );
          }
        }
      }
    }

    // Tally independence levels
    if (r.status === 'PENDING' || r.independenceLevel === 'NOT_APPLICABLE_PENDING') {
      pendingCount++;
    } else if (r.independenceLevel === 'INDEPENDENT_EXTERNAL' && r.isIndependentConfirmation) {
      independentConfirmationCount++;
    } else if (r.independenceLevel === 'PARTIAL_SHARED_ROOT') {
      partialCrossCheckCount++;
    } else {
      selfConsistencyCount++;
    }
  }

  return {
    auditCapability: 'STRUCTURAL_INDEPENDENCE_AUDIT',
    auditLimitations: [
      'Verifies declared provenance fields, module/symbol overlaps, coupling declarations, and residual/tolerance consistency.',
      'Does NOT perform static AST or runtime call-graph analysis; therefore cannot automatically prove full code-level independence of two external implementations.',
    ],
    totalAudited: results.length,
    validCount: results.length - violatedIds.size,
    violationCount: violations.length,
    violations,
    independentConfirmationCount,
    partialCrossCheckCount,
    selfConsistencyCount,
    pendingCount,
  };
}

/**
 * Generates Group 5 meta-validation checks (GRVL-PI-01 .. GRVL-PI-03) auditing
 * provenance completeness, structural anti-pseudo-independence discipline, and M2 readiness.
 */
export function runProvenanceAndIndependenceChecks(
  priorResults: GrvlCheckResult[]
): GrvlCheckResult[] {
  const preAudit = auditGrvlResults(priorResults);

  const schemaOrNumericViolations = preAudit.violations.filter(
    (v) =>
      v.code === 'MISSING_REQUIRED_FIELD' ||
      v.code === 'INVALID_FIELD_VALUE' ||
      v.code === 'RESIDUAL_EXCEEDS_TOLERANCE_ON_PASS' ||
      v.code === 'PAIRWISE_RESIDUAL_VIOLATION'
  );
  const independenceViolations = preAudit.violations.filter(
    (v) =>
      v.code === 'SELF_CONSISTENCY_CLAIMED_INDEPENDENT' ||
      v.code === 'SELF_CONSISTENCY_CLAIMED_VERIFIED' ||
      v.code === 'PARTIAL_CLAIMED_INDEPENDENT' ||
      v.code === 'FAKE_EXTERNAL_INDEPENDENCE' ||
      v.code === 'VERIFIED_ON_PENDING' ||
      v.code === 'PENDING_MISLABELED'
  );

  const pi01Pass = schemaOrNumericViolations.length === 0;
  const pi02Pass = independenceViolations.length === 0;

  return [
    {
      checkId: 'GRVL-PI-01',
      group: 'PROVENANCE_AND_INDEPENDENCE',
      title: 'Mandatory Provenance Schema & Split-Residual Consistency Audit',
      inputParams: { auditedCheckIds: priorResults.map((r) => r.checkId) },
      computationMethod:
        'provenanceValidator.auditGrvlResults verifying all mandatory fields, methodOrigin structure, and primary + pairwise residual<=tolerance invariants',
      expected:
        '0 missing/invalid mandatory provenance fields and 0 primary or pairwise residual/tolerance contradictions across all prior checks',
      actual: pi01Pass
        ? `All ${priorResults.length}/${priorResults.length} checks have complete provenance records and consistent primary + pairwise residuals`
        : `${schemaOrNumericViolations.length} provenance/tolerance violation(s): ${schemaOrNumericViolations.map((v) => v.message).join(' | ')}`,
      residual: schemaOrNumericViolations.length,
      tolerance: 0,
      status: pi01Pass ? 'PASS' : 'FAIL',
      epistemicStatus: 'ENGINEERING-CHECK',
      evidenceCategory: 'ENGINEERING_REGRESSION',
      methodOrigin: {
        sourceModules: ['src/grvl/provenanceValidator.ts'],
        sourceSymbols: ['auditGrvlResults'],
        representationOrigins: ['ANALYTICAL', 'DISCRETE_MESH'],
        referenceModules: [],
        referenceSymbols: [],
        sharedDependencies: ['GrvlCheckResult[]'],
        isSelfConsistentOnly: true,
      },
      independenceLevel: 'NONE_SELF_CONSISTENCY',
      isIndependentConfirmation: false,
      domainOfValidity:
        'Declarative schema and numeric residual consistency audit of GRVL validation records (STRUCTURAL_INDEPENDENCE_AUDIT).',
      notes: [
        'Verifies checkId, group, title, inputParams, computationMethod, expected, actual, residual, tolerance, pairwiseResiduals, status, epistemicStatus, evidenceCategory, methodOrigin, independenceLevel, isIndependentConfirmation, domainOfValidity, and notes.',
      ],
    },
    {
      checkId: 'GRVL-PI-02',
      group: 'PROVENANCE_AND_INDEPENDENCE',
      title: 'Structural Independence Audit & Self-Consistency Separation Guard',
      inputParams: {
        auditCapability: preAudit.auditCapability,
        totalPriorChecks: priorResults.length,
        selfConsistencyCount: preAudit.selfConsistencyCount,
        partialCrossCheckCount: preAudit.partialCrossCheckCount,
        independentConfirmationCount: preAudit.independentConfirmationCount,
        pendingCount: preAudit.pendingCount,
      },
      computationMethod:
        'provenanceValidator.auditGrvlResults (STRUCTURAL_INDEPENDENCE_AUDIT over declared origins, modules, symbols, coupling, and PENDING/VERIFIED rules)',
      expected:
        '0 self-consistent/partial checks claiming independent confirmation; 0 VERIFIED on PENDING; 0 declared-module overlaps on external independence claims',
      actual: pi02Pass
        ? `Structural audit clean across ${priorResults.length} checks (SELF_CONSISTENCY=${preAudit.selfConsistencyCount}, PARTIAL_CROSS_CHECK=${preAudit.partialCrossCheckCount}, INDEPENDENT_EXTERNAL=${preAudit.independentConfirmationCount}, PENDING=${preAudit.pendingCount})`
        : `${independenceViolations.length} epistemic violation(s): ${independenceViolations.map((v) => v.message).join(' | ')}`,
      residual: independenceViolations.length,
      tolerance: 0,
      status: pi02Pass ? 'PASS' : 'FAIL',
      epistemicStatus: 'ENGINEERING-CHECK',
      evidenceCategory: 'ENGINEERING_REGRESSION',
      methodOrigin: {
        sourceModules: ['src/grvl/provenanceValidator.ts'],
        sourceSymbols: ['auditGrvlResults'],
        representationOrigins: ['ANALYTICAL', 'DISCRETE_MESH'],
        referenceModules: [],
        referenceSymbols: [],
        sharedDependencies: ['GrvlCheckResult[]'],
        isSelfConsistentOnly: true,
      },
      independenceLevel: 'NONE_SELF_CONSISTENCY',
      isIndependentConfirmation: false,
      domainOfValidity:
        'STRUCTURAL_INDEPENDENCE_AUDIT over declared provenance metadata. Does NOT inspect AST or runtime import graphs to formally prove code independence.',
      notes: [
        'Self-consistency checks are explicitly tagged NONE_SELF_CONSISTENCY (SELF_CONSISTENCY) and isIndependentConfirmation=false.',
        'Multi-estimator checks sharing R2.1 parameterization root are capped at PARTIAL_SHARED_ROOT (PARTIAL_CROSS_CHECK).',
      ],
    },
    {
      checkId: 'GRVL-PI-03',
      group: 'PROVENANCE_AND_INDEPENDENCE',
      title: 'External Multi-Method Independent Confirmation (M2 Multi-Method Engine)',
      inputParams: {
        grvlVersion: '0.1.0',
        currentIndependentExternalChecks: preAudit.independentConfirmationCount,
      },
      computationMethod:
        'Deferred to M2 (Multi-Method Geometry Engine with independently derived external geometry engine/CAS/FEM)',
      expected:
        'Independent confirmation from a non-R2.1 mathematical formulation and implementation with zero shared code root',
      actual:
        'PENDING: GRVL v0.1 contains 0 fabricated external methods; highest cross-check level in v0.1 is PARTIAL_SHARED_ROOT (PARTIAL_CROSS_CHECK).',
      residual: null,
      tolerance: null,
      status: 'PENDING',
      epistemicStatus: 'PENDING',
      evidenceCategory: 'PENDING_VERIFICATION',
      methodOrigin: {
        sourceModules: ['src/grvl/provenanceValidator.ts'],
        sourceSymbols: ['runProvenanceAndIndependenceChecks'],
        representationOrigins: ['UNKNOWN'],
        referenceModules: [],
        referenceSymbols: [],
        sharedDependencies: [],
        isSelfConsistentOnly: false,
      },
      independenceLevel: 'NOT_APPLICABLE_PENDING',
      isIndependentConfirmation: false,
      domainOfValidity: 'Reserved for M2 Multi-Method Geometry Engine; intentionally unfulfilled in GRVL v0.1 / M1.0.1.',
      notes: [
        'Explicitly kept PENDING to prevent creating fictitious independent methods prior to M2.',
      ],
    },
  ];
}
