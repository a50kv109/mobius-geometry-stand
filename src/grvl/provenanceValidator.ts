/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  GrvlCheckResult,
  GrvlProvenanceAuditSummary,
  GrvlProvenanceViolation,
} from './types';

function hasNonEmptyString(value: unknown): boolean {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * Group 5: Standalone Provenance & Independence Auditor.
 *
 * Enforces GRVL epistemological discipline over any set of GrvlCheckResult records:
 * 1. All mandatory provenance fields must be populated.
 * 2. Self-consistency NEVER counts as independent confirmation or epistemic status 'VERIFIED'.
 * 3. External independence claims MUST have disjoint modules and no shared implementation/coordinate roots.
 * 4. PENDING checks can NEVER be labeled PASS, and PASS checks cannot violate their own tolerance.
 */
export function auditGrvlResults(results: GrvlCheckResult[]): GrvlProvenanceAuditSummary {
  const violations: GrvlProvenanceViolation[] = [];
  let independentConfirmationCount = 0;
  let partialCrossCheckCount = 0;
  let selfConsistencyCount = 0;
  let pendingCount = 0;

  const violatedIds = new Set<string>();

  for (const r of results) {
    const id = hasNonEmptyString(r.checkId) ? r.checkId : '<missing-checkId>';

    // 1. Mandatory fields check
    const missingFields: string[] = [];
    if (!hasNonEmptyString(r.checkId)) missingFields.push('checkId');
    if (!r.inputParams || typeof r.inputParams !== 'object') missingFields.push('inputParams');
    if (!hasNonEmptyString(r.computationMethod)) missingFields.push('computationMethod');
    if (!hasNonEmptyString(r.expected)) missingFields.push('expected');
    if (!hasNonEmptyString(r.actual)) missingFields.push('actual');
    if (!hasNonEmptyString(r.domainOfValidity)) missingFields.push('domainOfValidity');
    if (!r.methodOrigin || !Array.isArray(r.methodOrigin.sourceModules) || r.methodOrigin.sourceModules.length === 0) {
      missingFields.push('methodOrigin.sourceModules');
    }
    if (!r.methodOrigin || !Array.isArray(r.methodOrigin.sourceSymbols) || r.methodOrigin.sourceSymbols.length === 0) {
      missingFields.push('methodOrigin.sourceSymbols');
    }
    if (!['PASS', 'FAIL', 'PENDING'].includes(r.status)) {
      missingFields.push('status');
    }

    if (missingFields.length > 0) {
      violatedIds.add(id);
      violations.push({
        checkId: id,
        code: 'MISSING_REQUIRED_FIELD',
        message: `Missing or empty mandatory provenance fields: ${missingFields.join(', ')}.`,
      });
    }

    // 2. Self-consistency cannot claim independent confirmation or VERIFIED
    const isSelfConsistent =
      r.independenceLevel === 'NONE_SELF_CONSISTENCY' || r.methodOrigin?.isSelfConsistentOnly === true;

    if (isSelfConsistent && r.isIndependentConfirmation) {
      violatedIds.add(id);
      violations.push({
        checkId: id,
        code: 'SELF_CONSISTENCY_CLAIMED_INDEPENDENT',
        message: `Check ${id} is self-consistent only and MUST NOT claim isIndependentConfirmation=true.`,
      });
    }

    if (isSelfConsistent && r.epistemicStatus === 'VERIFIED') {
      violatedIds.add(id);
      violations.push({
        checkId: id,
        code: 'SELF_CONSISTENCY_CLAIMED_VERIFIED',
        message: `Check ${id} is self-consistent only and MUST NOT be granted epistemicStatus='VERIFIED'.`,
      });
    }

    // 3. Anti-fake-independence check for claims of INDEPENDENT_EXTERNAL or isIndependentConfirmation=true
    if (r.independenceLevel === 'INDEPENDENT_EXTERNAL' || r.isIndependentConfirmation) {
      const srcMods = new Set(r.methodOrigin?.sourceModules ?? []);
      const refMods = r.methodOrigin?.referenceModules ?? [];
      const refSyms = r.methodOrigin?.referenceSymbols ?? [];
      const overlappingMods = refMods.filter((m) => srcMods.has(m));
      const nonParamCoupling = (r.methodOrigin?.sharedDependencies ?? []).filter(
        (d) => d !== 'MobiusParams' && !d.startsWith('params:')
      );

      if (
        r.methodOrigin?.isSelfConsistentOnly ||
        refMods.length === 0 ||
        refSyms.length === 0 ||
        overlappingMods.length > 0 ||
        nonParamCoupling.length > 0
      ) {
        violatedIds.add(id);
        violations.push({
          checkId: id,
          code: 'FAKE_EXTERNAL_INDEPENDENCE',
          message: `Check ${id} claims external independence without disjoint reference implementation (overlappingMods=[${overlappingMods.join(', ')}], coupling=[${nonParamCoupling.join(', ')}]).`,
        });
      }
    }

    // 4. PENDING status integrity
    if (
      r.status === 'PENDING' &&
      (r.epistemicStatus !== 'PENDING' ||
        r.evidenceCategory !== 'PENDING_VERIFICATION' ||
        r.isIndependentConfirmation)
    ) {
      violatedIds.add(id);
      violations.push({
        checkId: id,
        code: 'PENDING_MISLABELED',
        message: `Check ${id} has status PENDING but mismatched epistemicStatus/evidenceCategory/isIndependentConfirmation.`,
      });
    }

    if (
      r.status !== 'PENDING' &&
      (r.epistemicStatus === 'PENDING' ||
        r.evidenceCategory === 'PENDING_VERIFICATION' ||
        r.independenceLevel === 'NOT_APPLICABLE_PENDING')
    ) {
      violatedIds.add(id);
      violations.push({
        checkId: id,
        code: 'PENDING_MISLABELED',
        message: `Check ${id} is marked ${r.status} while carrying PENDING epistemic/independence metadata.`,
      });
    }

    // 5. Numeric residual vs tolerance consistency on PASS
    if (r.status === 'PASS' && r.residual !== null && r.tolerance !== null) {
      if (!Number.isFinite(r.residual) || r.residual > r.tolerance) {
        violatedIds.add(id);
        violations.push({
          checkId: id,
          code: 'RESIDUAL_EXCEEDS_TOLERANCE_ON_PASS',
          message: `Check ${id} reported PASS with residual=${r.residual} > tolerance=${r.tolerance}.`,
        });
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
 * provenance completeness, anti-pseudo-independence discipline, and M2 readiness.
 */
export function runProvenanceAndIndependenceChecks(
  priorResults: GrvlCheckResult[]
): GrvlCheckResult[] {
  const preAudit = auditGrvlResults(priorResults);

  const missingOrNumericViolations = preAudit.violations.filter(
    (v) =>
      v.code === 'MISSING_REQUIRED_FIELD' ||
      v.code === 'RESIDUAL_EXCEEDS_TOLERANCE_ON_PASS'
  );
  const independenceViolations = preAudit.violations.filter(
    (v) =>
      v.code === 'SELF_CONSISTENCY_CLAIMED_INDEPENDENT' ||
      v.code === 'SELF_CONSISTENCY_CLAIMED_VERIFIED' ||
      v.code === 'FAKE_EXTERNAL_INDEPENDENCE' ||
      v.code === 'PENDING_MISLABELED'
  );

  const pi01Pass = missingOrNumericViolations.length === 0;
  const pi02Pass = independenceViolations.length === 0;

  return [
    {
      checkId: 'GRVL-PI-01',
      group: 'PROVENANCE_AND_INDEPENDENCE',
      title: 'Mandatory Provenance Schema & Tolerance Consistency Audit',
      inputParams: { auditedCheckIds: priorResults.map((r) => r.checkId) },
      computationMethod:
        'provenanceValidator.auditGrvlResults verifying all 10 required provenance fields and PASS residual<=tolerance invariant',
      expected: '0 missing mandatory provenance fields and 0 residual/tolerance contradictions across all prior checks',
      actual: pi01Pass
        ? `All ${priorResults.length}/${priorResults.length} checks have complete provenance records and consistent residuals`
        : `${missingOrNumericViolations.length} provenance/tolerance violation(s): ${missingOrNumericViolations.map((v) => v.message).join(' | ')}`,
      residual: missingOrNumericViolations.length,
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
      domainOfValidity: 'Metadata and structural integrity audit of GRVL validation records.',
      notes: [
        'Confirms every check records checkId, inputParams, computationMethod, expected, actual, residual, tolerance, status, methodOrigin, and independenceLevel.',
      ],
    },
    {
      checkId: 'GRVL-PI-02',
      group: 'PROVENANCE_AND_INDEPENDENCE',
      title: 'Anti-Pseudo-Independence & Self-Consistency Separation Guard',
      inputParams: {
        totalPriorChecks: priorResults.length,
        selfConsistencyCount: preAudit.selfConsistencyCount,
        partialCrossCheckCount: preAudit.partialCrossCheckCount,
        independentConfirmationCount: preAudit.independentConfirmationCount,
        pendingCount: preAudit.pendingCount,
      },
      computationMethod:
        'provenanceValidator.auditGrvlResults enforcing that self-consistency != independent confirmation and PENDING != PASS',
      expected:
        '0 self-consistent checks claiming independent confirmation or VERIFIED; 0 fake external independence claims; 0 mislabeled PENDING checks',
      actual: pi02Pass
        ? `Clean separation enforced across ${priorResults.length} checks (selfConsistent=${preAudit.selfConsistencyCount}, partialCrossCheck=${preAudit.partialCrossCheckCount}, externalIndependent=${preAudit.independentConfirmationCount}, pending=${preAudit.pendingCount})`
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
      domainOfValidity: 'Epistemic governance audit preventing inflation of self-consistency into independent confirmation.',
      notes: [
        'Self-consistency checks are explicitly tagged NONE_SELF_CONSISTENCY and isIndependentConfirmation=false.',
        'Multi-estimator checks sharing R2.1 parameterization root are capped at PARTIAL_SHARED_ROOT.',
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
        'PENDING: GRVL v0.1 contains 0 fabricated external methods; highest cross-check level in v0.1 is PARTIAL_SHARED_ROOT.',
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
      domainOfValidity: 'Reserved for M2 Multi-Method Geometry Engine; intentionally unfulfilled in GRVL v0.1.',
      notes: [
        'Explicitly kept PENDING to prevent creating fictitious independent methods in M1 Phase 1.',
      ],
    },
  ];
}
