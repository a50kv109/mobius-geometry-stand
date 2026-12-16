/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { MOBIUS_PRESETS, EXPERIMENTAL_PRESETS } from '../math/presets';
import { runGoldenTests } from '../math/verification';
import {
  auditProvenanceRegistry,
  createCanonicalGTProvenanceEntries,
  detectDependencyCycles,
  evaluateGTProvenanceRegistry,
} from './provenanceRegistry';
import type { IndependenceVerdict, VerificationProvenance } from './types';

function makeEntry(overrides: Partial<VerificationProvenance>): VerificationProvenance {
  return {
    checkId: 'TEST-CHECK',
    name: 'Synthetic Provenance Check',
    sourceModule: 'src/mmgv/provenance.test.ts',
    sourceSymbol: 'makeEntry',
    inputsOrigin: ['ANALYTICAL'],
    referenceOrigin: [],
    mathModel: 'Analytic test model',
    methodId: 'analytic.primary',
    domainOfValidity: 'Canonical domain',
    primaryRouteNodes: ['route.primary'],
    referenceRouteNodes: [],
    dependsOn: [],
    claimedClass: 'SELF_CONSISTENCY',
    isIndependentProven: true,
    coverageRatio: 1.0,
    epistemicTag: 'PROVEN',
    tolerance: 1e-12,
    residual: 0,
    rawTestStatus: 'PASSED',
    ...overrides,
  };
}

test('1. Self-consistency never gets PROVEN_INDEPENDENT and GT-01..GT-14 classifications match actual code dependencies', () => {
  const canonicalParams = MOBIUS_PRESETS[0].params;
  const goldenResults = runGoldenTests(canonicalParams);
  const report = evaluateGTProvenanceRegistry(canonicalParams);

  assert.equal(report.entries.length, 14);
  assert.equal(goldenResults.length, 14);
  assert.equal(report.allAlignedWithGoldenTests, true, report.alignmentErrors.join('; '));
  assert.deepEqual(report.alignmentErrors, []);
  assert.deepEqual(report.cycles, []);
  assert.deepEqual(report.pseudoIndependentIds, []);
  assert.deepEqual(report.unprovenIds, []);

  const expectedClasses: Record<string, VerificationProvenance['claimedClass']> = {
    'GT-01': 'SELF_CONSISTENCY',
    'GT-02': 'SELF_CONSISTENCY',
    'GT-03': 'CROSS_FORMULATION',
    'GT-04': 'SELF_CONSISTENCY',
    'GT-05': 'SELF_CONSISTENCY',
    'GT-06': 'CROSS_FORMULATION',
    'GT-07': 'SELF_CONSISTENCY',
    'GT-08': 'SELF_CONSISTENCY',
    'GT-09': 'SELF_CONSISTENCY',
    'GT-10': 'SELF_CONSISTENCY',
    'GT-11': 'SELF_CONSISTENCY',
    'GT-12': 'CROSS_FORMULATION',
    'GT-13': 'CROSS_ORIGIN',
    'GT-14': 'CROSS_ORIGIN',
  };

  const expectedVerdicts: Record<string, IndependenceVerdict> = {
    'GT-01': 'SELF_CONSISTENCY',
    'GT-02': 'SELF_CONSISTENCY',
    'GT-03': 'PARTIAL',
    'GT-04': 'SELF_CONSISTENCY',
    'GT-05': 'SELF_CONSISTENCY',
    'GT-06': 'PROVEN_INDEPENDENT',
    'GT-07': 'SELF_CONSISTENCY',
    'GT-08': 'SELF_CONSISTENCY',
    'GT-09': 'SELF_CONSISTENCY',
    'GT-10': 'SELF_CONSISTENCY',
    'GT-11': 'SELF_CONSISTENCY',
    'GT-12': 'PARTIAL',
    'GT-13': 'PARTIAL',
    'GT-14': 'PARTIAL',
  };

  for (const gt of goldenResults) {
    const entry = report.entries.find((e) => e.checkId === gt.id);
    const audit = report.audits.get(gt.id);
    assert.ok(entry, `Missing registry entry for ${gt.id}`);
    assert.ok(audit, `Missing audit result for ${gt.id}`);
    assert.equal(entry.claimedClass, expectedClasses[gt.id]);
    assert.equal(audit.effectiveClass, expectedClasses[gt.id]);
    assert.equal(audit.verificationStatus, gt.status);
    assert.equal(audit.independenceVerdict, expectedVerdicts[gt.id]);
    assert.equal(audit.verdict, expectedVerdicts[gt.id]);
    assert.deepEqual(audit.sharedIntermediates, []);
    assert.equal(audit.cyclePath, null);
    assert.deepEqual(audit.missingDependencies, []);
  }

  for (const selfId of ['GT-01', 'GT-02', 'GT-04', 'GT-05', 'GT-07', 'GT-08', 'GT-09', 'GT-10', 'GT-11']) {
    const audit = report.audits.get(selfId);
    assert.equal(audit?.verificationStatus, 'PASSED');
    assert.equal(audit?.independenceVerdict, 'SELF_CONSISTENCY');
    assert.notEqual(audit?.independenceVerdict, 'PROVEN_INDEPENDENT');
  }
});

test('2. VerificationStatus PASSED can coexist with IndependenceVerdict PARTIAL (and INVALID_DOMAIN stays separate)', () => {
  const canonicalParams = MOBIUS_PRESETS[0].params;
  const report = evaluateGTProvenanceRegistry(canonicalParams);

  for (const partialId of ['GT-03', 'GT-12', 'GT-13', 'GT-14']) {
    const audit = report.audits.get(partialId);
    assert.ok(audit);
    assert.equal(audit.verificationStatus, 'PASSED');
    assert.equal(audit.independenceVerdict, 'PARTIAL');
  }

  const invalidDomainEntry = makeEntry({
    checkId: 'SYN-INVALID-DOMAIN',
    claimedClass: 'SELF_CONSISTENCY',
    rawTestStatus: 'INVALID_DOMAIN',
  });
  const synReport = auditProvenanceRegistry([invalidDomainEntry]);
  const synAudit = synReport.audits.get('SYN-INVALID-DOMAIN');
  assert.ok(synAudit);
  assert.equal(synAudit.verificationStatus, 'INVALID_DOMAIN');
  assert.equal(synAudit.independenceVerdict, 'SELF_CONSISTENCY');
});

test('3. Different origin labels or module names do not automatically grant CROSS_ORIGIN', () => {
  const sameOriginDifferentModules = makeEntry({
    checkId: 'SYN-SAME-ORIGINS',
    inputsOrigin: ['ANALYTICAL'],
    referenceOrigin: ['ANALYTICAL'],
    methodId: 'moduleA.compute',
    referenceMethodId: 'moduleB.compute',
    primaryRouteNodes: ['moduleA.formula'],
    referenceRouteNodes: ['moduleB.formula'],
    claimedClass: 'CROSS_ORIGIN',
    rawTestStatus: 'PASSED',
  });

  const reorderedSameOrigins = makeEntry({
    checkId: 'SYN-REORDERED-ORIGINS',
    inputsOrigin: ['MATERIAL', 'SPATIAL_R3'],
    referenceOrigin: ['SPATIAL_R3', 'MATERIAL'],
    primaryRouteNodes: ['material.metric'],
    referenceRouteNodes: ['spatial.metric'],
    claimedClass: 'CROSS_ORIGIN',
    rawTestStatus: 'PASSED',
  });

  const distinctLabelsUnproven = makeEntry({
    checkId: 'SYN-DISTINCT-UNPROVEN',
    inputsOrigin: ['DISCRETE_MESH'],
    referenceOrigin: ['ANALYTICAL'],
    primaryRouteNodes: ['mesh.area'],
    referenceRouteNodes: ['analytic.area'],
    claimedClass: 'CROSS_ORIGIN',
    isIndependentProven: false,
    rawTestStatus: 'PASSED',
  });

  const report = auditProvenanceRegistry([
    sameOriginDifferentModules,
    reorderedSameOrigins,
    distinctLabelsUnproven,
  ]);

  for (const id of ['SYN-SAME-ORIGINS', 'SYN-REORDERED-ORIGINS']) {
    const audit = report.audits.get(id);
    assert.ok(audit);
    assert.equal(audit.verificationStatus, 'PASSED');
    assert.equal(audit.independenceVerdict, 'PSEUDO_INDEPENDENT');
    assert.equal(audit.effectiveClass, 'UNCLASSIFIED');
    assert.ok(audit.diagnosticCodes.includes('SAME_ORIGIN_FOR_CROSS_ORIGIN'));
  }

  const unprovenAudit = report.audits.get('SYN-DISTINCT-UNPROVEN');
  assert.ok(unprovenAudit);
  assert.equal(unprovenAudit.verificationStatus, 'PASSED');
  assert.equal(unprovenAudit.independenceVerdict, 'UNKNOWN');
  assert.equal(unprovenAudit.effectiveClass, 'UNCLASSIFIED');
  assert.ok(unprovenAudit.diagnosticCodes.includes('INDEPENDENCE_NOT_PROVEN'));
});

test('4. Shared intermediate computational node is detected and marked PSEUDO_INDEPENDENT', () => {
  const sharedIntermediateEntry = makeEntry({
    checkId: 'SYN-SHARED-MID',
    inputsOrigin: ['DISCRETE_MESH'],
    referenceOrigin: ['ANALYTICAL'],
    primaryRouteNodes: ['mesh.vertices', 'metrics.cellAreaCache', 'mesh.curvature'],
    referenceRouteNodes: ['analytic.jacobian', 'metrics.cellAreaCache', 'analytic.integral'],
    sharedObjectRootNodes: ['params:MobiusParams'],
    claimedClass: 'CROSS_ORIGIN',
    rawTestStatus: 'PASSED',
  });

  const report = auditProvenanceRegistry([sharedIntermediateEntry]);
  const audit = report.audits.get('SYN-SHARED-MID');
  assert.ok(audit);
  assert.deepEqual(audit.sharedIntermediates, ['metrics.cellAreaCache']);
  assert.equal(audit.verificationStatus, 'PASSED');
  assert.equal(audit.independenceVerdict, 'PSEUDO_INDEPENDENT');
  assert.equal(audit.effectiveClass, 'UNCLASSIFIED');
  assert.ok(audit.diagnosticCodes.includes('SHARED_INTERMEDIATE_DEPENDENCY'));
});

test('5. Missing evidence of independence (isIndependentProven=false, UNKNOWN, empty origin, missing ref) yields UNKNOWN', () => {
  const unprovenCross = makeEntry({
    checkId: 'SYN-UNPROVEN-CROSS',
    inputsOrigin: ['DISCRETE_MESH'],
    referenceOrigin: ['ANALYTICAL'],
    primaryRouteNodes: ['mesh.area'],
    referenceRouteNodes: ['analytic.area'],
    claimedClass: 'CROSS_ORIGIN',
    isIndependentProven: false,
    rawTestStatus: 'PASSED',
  });

  const unprovenSelf = makeEntry({
    checkId: 'SYN-UNPROVEN-SELF',
    inputsOrigin: ['ANALYTICAL'],
    primaryRouteNodes: ['analytic.check'],
    claimedClass: 'SELF_CONSISTENCY',
    isIndependentProven: false,
    rawTestStatus: 'PASSED',
  });

  const unknownOrigin = makeEntry({
    checkId: 'SYN-UNKNOWN-ORIGIN',
    inputsOrigin: ['UNKNOWN'],
    referenceOrigin: ['ANALYTICAL'],
    primaryRouteNodes: ['opaque.fn'],
    referenceRouteNodes: ['analytic.fn'],
    claimedClass: 'CROSS_ORIGIN',
    rawTestStatus: 'PASSED',
  });

  const emptyOrigin = makeEntry({
    checkId: 'SYN-EMPTY-ORIGIN',
    inputsOrigin: [],
    claimedClass: 'SELF_CONSISTENCY',
    rawTestStatus: 'FAILED',
  });

  const missingDep = makeEntry({
    checkId: 'SYN-MISSING-DEP',
    dependsOn: ['DOES_NOT_EXIST'],
    rawTestStatus: 'PASSED',
  });

  const report = auditProvenanceRegistry([
    unprovenCross,
    unprovenSelf,
    unknownOrigin,
    emptyOrigin,
    missingDep,
  ]);

  for (const id of [
    'SYN-UNPROVEN-CROSS',
    'SYN-UNPROVEN-SELF',
    'SYN-UNKNOWN-ORIGIN',
    'SYN-EMPTY-ORIGIN',
    'SYN-MISSING-DEP',
  ]) {
    const audit = report.audits.get(id);
    assert.ok(audit);
    assert.equal(audit.independenceVerdict, 'UNKNOWN');
    assert.ok(report.unprovenIds.includes(id));
  }

  // Verification status remains faithfully separated from independence verdict
  assert.equal(report.audits.get('SYN-UNPROVEN-CROSS')?.verificationStatus, 'PASSED');
  assert.equal(report.audits.get('SYN-EMPTY-ORIGIN')?.verificationStatus, 'FAILED');
});

test('6. GT-13 and GT-14 preserve shared mesh coordinate sampling origin and remain PARTIAL (never PROVEN_INDEPENDENT)', () => {
  const canonicalParams = MOBIUS_PRESETS[0].params;
  const report = evaluateGTProvenanceRegistry(canonicalParams);

  for (const id of ['GT-13', 'GT-14']) {
    const entry = report.entries.find((e) => e.checkId === id);
    const audit = report.audits.get(id);
    assert.ok(entry);
    assert.ok(audit);

    assert.equal(audit.verificationStatus, 'PASSED');
    assert.equal(audit.independenceVerdict, 'PARTIAL');
    assert.notEqual(audit.independenceVerdict, 'PROVEN_INDEPENDENT');
    assert.equal(audit.effectiveClass, 'CROSS_ORIGIN');

    assert.ok(
      entry.sharedObjectRootNodes?.includes('mesh:evaluateMobiusPosition-vertex-sampling'),
      `${id} must explicitly record mesh:evaluateMobiusPosition-vertex-sampling in sharedObjectRootNodes`
    );
    assert.ok(
      audit.sharedCouplingNodes.includes('mesh:evaluateMobiusPosition-vertex-sampling'),
      `${id} audit must preserve sharedCouplingNodes`
    );
    assert.ok(audit.diagnosticCodes.includes('SHARED_OBJECT_ROOT_OR_HARNESS'));
  }
});

test('7. Changing provenance classification does not alter actual Golden Test execution results', () => {
  const configs = [MOBIUS_PRESETS[0].params, EXPERIMENTAL_PRESETS[0].params];

  for (const params of configs) {
    const directGolden = runGoldenTests(params);
    const report = evaluateGTProvenanceRegistry(params);

    assert.equal(report.allAlignedWithGoldenTests, true, report.alignmentErrors.join('; '));
    assert.equal(report.entries.length, directGolden.length);

    for (const gt of directGolden) {
      const entry = report.entries.find((e) => e.checkId === gt.id);
      const audit = report.audits.get(gt.id);
      assert.ok(entry);
      assert.ok(audit);
      assert.equal(entry.rawTestStatus, gt.status);
      assert.equal(audit.verificationStatus, gt.status);
      assert.equal(entry.residual, gt.residual);
      assert.equal(entry.tolerance, gt.tolerance);
      assert.equal(entry.epistemicTag, gt.epistemicTag);
    }

    // Mutating provenance classification metadata in the registry cannot affect Golden Test outputs
    const reclassified = report.entries.map((e) => ({
      ...e,
      claimedClass: 'SELF_CONSISTENCY' as const,
      isIndependentProven: false,
    }));
    const mutatedAuditReport = auditProvenanceRegistry(reclassified, directGolden);
    assert.equal(mutatedAuditReport.allAlignedWithGoldenTests, true);
    for (const gt of directGolden) {
      assert.equal(mutatedAuditReport.audits.get(gt.id)?.verificationStatus, gt.status);
      assert.equal(mutatedAuditReport.audits.get(gt.id)?.independenceVerdict, 'UNKNOWN');
    }
  }
});

test('Additional guards: cycle detection, CHK-04 blind target, CHK-05 coverage bias, and alignment mismatch checks', () => {
  const c1 = makeEntry({ checkId: 'C1', dependsOn: ['C2'] });
  const c2 = makeEntry({ checkId: 'C2', dependsOn: ['C1'] });
  const chk04 = makeEntry({
    checkId: 'SYN-CHK04',
    inputsOrigin: ['ANALYTICAL'],
    referenceOrigin: ['ANALYTICAL'],
    targetSubjectOrigin: 'SPATIAL_R3',
    primaryRouteNodes: ['analytical.r'],
    referenceRouteNodes: ['analytical.rPrime'],
    claimedClass: 'CROSS_FORMULATION',
    rawTestStatus: 'PASSED',
  });
  const chk05 = makeEntry({
    checkId: 'SYN-CHK05',
    inputsOrigin: ['DISCRETE_MESH'],
    referenceOrigin: ['ANALYTICAL'],
    primaryRouteNodes: ['mesh.filtered'],
    referenceRouteNodes: ['analytic.ref'],
    claimedClass: 'CROSS_ORIGIN',
    coverageRatio: 0.72,
    rawTestStatus: 'PASSED',
  });

  const { cycles } = detectDependencyCycles([c1, c2]);
  assert.equal(cycles.length, 1);

  const report = auditProvenanceRegistry([c1, c2, chk04, chk05]);
  for (const id of ['C1', 'C2', 'SYN-CHK04', 'SYN-CHK05']) {
    const audit = report.audits.get(id);
    assert.ok(audit);
    assert.equal(audit.verificationStatus, 'PASSED');
    assert.equal(audit.independenceVerdict, 'PSEUDO_INDEPENDENT');
    assert.equal(audit.effectiveClass, 'UNCLASSIFIED');
  }
  assert.ok(report.audits.get('C1')?.diagnosticCodes.includes('CYCLIC_DEPENDENCY'));
  assert.ok(report.audits.get('SYN-CHK04')?.diagnosticCodes.includes('BLIND_TO_TARGET_ORIGIN'));
  assert.ok(report.audits.get('SYN-CHK05')?.diagnosticCodes.includes('LOW_COVERAGE_SELECTION_BIAS'));

  // Alignment check catches missing/extra GT and tolerance discrepancy
  const canonicalParams = MOBIUS_PRESETS[0].params;
  const goldenResults = runGoldenTests(canonicalParams);
  const tampered = createCanonicalGTProvenanceEntries()
    .filter((e) => e.checkId !== 'GT-14')
    .map((e) => (e.checkId === 'GT-03' ? { ...e, tolerance: 1e-2 } : e));
  tampered.push(makeEntry({ checkId: 'GT-99', name: 'Phantom GT' }));

  const mismatchReport = auditProvenanceRegistry(tampered, goldenResults);
  assert.equal(mismatchReport.allAlignedWithGoldenTests, false);
  assert.ok(mismatchReport.alignmentErrors.some((msg) => msg.includes('GT-14')));
  assert.ok(mismatchReport.alignmentErrors.some((msg) => msg.includes('GT-03')));
  assert.ok(mismatchReport.alignmentErrors.some((msg) => msg.includes('GT-99')));
});
