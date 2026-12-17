/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { MobiusParams } from '../types';
import { runAnalyticalInvariantChecks } from './analyticalInvariants';
import { runDimensionlessValidationChecks } from './dimensionlessValidation';
import { runScaleInvarianceChecks } from './scaleInvariance';
import { runCriticalStateValidationChecks } from './criticalStateValidation';
import {
  auditGrvlResults,
  runProvenanceAndIndependenceChecks,
} from './provenanceValidator';
import {
  GRVL_VERSION,
  type GrvlCheckGroup,
  type GrvlCheckResult,
  type GrvlEvidenceCategory,
  type GrvlIndependenceLevel,
  type GrvlSuiteOptions,
  type GrvlValidationReport,
  type GrvlValidationSummary,
} from './types';

function summarizeResults(results: GrvlCheckResult[]): GrvlValidationSummary {
  const groups: GrvlCheckGroup[] = [
    'ANALYTICAL_INVARIANTS',
    'DIMENSIONLESS_VALIDATION',
    'SCALE_INVARIANCE',
    'CRITICAL_STATE_VALIDATION',
    'PROVENANCE_AND_INDEPENDENCE',
  ];

  const byGroup = Object.fromEntries(
    groups.map((g) => [g, { total: 0, passed: 0, failed: 0, pending: 0 }])
  ) as GrvlValidationSummary['byGroup'];

  const byEvidenceCategory: Record<GrvlEvidenceCategory, number> = {
    MATHEMATICALLY_PROVEN: 0,
    NUMERICALLY_VERIFIED: 0,
    ENGINEERING_REGRESSION: 0,
    PENDING_VERIFICATION: 0,
  };

  const byIndependenceLevel: Record<GrvlIndependenceLevel, number> = {
    NONE_SELF_CONSISTENCY: 0,
    PARTIAL_SHARED_ROOT: 0,
    INDEPENDENT_EXTERNAL: 0,
    NOT_APPLICABLE_PENDING: 0,
  };

  let passed = 0;
  let failed = 0;
  let pending = 0;

  for (const r of results) {
    byGroup[r.group].total++;
    if (r.status === 'PASS') {
      passed++;
      byGroup[r.group].passed++;
    } else if (r.status === 'FAIL') {
      failed++;
      byGroup[r.group].failed++;
    } else {
      pending++;
      byGroup[r.group].pending++;
    }
    byEvidenceCategory[r.evidenceCategory]++;
    byIndependenceLevel[r.independenceLevel]++;
  }

  return {
    total: results.length,
    passed,
    failed,
    pending,
    byGroup,
    byEvidenceCategory,
    byIndependenceLevel,
  };
}

/**
 * Executes the complete GRVL v0.1 validation suite across all 5 groups
 * strictly as an external validation layer atop the frozen R2.1 mathematical core.
 */
export function runGrvlValidationSuite(
  params: MobiusParams,
  options: GrvlSuiteOptions = {}
): GrvlValidationReport {
  const domainResults: GrvlCheckResult[] = [
    ...runAnalyticalInvariantChecks(params, options),
    ...runDimensionlessValidationChecks(params),
    ...runScaleInvarianceChecks(params, options),
    ...runCriticalStateValidationChecks(params),
  ];

  const provenanceChecks = runProvenanceAndIndependenceChecks(domainResults);
  const allResults = [...domainResults, ...provenanceChecks];
  const provenanceAudit = auditGrvlResults(allResults);
  const summary = summarizeResults(allResults);

  return {
    grvlVersion: GRVL_VERSION,
    mathCoreVersion: 'R2.1',
    researchBaseline: 'MMG 2.4.2 — Research Baseline',
    params: { ...params },
    results: allResults,
    provenanceAudit,
    summary,
  };
}

export * from './types';
export { runAnalyticalInvariantChecks } from './analyticalInvariants';
export {
  computeDimensionlessAreaEnvelope,
  runDimensionlessValidationChecks,
} from './dimensionlessValidation';
export { runScaleInvarianceChecks } from './scaleInvariance';
export { runCriticalStateValidationChecks } from './criticalStateValidation';
export {
  auditGrvlResults,
  mapIndependenceLevelToEpistemicTaxonomy,
  runProvenanceAndIndependenceChecks,
} from './provenanceValidator';
