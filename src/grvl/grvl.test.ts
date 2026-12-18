/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {
  R2_1_SOURCE_COMMIT,
  readHistoricalR2_1File,
} from '../../scripts/r2_1Baseline';
import type { MobiusParams } from '../types';
import { MOBIUS_PRESETS } from '../math/presets';
const DEFAULT_PARAMS: MobiusParams = MOBIUS_PRESETS[0].params;
import { computeGaussLegendreArea, NT05_REFERENCE_AREA } from '../math/quadrature';
import {
  GRVL_VERSION,
  auditGrvlResults,
  computeDimensionlessAreaEnvelope,
  mapIndependenceLevelToEpistemicTaxonomy,
  runAnalyticalInvariantChecks,
  runCriticalStateValidationChecks,
  runDimensionlessValidationChecks,
  runGrvlValidationSuite,
  runScaleInvarianceChecks,
  type GrvlCheckResult,
} from './index';

const NT05_PARAMS: MobiusParams = {
  R: 2.0,
  W: 0.8,
  n: 1,
  nu: 120,
  nv: 24,
  scaleX: 1.0,
  scaleY: 1.0,
  scaleZ: 1.0,
  twistOffset: 0.0,
};

test('GRVL-01: Full GRVL v0.1 suite passes canonical checks with honest PENDING items and 0 provenance violations', () => {
  const report = runGrvlValidationSuite(DEFAULT_PARAMS);

  assert.equal(report.grvlVersion, GRVL_VERSION);
  assert.equal(report.mathCoreVersion, 'R2.1');
  assert.equal(report.summary.failed, 0);
  assert.equal(report.summary.passed, 15);
  assert.equal(report.summary.pending, 2);
  assert.equal(report.summary.total, 17);

  // Explicit PENDING checks must be GRVL-CS-04 and GRVL-PI-03
  const pendingIds = report.results.filter((r) => r.status === 'PENDING').map((r) => r.checkId).sort();
  assert.deepEqual(pendingIds, ['GRVL-CS-04', 'GRVL-PI-03']);

  // Provenance audit must report 0 violations and 0 fabricated external independent confirmations
  assert.equal(report.provenanceAudit.violationCount, 0);
  assert.equal(report.provenanceAudit.independentConfirmationCount, 0);
  assert.ok(report.provenanceAudit.partialCrossCheckCount >= 3);
  assert.ok(report.provenanceAudit.selfConsistencyCount >= 10);
});

test('GRVL-02: NT-05 benchmark (R=2, W=0.8) passes all checks with exact dimensionless A/(R*W)', () => {
  const report = runGrvlValidationSuite(NT05_PARAMS);
  assert.equal(report.summary.failed, 0);
  assert.equal(report.provenanceAudit.violationCount, 0);

  const dim01 = report.results.find((r) => r.checkId === 'GRVL-DIM-01');
  assert.ok(dim01);
  assert.equal(dim01.status, 'PASS');
  assert.equal(dim01.independenceLevel, 'PARTIAL_SHARED_ROOT');
  assert.equal(dim01.isIndependentConfirmation, false);

  const expectedRatio = NT05_REFERENCE_AREA / (NT05_PARAMS.R * NT05_PARAMS.W);
  assert.ok(Math.abs(expectedRatio - 6.293768644373046) < 1e-12);
  assert.ok(dim01.actual.includes(expectedRatio.toFixed(9)));
});

test('GRVL-03: Group 1 Analytical Invariants confirm K < 0 and ruled identity across regular regimes', () => {
  for (const ratio of [0.5, 1.5, 2.0, 3.0, 4.0]) {
    const p: MobiusParams = { ...DEFAULT_PARAMS, W: DEFAULT_PARAMS.R * ratio };
    const checks = runAnalyticalInvariantChecks(p);
    assert.equal(checks.length, 4);
    for (const c of checks) {
      assert.equal(c.status, 'PASS', `Expected ${c.checkId} PASS for W/R=${ratio}: ${c.actual}`);
      assert.equal(c.isIndependentConfirmation, false);
    }
  }
});

test('GRVL-04: Group 1 Centerline closed-form check (GRVL-AI-04) returns PENDING outside isotropic n=1, twistOffset=0', () => {
  const experimentalCases: MobiusParams[] = [
    { ...DEFAULT_PARAMS, n: 3 },
    { ...DEFAULT_PARAMS, twistOffset: 0.3 },
    { ...DEFAULT_PARAMS, scaleZ: 1.5 },
  ];

  for (const p of experimentalCases) {
    const checks = runAnalyticalInvariantChecks(p);
    const ai01 = checks.find((c) => c.checkId === 'GRVL-AI-01');
    const ai04 = checks.find((c) => c.checkId === 'GRVL-AI-04');
    assert.equal(ai01?.status, 'PASS');
    assert.equal(ai04?.status, 'PENDING');
    assert.equal(ai04?.epistemicStatus, 'PENDING');
    assert.equal(ai04?.evidenceCategory, 'PENDING_VERIFICATION');
  }
});

test('GRVL-05: Group 2 Dimensionless Validation prevents Grok doubling error (W vs w = W/2)', () => {
  const checks = runDimensionlessValidationChecks(NT05_PARAMS);
  assert.equal(checks.length, 3);
  for (const c of checks) {
    assert.equal(c.status, 'PASS', `${c.checkId} failed: ${c.actual}`);
  }

  // Explicitly verify the doubling bug breaches the proven Jensen envelope
  const area = computeGaussLegendreArea(NT05_PARAMS, 32);
  const correctRatio = area / (NT05_PARAMS.R * NT05_PARAMS.W);
  const doubledBugRatio = area / (NT05_PARAMS.R * (NT05_PARAMS.W / 2));
  const envelope = computeDimensionlessAreaEnvelope(NT05_PARAMS.W / NT05_PARAMS.R, 1);

  assert.ok(correctRatio > envelope.lowerBound && correctRatio <= envelope.upperBound);
  assert.ok(doubledBugRatio > envelope.upperBound);
  assert.ok(Math.abs(doubledBugRatio / correctRatio - 2.0) < 1e-14);
});

test('GRVL-06: Group 2 isotropic dimensionless checks return PENDING for anisotropic scaling', () => {
  const anisotropic: MobiusParams = { ...DEFAULT_PARAMS, scaleX: 1.2, scaleY: 1.0, scaleZ: 0.8 };
  const checks = runDimensionlessValidationChecks(anisotropic);
  const dim01 = checks.find((c) => c.checkId === 'GRVL-DIM-01');
  const dim02 = checks.find((c) => c.checkId === 'GRVL-DIM-02');
  const dim03 = checks.find((c) => c.checkId === 'GRVL-DIM-03');

  assert.equal(dim01?.status, 'PENDING');
  assert.equal(dim02?.status, 'PENDING');
  assert.equal(dim03?.status, 'PASS');
});

test('GRVL-07: Group 3 Scale Invariance verifies A(lambda*R, lambda*W) = lambda^2 * A(R, W) and fixed W/R invariance', () => {
  const checks = runScaleInvarianceChecks(DEFAULT_PARAMS, {
    scaleFactors: [0.1, 0.25, 0.5, 2.0, 5.0, 10.0],
    aspectRatioTestRadii: [0.5, 1.5, 3.0, 6.0],
  });
  assert.equal(checks.length, 3);
  for (const c of checks) {
    assert.equal(c.status, 'PASS', `${c.checkId} failed: ${c.actual}`);
    assert.ok(c.residual !== null && c.tolerance !== null && c.residual <= c.tolerance);
  }
  // SI-01 and SI-02 are self-consistent only; SI-03 is partial cross-estimator check
  assert.equal(checks[0].independenceLevel, 'NONE_SELF_CONSISTENCY');
  assert.equal(checks[1].independenceLevel, 'NONE_SELF_CONSISTENCY');
  assert.equal(checks[2].independenceLevel, 'PARTIAL_SHARED_ROOT');
});

test('GRVL-08: Group 4 Critical State Validation enforces W/R=2,4 thresholds, witnesses, experimental isolation, and PENDING scope', () => {
  const checks = runCriticalStateValidationChecks(DEFAULT_PARAMS);
  assert.equal(checks.length, 4);

  const byId = new Map(checks.map((c) => [c.checkId, c]));
  assert.equal(byId.get('GRVL-CS-01')?.status, 'PASS');
  assert.equal(byId.get('GRVL-CS-02')?.status, 'PASS');
  assert.equal(byId.get('GRVL-CS-03')?.status, 'PASS');
  assert.equal(byId.get('GRVL-CS-04')?.status, 'PENDING');

  // Verify classifier is never called a general self-intersection detector
  const cs01 = byId.get('GRVL-CS-01')!;
  assert.ok(cs01.domainOfValidity.includes('NOT a general 3D self-intersection detector'));

  // Verify experimental parameters stay isolated
  const expChecks = runCriticalStateValidationChecks({ ...DEFAULT_PARAMS, n: 3, twistOffset: 0.2 });
  assert.equal(expChecks.find((c) => c.checkId === 'GRVL-CS-03')?.status, 'PASS');
});

test('GRVL-09: Group 5 Provenance Auditor rejects fake independence, self-consistent VERIFIED, mislabeled PENDING, and tolerance violations', () => {
  const validTemplate = runAnalyticalInvariantChecks(DEFAULT_PARAMS)[0];

  const badSelfConsistentIndependent: GrvlCheckResult = {
    ...validTemplate,
    checkId: 'BAD-01',
    independenceLevel: 'NONE_SELF_CONSISTENCY',
    isIndependentConfirmation: true,
    epistemicStatus: 'VERIFIED',
  };

  const badFakeExternal: GrvlCheckResult = {
    ...validTemplate,
    checkId: 'BAD-02',
    independenceLevel: 'INDEPENDENT_EXTERNAL',
    isIndependentConfirmation: true,
    methodOrigin: {
      sourceModules: ['src/math/mobius.ts'],
      sourceSymbols: ['computeLocalMetrics'],
      representationOrigins: ['ANALYTICAL'],
      referenceModules: ['src/math/mobius.ts'], // overlapping module!
      referenceSymbols: ['evaluateMobiusPosition'],
      sharedDependencies: ['evaluateMobiusPosition'],
      isSelfConsistentOnly: false,
    },
  };

  const badPendingMarkedPass: GrvlCheckResult = {
    ...validTemplate,
    checkId: 'BAD-03',
    status: 'PASS',
    epistemicStatus: 'PENDING',
    evidenceCategory: 'PENDING_VERIFICATION',
    independenceLevel: 'NOT_APPLICABLE_PENDING',
  };

  const badToleranceViolation: GrvlCheckResult = {
    ...validTemplate,
    checkId: 'BAD-04',
    status: 'PASS',
    residual: 1e-3,
    tolerance: 1e-9,
  };

  const badMissingFields: GrvlCheckResult = {
    ...validTemplate,
    checkId: 'BAD-05',
    computationMethod: '',
    methodOrigin: {
      ...validTemplate.methodOrigin,
      sourceModules: [],
    },
  };

  const audit = auditGrvlResults([
    badSelfConsistentIndependent,
    badFakeExternal,
    badPendingMarkedPass,
    badToleranceViolation,
    badMissingFields,
  ]);

  const codes = new Set(audit.violations.map((v) => v.code));
  assert.ok(codes.has('SELF_CONSISTENCY_CLAIMED_INDEPENDENT'));
  assert.ok(codes.has('SELF_CONSISTENCY_CLAIMED_VERIFIED'));
  assert.ok(codes.has('FAKE_EXTERNAL_INDEPENDENCE'));
  assert.ok(codes.has('PENDING_MISLABELED'));
  assert.ok(codes.has('RESIDUAL_EXCEEDS_TOLERANCE_ON_PASS'));
  assert.ok(codes.has('MISSING_REQUIRED_FIELD'));
  assert.equal(audit.validCount, 0);
});

test('GRVL-10: Invalid input domain fails cleanly without crashing or silent PASS', () => {
  const invalidParams: MobiusParams = { ...DEFAULT_PARAMS, W: -2.0 };
  const report = runGrvlValidationSuite(invalidParams);
  assert.ok(report.summary.failed > 0);
  assert.equal(report.provenanceAudit.violationCount, 0);
});

test('GRVL-11: Frozen Math Core R2.1 matches BASELINE_MANIFEST.json with 0 hash mismatches', () => {
  const manifest = JSON.parse(
    fs.readFileSync('docs/research/BASELINE_MANIFEST.json', 'utf8')
  ) as {
    aggregateSha256: string;
    fileCount: number;
    files: Array<{ path: string; sha256: string }>;
  };

  assert.equal(manifest.files.length, 28);
  assert.equal(manifest.fileCount, 28);

  const lines: string[] = [];
  for (const entry of manifest.files) {
    const content = readHistoricalR2_1File(entry.path);
    const actualHash = crypto.createHash('sha256').update(content).digest('hex');
    assert.equal(
      actualHash,
      entry.sha256,
      `Hash mismatch on frozen core file at ${R2_1_SOURCE_COMMIT}: ${entry.path}`
    );
    lines.push(`${actualHash}  ${entry.path}`);
  }

  const computedAggregate = crypto
    .createHash('sha256')
    .update(lines.join('\n') + '\n')
    .digest('hex');
  assert.equal(
    computedAggregate,
    'a9a454f5033598a46f0b45c56478baefd1bfbeb75ecfb3d7997f0c7053c97087'
  );
  assert.equal(computedAggregate, manifest.aggregateSha256);
});

test('GRVL-12: GRVL-DIM-01 and GRVL-SI-03 preserve separate pairwise residuals (GL-Simpson, GL-Discrete, Simpson-Discrete) with individual tolerances and estimator provenance', () => {
  const report = runGrvlValidationSuite(DEFAULT_PARAMS);

  for (const id of ['GRVL-DIM-01', 'GRVL-SI-03']) {
    const check = report.results.find((r) => r.checkId === id);
    assert.ok(check, `Missing ${id}`);
    assert.equal(check.status, 'PASS');
    assert.ok(Array.isArray(check.pairwiseResiduals));
    assert.equal(check.pairwiseResiduals.length, 3);

    const ids = check.pairwiseResiduals.map((p) => p.comparisonId);
    assert.deepEqual(ids, ['GL_VS_SIMPSON', 'GL_VS_DISCRETE', 'SIMPSON_VS_DISCRETE']);

    for (const pair of check.pairwiseResiduals) {
      assert.equal(pair.passed, true);
      assert.ok(Number.isFinite(pair.residual) && pair.residual <= pair.tolerance);
      assert.ok(pair.leftEstimator.sourceModule.length > 0);
      assert.ok(pair.leftEstimator.sourceSymbol.length > 0);
      assert.ok(pair.rightEstimator.sourceModule.length > 0);
      assert.ok(pair.rightEstimator.sourceSymbol.length > 0);
    }
  }

  // Confirm DIM-01 retains separate tighter tolerance for GL-Simpson vs mesh tolerance for Discrete
  const dim01 = report.results.find((r) => r.checkId === 'GRVL-DIM-01')!;
  const glSimp = dim01.pairwiseResiduals!.find((p) => p.comparisonId === 'GL_VS_SIMPSON')!;
  const glDisc = dim01.pairwiseResiduals!.find((p) => p.comparisonId === 'GL_VS_DISCRETE')!;
  const simpDisc = dim01.pairwiseResiduals!.find((p) => p.comparisonId === 'SIMPSON_VS_DISCRETE')!;
  assert.ok(glSimp.tolerance < glDisc.tolerance);
  assert.equal(glDisc.tolerance, simpDisc.tolerance);
  assert.ok(glDisc.residual > glSimp.residual);
});

test('GRVL-13: M1.0.1 Negative Provenance Auditor tests catch empty checkId, empty inputParams, missing methodOrigin, invalid status, VERIFIED on PENDING, PARTIAL independence inflation, negative tolerance, and hidden failing pairwise residual', () => {
  const base = runDimensionlessValidationChecks(DEFAULT_PARAMS)[0]; // GRVL-DIM-01 with pairwiseResiduals

  const cases: Array<{ label: string; entry: GrvlCheckResult; expectedCode: string }> = [
    {
      label: 'empty checkId',
      entry: { ...base, checkId: '   ' },
      expectedCode: 'MISSING_REQUIRED_FIELD',
    },
    {
      label: 'empty computationMethod',
      entry: { ...base, checkId: 'NEG-02', computationMethod: '' },
      expectedCode: 'MISSING_REQUIRED_FIELD',
    },
    {
      label: 'empty inputParams',
      entry: { ...base, checkId: 'NEG-03', inputParams: {} },
      expectedCode: 'MISSING_REQUIRED_FIELD',
    },
    {
      label: 'missing methodOrigin',
      entry: {
        ...base,
        checkId: 'NEG-04',
        methodOrigin: undefined as unknown as GrvlCheckResult['methodOrigin'],
      },
      expectedCode: 'MISSING_REQUIRED_FIELD',
    },
    {
      label: 'empty representationOrigins',
      entry: {
        ...base,
        checkId: 'NEG-05',
        methodOrigin: { ...base.methodOrigin, representationOrigins: [] },
      },
      expectedCode: 'MISSING_REQUIRED_FIELD',
    },
    {
      label: 'invalid status value',
      entry: {
        ...base,
        checkId: 'NEG-06',
        status: 'PASSED' as unknown as GrvlCheckResult['status'],
      },
      expectedCode: 'INVALID_FIELD_VALUE',
    },
    {
      label: 'negative tolerance',
      entry: { ...base, checkId: 'NEG-07', tolerance: -1e-6 },
      expectedCode: 'INVALID_FIELD_VALUE',
    },
    {
      label: 'VERIFIED on PENDING',
      entry: {
        ...base,
        checkId: 'NEG-08',
        status: 'PENDING',
        epistemicStatus: 'VERIFIED',
        evidenceCategory: 'PENDING_VERIFICATION',
        independenceLevel: 'NOT_APPLICABLE_PENDING',
        isIndependentConfirmation: false,
      },
      expectedCode: 'VERIFIED_ON_PENDING',
    },
    {
      label: 'PARTIAL_SHARED_ROOT claiming independent confirmation',
      entry: {
        ...base,
        checkId: 'NEG-09',
        independenceLevel: 'PARTIAL_SHARED_ROOT',
        isIndependentConfirmation: true,
      },
      expectedCode: 'PARTIAL_CLAIMED_INDEPENDENT',
    },
    {
      label: 'PASS with hidden failing pairwise residual',
      entry: {
        ...base,
        checkId: 'NEG-10',
        status: 'PASS',
        pairwiseResiduals: [
          {
            ...base.pairwiseResiduals![1],
            residual: 0.25,
            tolerance: 0.005,
            passed: false,
          },
        ],
      },
      expectedCode: 'PAIRWISE_RESIDUAL_VIOLATION',
    },
  ];

  for (const c of cases) {
    const audit = auditGrvlResults([c.entry]);
    assert.ok(
      audit.violations.some((v) => v.code === c.expectedCode),
      `Expected ${c.expectedCode} for case "${c.label}", got: ${audit.violations.map((v) => v.code).join(', ')}`
    );
  }
});

test('GRVL-14: Provenance Auditor declares STRUCTURAL_INDEPENDENCE_AUDIT capability/limitations and maps epistemic taxonomy cleanly', () => {
  const report = runGrvlValidationSuite(DEFAULT_PARAMS);
  assert.equal(report.provenanceAudit.auditCapability, 'STRUCTURAL_INDEPENDENCE_AUDIT');
  assert.ok(report.provenanceAudit.auditLimitations.length >= 2);
  assert.ok(
    report.provenanceAudit.auditLimitations.some((l) => l.includes('AST') || l.includes('call-graph'))
  );

  assert.equal(mapIndependenceLevelToEpistemicTaxonomy('NONE_SELF_CONSISTENCY'), 'SELF_CONSISTENCY');
  assert.equal(mapIndependenceLevelToEpistemicTaxonomy('PARTIAL_SHARED_ROOT'), 'PARTIAL_CROSS_CHECK');
  assert.equal(mapIndependenceLevelToEpistemicTaxonomy('INDEPENDENT_EXTERNAL'), 'INDEPENDENT_EXTERNAL');
  assert.equal(mapIndependenceLevelToEpistemicTaxonomy('NOT_APPLICABLE_PENDING'), 'PENDING');
});

